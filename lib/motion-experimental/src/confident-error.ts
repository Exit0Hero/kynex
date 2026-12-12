/**
 * Phase 3 (P3.2): confident-error detection, primary-only. Finds landmarks MediaPipe places wrongly WHILE reporting
 * high confidence, so they can trigger secondary verification (AdaptiveOrchestrator's anatomy trigger) even though no
 * confidence is low. It never changes a landmark; it only reports suspicion.
 *
 * Signals (all 2D image plane, torso lengths):
 *   jump      - the joint-jump guard flagged the joint this frame (temporal discontinuity relative to its parent);
 *   segment   - a limb segment's length changed ABRUPTLY (> SEG_ABRUPT between consecutive frames <= SEGMENT_MAX_DT_MS apart,
 *               i.e. only at >= ~15 fps)
 *               and has not returned to its pre-change length (within SEG_RETURN) yet: a misplaced joint stretches or
 *               shrinks its own segments instantly, while real foreshortening (a front-view squat halves the thigh's
 *               2D length) is gradual. The episode stays open for at most EPISODE_MS (a persistent change becomes the
 *               new normal: the detector cannot judge it);
 *   bilateral - the left/right ratio of the same segment changed abruptly (one side only), same rule;
 * The suspect joint of a segment episode: the joint shared by two open episodes (e.g. a knee between thigh and shank),
 * otherwise the segment's distal end.
 * Attempt 1 (SEG_ABRUPT 0.2, episodes until return or 3 s, frames <= 250 ms apart) flagged 55% / 97% of CLEAN frames
 * of real MediaPipe output on development video: real 2D segment lengths change abruptly (p99 frame-to-frame 0.26 at
 * 30 fps, 0.57 at 5 fps) and do not return. Attempt 2 (these values) is the last one allowed.
 * Engineering thresholds; false-positive / false-negative rates are reported in
 * bench/results/2026-12-10-confident-error/.
 */
import type { Point3, PoseFrame } from "./types.ts";

export const SEGMENTS: readonly (readonly [number, number])[] = [
  [11, 13], [13, 15], [12, 14], [14, 16], [23, 25], [25, 27], [24, 26], [26, 28],
];
const MIRROR: Record<number, number> = { 0: 2, 1: 3, 4: 6, 5: 7 }; // segment index -> its other-side twin (left listed)
export const SEG_ABRUPT = 0.35;
export const SEG_RETURN = 0.12;
export const EPISODE_MS = 600;
export const SEGMENT_MAX_DT_MS = 70;
const VIS = 0.5;

export type SuspicionReason = "jump" | "segment" | "bilateral";
export interface Suspicion { joints: number[]; reasons: SuspicionReason[] }

const ok = (p: Point3 | undefined): p is Point3 => !!p && Number.isFinite(p.x) && Number.isFinite(p.y) && (p.visibility ?? 1) >= VIS;

export class ConfidentErrorDetector {
  private last: { t: number; len: (number | null)[] } | null = null;
  /** Open episodes per segment: the length before the abrupt change, and when it opened. */
  private open = new Map<number, { pre: number; since: number; bilateral: boolean }>();
  readonly counts: Record<SuspicionReason, number> = { jump: 0, segment: 0, bilateral: 0 };

  reset(): void { this.last = null; this.open.clear(); }

  observe(f: PoseFrame, jumped: readonly number[] = []): Suspicion {
    const reasons = new Set<SuspicionReason>();
    const joints = new Set<number>(jumped);
    if (jumped.length) reasons.add("jump");
    const [a, b, c, d] = [f.image[11], f.image[12], f.image[23], f.image[24]];
    const ax = f.aspect || 1;
    const torso = [a, b, c, d].every(ok) ? Math.hypot(((a!.x + b!.x - c!.x - d!.x) / 2) * ax, (a!.y + b!.y - c!.y - d!.y) / 2) : 0;
    if (!(torso > 0.02)) { this.last = null; return this.finish(joints, reasons); }
    const len = SEGMENTS.map(([p, q]) => (ok(f.image[p]) && ok(f.image[q]) ? Math.hypot((f.image[p]!.x - f.image[q]!.x) * ax, f.image[p]!.y - f.image[q]!.y) / torso : null));
    const prev = this.last && f.t > this.last.t && f.t - this.last.t <= SEGMENT_MAX_DT_MS ? this.last : null;
    if (!prev) this.open.clear();
    SEGMENTS.forEach((_, s) => {
      const L = len[s] ?? null, P = prev?.len[s] ?? null;
      const ep = this.open.get(s);
      if (ep) {
        if (L === null || f.t - ep.since > EPISODE_MS || Math.abs(L / ep.pre - 1) <= SEG_RETURN) this.open.delete(s);
        return;
      }
      if (L === null || P === null || P < 0.05) return;
      if (Math.abs(L / P - 1) > SEG_ABRUPT) {
        // Bilateral: did the twin segment change too (a whole-body/camera change) or only this one?
        const twin = MIRROR[s] ?? Object.entries(MIRROR).find(([, v]) => v === s)?.[0];
        const tw = twin !== undefined ? Number(twin) : null;
        const tl = tw !== null ? len[tw] ?? null : null, tp = tw !== null ? prev?.len[tw] ?? null : null;
        const twinSteady = tl !== null && tp !== null && tp > 0.05 && Math.abs(tl / tp - 1) <= SEG_ABRUPT / 2;
        this.open.set(s, { pre: P, since: f.t, bilateral: twinSteady });
      }
    });
    this.last = { t: f.t, len };
    // Suspect joints from open episodes: shared joint of two open segments, else the distal end.
    const openSegs = [...this.open.keys()];
    for (const s of openSegs) {
      const [p, q] = SEGMENTS[s]!;
      const shared = openSegs.some((o) => o !== s && SEGMENTS[o]!.includes(p)) ? p : q;
      joints.add(shared);
      reasons.add(this.open.get(s)!.bilateral ? "bilateral" : "segment");
    }
    return this.finish(joints, reasons);
  }

  private finish(joints: Set<number>, reasons: Set<SuspicionReason>): Suspicion {
    for (const r of reasons) this.counts[r]++;
    return { joints: [...joints].sort((x, y) => x - y), reasons: [...reasons] };
  }
}
