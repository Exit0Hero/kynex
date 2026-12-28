/**
 * Left/right limb label swap detection (camera switch limbSwapGuard; off by default).
 *
 * A pose model can briefly exchange the labels of the left and right arm or leg chains while the body itself has not
 * moved: the left wrist landmark jumps to where the right wrist was, and back. Downstream this attributes a movement
 * to the wrong side (alternating exercises), or produces a sudden false angle.
 *
 * Test, per limb group (arms: elbows to hands; legs: knees to feet), against the last accepted frame (image space,
 * aspect-corrected, in torso lengths):
 *   straight = mean distance of each left point to its previous left position (and right to right)
 *   crossed  = mean distance of each left point to the previous RIGHT position (and right to previous left)
 * A swap is flagged when crossed < RATIO x straight and straight > MIN_JUMP: the "jump" is explained far better by an
 * exchange of labels than by movement. No decision is made when the two chains were close together (< MIN_SEPARATION:
 * arms crossed, side views, where an exchange cannot be told from real movement), when the reference is older than
 * MAX_REF_AGE_MS, or with fewer than two usable point pairs.
 *
 * On a flagged swap the group's landmarks are marked NOT OBSERVED (visibility 0) in image and world: nothing is moved,
 * relabelled or invented, so a hidden-joint gate downstream simply skips them. The guard never decides who the person
 * is and never touches the head, shoulders or hips.
 */
import type { Point3, PoseFrame } from "./types.ts";

export const ARM_PAIRS: readonly (readonly [number, number])[] = [[13, 14], [15, 16], [17, 18], [19, 20], [21, 22]];
export const LEG_PAIRS: readonly (readonly [number, number])[] = [[25, 26], [27, 28], [29, 30], [31, 32]];
export const SWAP_RATIO = 0.5;
/**
 * Per group, in torso lengths. A label exchange moves each point by about the chains' separation, so MIN_JUMP sits
 * below the smallest separation acted on. Legs: a hip-width stance puts knees and ankles about 0.4 torso lengths apart,
 * so they need a lower floor than the arms (hanging arms about 0.8 apart). Set from body proportions, not tuned.
 */
export const MIN_JUMP: Record<"arms" | "legs", number> = { arms: 0.25, legs: 0.2 };
export const MIN_SEPARATION: Record<"arms" | "legs", number> = { arms: 0.5, legs: 0.3 };
export const MAX_REF_AGE_MS = 300;
/**
 * Attempt 2: while an exchange is in progress (the previous frame of this group was flagged), the last trusted
 * reference stays usable for up to this long, so a long exchange at a low frame rate is not accepted as the truth when
 * the 300 ms reference expires (attempt 1 failed at 15 fps: 8-frame exchanges last 533 ms).
 */
export const MAX_EPISODE_MS = 1000;
const VIS = 0.5;

export type LimbGroup = "arms" | "legs";

const ok = (p: Point3 | undefined): p is Point3 => !!p && Number.isFinite(p.x) && Number.isFinite(p.y) && (p.visibility ?? 1) >= VIS;

function torso(f: PoseFrame): number | null {
  const [a, b, c, d] = [f.image[11], f.image[12], f.image[23], f.image[24]];
  if (![a, b, c, d].every(ok)) return null;
  const ax = f.aspect || 1;
  const t = Math.hypot(((a!.x + b!.x - c!.x - d!.x) / 2) * ax, (a!.y + b!.y - c!.y - d!.y) / 2);
  return t > 1e-3 ? t : null;
}

export interface SwapDecision {
  frame: PoseFrame;
  /** Limb groups flagged as swapped in this frame (marked not observed). In restore mode: the ambiguous ones. */
  swapped: LimbGroup[];
  /** Restore mode (switch limbSwapRestore): groups whose left/right labels were exchanged back in this frame. */
  restored?: LimbGroup[];
}

export interface LimbSwapOptions {
  /**
   * Groups to check. Attempt 2: callers pass only the groups whose sides matter for the exercise (one-sided and
   * alternating exercises); for both-sided exercises an exchange changes nothing measured, and hiding the limbs only
   * loses frames (attempt 1: squat missed reps 15 -> 19 at 15 fps).
   */
  groups?: readonly LimbGroup[];
  /**
   * H13 (28 Dec 2026, switch limbSwapRestore, off by default; criteria
   * bench/results/2026-12-28-limb-swap-restore/CRITERIA.md): a confident exchange (the test above) is exchanged BACK in
   * image and world instead of hidden, and the corrected frame becomes the reference; a jump that an exchange explains
   * better than movement but not confidently (crossed < straight) is marked not observed (identity uncertain).
   */
  restore?: boolean;
}

export class LimbSwapGuard {
  /** Last accepted image positions per group, with their time. */
  private ref = new Map<LimbGroup, { t: number; pts: Map<number, { x: number; y: number }> }>();
  private inEpisode = new Set<LimbGroup>();
  private readonly groups: ReadonlySet<LimbGroup>;
  private readonly restore: boolean;

  constructor(opts: LimbSwapOptions = {}) {
    this.groups = new Set(opts.groups ?? ["arms", "legs"]);
    this.restore = !!opts.restore;
  }
  /** Diagnostics (restore mode): groups exchanged back since construction. */
  readonly restoredCounts: Record<LimbGroup, number> = { arms: 0, legs: 0 };
  /** Diagnostics: swaps flagged per group since construction. */
  readonly counts: Record<LimbGroup, number> = { arms: 0, legs: 0 };

  reset(): void {
    this.ref.clear();
    this.inEpisode.clear();
  }

  apply(f: PoseFrame): SwapDecision {
    if (this.restore) return this.applyRestore(f);
    const scale = torso(f);
    const ax = f.aspect || 1;
    const swapped: LimbGroup[] = [];
    for (const [group, pairs] of [["arms", ARM_PAIRS], ["legs", LEG_PAIRS]] as const) {
      if (!this.groups.has(group)) continue;
      const prev = this.ref.get(group);
      let flagged = false;
      const maxAge = this.inEpisode.has(group) ? MAX_EPISODE_MS : MAX_REF_AGE_MS;
      if (scale && prev && f.t - prev.t <= maxAge && f.t > prev.t) {
        let straight = 0, crossed = 0, sep = 0, n = 0;
        for (const [l, r] of pairs) {
          const L = f.image[l], R = f.image[r], pl = prev.pts.get(l), pr = prev.pts.get(r);
          if (!ok(L) || !ok(R) || !pl || !pr) continue;
          const d = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot((a.x - b.x) * ax, a.y - b.y) / scale;
          straight += d(L, pl) + d(R, pr);
          crossed += d(L, pr) + d(R, pl);
          sep += d(pl, pr);
          n++;
        }
        if (n >= 2) {
          straight /= 2 * n; crossed /= 2 * n; sep /= n;
          flagged = sep >= MIN_SEPARATION[group] && straight > MIN_JUMP[group] && crossed < SWAP_RATIO * straight;
        }
      }
      if (flagged) {
        swapped.push(group);
        this.counts[group]++;
        this.inEpisode.add(group);
        continue; // keep the last trusted reference
      }
      this.inEpisode.delete(group);
      const pts = new Map<number, { x: number; y: number }>();
      for (const pr of pairs) for (const i of pr) { const p = f.image[i]; if (ok(p)) pts.set(i, { x: p.x, y: p.y }); }
      this.ref.set(group, { t: f.t, pts });
    }
    if (!swapped.length) return { frame: f, swapped };
    const hide = new Set<number>();
    for (const g of swapped) for (const pr of g === "arms" ? ARM_PAIRS : LEG_PAIRS) for (const i of pr) hide.add(i);
    const mark = (pts: Point3[]) => pts.map((p, i) => (hide.has(i) ? { ...p, visibility: 0 } : p));
    return { frame: { ...f, image: mark(f.image), world: mark(f.world) }, swapped };
  }

  private applyRestore(f: PoseFrame): SwapDecision {
    const scale = torso(f);
    const ax = f.aspect || 1;
    const swapped: LimbGroup[] = [], restored: LimbGroup[] = [];
    let image = f.image, world = f.world;
    for (const [group, pairs] of [["arms", ARM_PAIRS], ["legs", LEG_PAIRS]] as const) {
      if (!this.groups.has(group)) continue;
      const prev = this.ref.get(group);
      let confident = false, ambiguous = false;
      const maxAge = this.inEpisode.has(group) ? MAX_EPISODE_MS : MAX_REF_AGE_MS;
      if (scale && prev && f.t - prev.t <= maxAge && f.t > prev.t) {
        let straight = 0, crossed = 0, sep = 0, n = 0;
        for (const [l, r] of pairs) {
          const L = image[l], R = image[r], pl = prev.pts.get(l), pr = prev.pts.get(r);
          if (!ok(L) || !ok(R) || !pl || !pr) continue;
          const d = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot((a.x - b.x) * ax, a.y - b.y) / scale;
          straight += d(L, pl) + d(R, pr);
          crossed += d(L, pr) + d(R, pl);
          sep += d(pl, pr);
          n++;
        }
        if (n >= 2) {
          straight /= 2 * n; crossed /= 2 * n; sep /= n;
          confident = sep >= MIN_SEPARATION[group] && straight > MIN_JUMP[group] && crossed < SWAP_RATIO * straight;
          ambiguous = !confident && straight > MIN_JUMP[group] && crossed < straight;
        }
      }
      if (confident) {
        if (image === f.image) { image = image.slice(); world = world.slice(); }
        for (const [l, r] of pairs) {
          [image[l], image[r]] = [image[r]!, image[l]!];
          [world[l], world[r]] = [world[r]!, world[l]!];
        }
        restored.push(group);
        this.restoredCounts[group]++;
      } else if (ambiguous) {
        swapped.push(group);
        this.counts[group]++;
        this.inEpisode.add(group);
        continue; // identity uncertain: keep the last trusted reference
      }
      this.inEpisode.delete(group);
      const pts = new Map<number, { x: number; y: number }>();
      for (const pr of pairs) for (const i of pr) { const p = image[i]; if (ok(p)) pts.set(i, { x: p.x, y: p.y }); }
      this.ref.set(group, { t: f.t, pts });
    }
    if (swapped.length) {
      const hide = new Set<number>();
      for (const g of swapped) for (const pr of g === "arms" ? ARM_PAIRS : LEG_PAIRS) for (const i of pr) hide.add(i);
      image = image.map((p, i) => (hide.has(i) ? { ...p, visibility: 0 } : p));
      world = world.map((p, i) => (hide.has(i) ? { ...p, visibility: 0 } : p));
    }
    return { frame: image === f.image && world === f.world ? f : { ...f, image, world }, swapped, restored };
  }
}
