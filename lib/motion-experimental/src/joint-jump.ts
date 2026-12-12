/**
 * Joint jump guard (camera switch jointJumpGuard; off by default). Primary-only, no second model.
 *
 * Measured weakness (bench/multimodel, SYNTHETIC): a joint the model places grossly wrong while still reporting high
 * visibility passes every existing check (PoseIntegrity flagged 0 of 2,443 such frames) and therefore never triggers
 * secondary verification either.
 *
 * Test, per limb joint, in the image plane relative to its parent joint (so whole-body movement cancels), in torso
 * lengths: the joint's position is predicted from its own recent velocity (constant velocity over the last accepted
 * frames); a residual above JUMP is an implausible jump. The joint is then marked NOT OBSERVED (visibility 0, image and
 * world; nothing moved or invented) until it returns within JUMP of the prediction from its last accepted state, or for
 * at most HOLD_MS, after which the new position is accepted (a sustained change is real movement or a persistent error
 * that a jump test cannot judge).
 *
 * Smooth fast movement stays well under JUMP: a 1.4 s arm raise at 15 fps leaves a constant-velocity residual of about
 * 0.1 torso lengths at the wrist (peak acceleration x frame interval squared).
 */
import type { Point3, PoseFrame } from "./types.ts";

/** Child -> parent along the limb chains. */
export const JUMP_LINKS: readonly (readonly [number, number])[] = [
  [13, 11], [15, 13], [14, 12], [16, 14],
  [25, 23], [27, 25], [26, 24], [28, 26],
];
export const JUMP = 0.25;
export const HOLD_MS = 1000;
/** Frames older than this break the velocity history (a camera or tracking gap). */
export const MAX_DT_MS = 150;
const VIS = 0.5;

const ok = (p: Point3 | undefined): p is Point3 => !!p && Number.isFinite(p.x) && Number.isFinite(p.y) && (p.visibility ?? 1) >= VIS;

interface JointState { t: number; rx: number; ry: number; vx: number; vy: number; heldSince: number | null }

/**
 * Phase 3 (P3.1), JointJumpGuard({ adaptive: true }): movement-aware recovery. Off = the Phase 2 guard above, unchanged.
 * WARNING (real development video, bench/results/2026-12-10-live): at irregular ~17 fps it flags 33-69% of frames
 * (Phase 2 guard 0-25%); the synthetic gains below do not transfer. Research only until fixed.
 * Defects of the Phase 2 guard (bench/multimodel, SYNTHETIC; 12.5% of contaminated frames still accepted, 155
 * interruptions):
 *   1. while a joint was held, its prediction kept extrapolating the old velocity, so a sustained error drifted back
 *      under the threshold and was LEARNT (then the true position, on return, was flagged and hidden);
 *   2. a child whose parent jumped was re-initialised relative to the wrong parent (cascade): it was falsely flagged
 *      when the parent returned;
 *   3. a joint occluded for one frame lost all history, so it could reappear anywhere;
 *   4. the fixed threshold ignored how steady or fast the joint was.
 * v2: zero-velocity prediction while held (no drift); a child is judged relative to its grandparent when its parent is
 * suspect; short occlusions keep history; per-joint adaptive threshold (noise and speed); a segment-length signature
 * (a misplaced joint stretches or shrinks its own limb segments, a real movement mostly does not) makes the test more
 * sensitive and allows early acceptance of a legitimate rapid movement at elbows and knees (attempt 1 REQUIRED the
 * signature to flag and let wrists/ankles be accepted early: it leaked more, 16.9% vs 12.5%; rejected). Flagged joints are reported in `frame.suspect` so the
 * tracker can bridge them (TrackerOptions.suspectGraceMs) without measuring.
 */
export const JUMP_V2 = {
  /** Adaptive threshold bounds and multipliers (torso lengths). */
  MIN: 0.18, MAX: 0.4, NOISE_K: 5, SPEED_K: 0.35,
  /** With a segment-length anomaly the threshold is multiplied by this (more sensitive). */
  ANOMALY_K: 0.75,
  /** Relative change of a limb segment's 2D length against its running baseline that counts as an anomaly. */
  LENGTH: 0.2,
  /** A held joint whose segments look normal and whose position has been steady this long is accepted (real movement). */
  EARLY_MS: 200,
  /** Occlusions shorter than this keep the joint's history. */
  OCCLUSION_MS: 500,
} as const;
const GRANDPARENT: Record<number, number> = { 15: 11, 16: 12, 27: 23, 28: 24 };
const CHILD: Record<number, number> = { 13: 15, 14: 16, 25: 27, 26: 28 };

interface RelState { t: number; rx: number; ry: number; vx: number; vy: number }
interface V2State { p: RelState | null; g: RelState | null; noise: number; heldSince: number | null; hold: { x: number; y: number; since: number } | null; lastSeen: number; lenP: number | null; lenC: number | null }

export class JointJumpGuard {
  private s = new Map<number, JointState>();
  private v2 = new Map<number, V2State>();
  private lastT: number | null = null;
  private readonly adaptive: boolean;
  readonly flagged = new Map<number, number>();

  constructor(opts: { adaptive?: boolean } = {}) { this.adaptive = opts.adaptive ?? false; }

  private confirmed = new Set<number>();

  reset(): void { this.s.clear(); this.v2.clear(); this.lastT = null; this.confirmed.clear(); }

  /**
   * P3.5: an independent model confirmed these joints' primary positions (fresh, unmoved). Adaptive guard only: a held
   * joint among them is accepted on the next frame instead of waiting for return / early acceptance / HOLD_MS.
   */
  confirm(joints: readonly number[]): void { if (this.adaptive) for (const j of joints) this.confirmed.add(j); }

  apply(f: PoseFrame): { frame: PoseFrame; jumped: number[] } {
    if (this.lastT !== null && (f.t <= this.lastT || f.t - this.lastT > MAX_DT_MS)) { this.s.clear(); this.v2.clear(); }
    this.lastT = f.t;
    const [a, b, c, d] = [f.image[11], f.image[12], f.image[23], f.image[24]];
    if (![a, b, c, d].every(ok)) return { frame: f, jumped: [] };
    const ax = f.aspect || 1;
    const scale = Math.hypot(((a!.x + b!.x - c!.x - d!.x) / 2) * ax, (a!.y + b!.y - c!.y - d!.y) / 2);
    if (!(scale > 0.02)) return { frame: f, jumped: [] };
    const jumped = this.adaptive ? this.applyV2(f, ax, scale) : this.applyV1(f, ax, scale);
    this.confirmed.clear();
    if (!jumped.length) return { frame: f, jumped };
    const hide = new Set(jumped);
    const mark = (pts: Point3[]) => pts.map((p, i) => (hide.has(i) ? { ...p, visibility: 0 } : p));
    return { frame: { ...f, image: mark(f.image), world: mark(f.world), ...(this.adaptive ? { suspect: jumped } : {}) }, jumped };
  }

  private applyV1(f: PoseFrame, ax: number, scale: number): number[] {
    const jumped: number[] = [];
    for (const [j, parent] of JUMP_LINKS) {
      const p = f.image[j], q = f.image[parent];
      if (!ok(p) || !ok(q) || jumped.includes(parent)) { this.s.delete(j); continue; }
      const rx = ((p.x - q.x) * ax) / scale, ry = (p.y - q.y) / scale;
      const st = this.s.get(j);
      if (!st) { this.s.set(j, { t: f.t, rx, ry, vx: 0, vy: 0, heldSince: null }); continue; }
      const dt = (f.t - st.t) / 1000;
      const px = st.rx + st.vx * dt, py = st.ry + st.vy * dt;
      const residual = Math.hypot(rx - px, ry - py);
      if (residual > JUMP && (st.heldSince === null || f.t - st.heldSince < HOLD_MS)) {
        st.heldSince ??= f.t;
        jumped.push(j);
        this.flagged.set(j, (this.flagged.get(j) ?? 0) + 1);
        continue; // keep the last accepted state; do not learn from the jump
      }
      // Accepted: update velocity (no velocity from across a held stretch).
      const vx = st.heldSince === null && dt > 0 ? (rx - st.rx) / dt : 0;
      const vy = st.heldSince === null && dt > 0 ? (ry - st.ry) / dt : 0;
      this.s.set(j, { t: f.t, rx, ry, vx: 0.5 * st.vx + 0.5 * vx, vy: 0.5 * st.vy + 0.5 * vy, heldSince: null });
    }
    return jumped;
  }

  private applyV2(f: PoseFrame, ax: number, scale: number): number[] {
    const jumped: number[] = [];
    const rel = (j: number, k: number) => ({ x: ((f.image[j]!.x - f.image[k]!.x) * ax) / scale, y: (f.image[j]!.y - f.image[k]!.y) / scale });
    const segLen = (j: number, k: number) => (ok(f.image[j]) && ok(f.image[k]) ? Math.hypot(rel(j, k).x, rel(j, k).y) : null);
    const update = (old: RelState | null, r: { x: number; y: number }, fresh: boolean): RelState => {
      if (!old || !fresh) return { t: f.t, rx: r.x, ry: r.y, vx: 0, vy: 0 };
      const dt = (f.t - old.t) / 1000;
      const vx = dt > 0 ? (r.x - old.rx) / dt : 0, vy = dt > 0 ? (r.y - old.ry) / dt : 0;
      return { t: f.t, rx: r.x, ry: r.y, vx: 0.5 * old.vx + 0.5 * vx, vy: 0.5 * old.vy + 0.5 * vy };
    };
    for (const [j, parent] of JUMP_LINKS) {
      const p = f.image[j];
      let st = this.v2.get(j);
      if (!ok(p) || !ok(f.image[parent])) {
        // Occlusion: keep history briefly (zero velocity), so a reappearance in the wrong place is still judged.
        if (st && f.t - st.lastSeen > JUMP_V2.OCCLUSION_MS) this.v2.delete(j);
        else if (st) { if (st.p) st.p = { ...st.p, vx: 0, vy: 0 }; if (st.g) st.g = { ...st.g, vx: 0, vy: 0 }; }
        continue;
      }
      const gp = GRANDPARENT[j];
      const parentSuspect = jumped.includes(parent);
      const rP = rel(j, parent);
      const rG = gp !== undefined && ok(f.image[gp]) ? rel(j, gp) : null;
      if (!st) {
        this.v2.set(j, { p: update(null, rP, false), g: rG ? update(null, rG, false) : null, noise: 0.03, heldSince: null, hold: null, lastSeen: f.t, lenP: segLen(j, parent), lenC: CHILD[j] !== undefined ? segLen(j, CHILD[j]!) : null });
        continue;
      }
      // Reference relation: parent, or grandparent when the parent is itself suspect this frame (cascade).
      const useG = parentSuspect && !!rG && !!st.g;
      if (parentSuspect && !useG) { st.lastSeen = f.t; continue; } // cannot judge; neither accept nor learn
      const ref = useG ? st.g! : st.p!;
      const r = useG ? rG! : rP;
      const held = st.heldSince !== null;
      const dt = Math.min((f.t - ref.t) / 1000, 0.15);
      // No drift: while held, predict the last accepted position (zero velocity).
      const px = ref.rx + (held ? 0 : ref.vx * dt), py = ref.ry + (held ? 0 : ref.vy * dt);
      const residual = Math.hypot(r.x - px, r.y - py);
      const speed = Math.hypot(ref.vx, ref.vy);
      const thr = Math.min(JUMP_V2.MAX, Math.max(JUMP_V2.MIN, JUMP_V2.NOISE_K * st.noise) + JUMP_V2.SPEED_K * speed * Math.max(dt, 1 / 30));
      // Segment-length signature (2D, torso lengths) against running baselines.
      const lp = useG ? null : segLen(j, parent), lc = CHILD[j] !== undefined ? segLen(j, CHILD[j]!) : null;
      const off = (l: number | null, base: number | null) => l !== null && base !== null && base > 0.05 && Math.abs(l / base - 1) > JUMP_V2.LENGTH;
      const anomaly = off(lp, st.lenP) || off(lc, st.lenC);
      const vis = p.visibility ?? 1;
      const thrEff = vis < 0.8 ? thr * 0.85 : thr; // less certain joints: slightly more suspicious
      let flag: boolean;
      // A segment-length anomaly makes the test more sensitive; it is never required (a sideways error at a wrist or
      // ankle keeps its single segment's length).
      if (!held) flag = residual > (anomaly ? thrEff * JUMP_V2.ANOMALY_K : thrEff);
      else {
        const back = residual <= thrEff && !anomaly;
        // Legitimate rapid movement: segments normal and the new position steady for EARLY_MS -> accept early.
        const steady = !!st.hold && Math.hypot(r.x - st.hold.x, r.y - st.hold.y) <= thrEff * 0.5;
        if (!steady) st.hold = { x: r.x, y: r.y, since: f.t };
        // KNOWN LIMITATION (documented by a test; not changed: P3.1 used its two attempts): a misplaced elbow/knee whose
        // two segment lengths stay normal and that stays put is accepted here after EARLY_MS like a real movement; its
        // correct child is then judged against it and hidden until HOLD_MS (test "v2 KNOWN LIMITATION").
        // Proposed next step: accept early only if the joint was still moving at the start of the hold (a real fast
        // movement settles; a confident error is steady from its first frame).
        // Early acceptance only where BOTH adjacent segments can be checked (elbows, knees); a terminal joint's single
        // segment cannot tell a rotation from a sideways error, so it waits for return or HOLD_MS.
        const checkable = lp !== null && lc !== null && st.lenP !== null && st.lenC !== null;
        const early = checkable && !anomaly && steady && f.t - st.hold!.since >= JUMP_V2.EARLY_MS;
        const confirmed = this.confirmed.has(j);
        flag = !back && !early && !confirmed && f.t - st.heldSince! < HOLD_MS;
      }
      st.lastSeen = f.t;
      if (flag) {
        if (!held) { st.heldSince = f.t; st.hold = { x: r.x, y: r.y, since: f.t }; }
        jumped.push(j);
        this.flagged.set(j, (this.flagged.get(j) ?? 0) + 1);
        continue;
      }
      // Accepted: learn noise (only from non-held, unremarkable frames), lengths and both relations.
      if (!held) st.noise = 0.9 * st.noise + 0.1 * Math.min(residual, JUMP_V2.MIN);
      const fresh = !held;
      // Parent suspect: keep the last good parent-relative position (zero velocity); never learn it from a wrong parent.
      st.p = useG ? (st.p ? { ...st.p, vx: 0, vy: 0 } : null) : update(st.p, rP, fresh);
      if (rG) st.g = update(st.g, rG, fresh);
      const ema = (base: number | null, l: number | null) => (l === null ? base : base === null || held ? l : 0.9 * base + 0.1 * l);
      if (!useG) st.lenP = ema(st.lenP, segLen(j, parent));
      if (CHILD[j] !== undefined) st.lenC = ema(st.lenC, segLen(j, CHILD[j]!));
      st.heldSince = null; st.hold = null;
    }
    return jumped;
  }
}
