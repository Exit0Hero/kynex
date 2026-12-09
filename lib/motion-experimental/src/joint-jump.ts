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

export class JointJumpGuard {
  private s = new Map<number, JointState>();
  private lastT: number | null = null;
  readonly flagged = new Map<number, number>();

  reset(): void { this.s.clear(); this.lastT = null; }

  apply(f: PoseFrame): { frame: PoseFrame; jumped: number[] } {
    if (this.lastT !== null && (f.t <= this.lastT || f.t - this.lastT > MAX_DT_MS)) this.s.clear();
    this.lastT = f.t;
    const [a, b, c, d] = [f.image[11], f.image[12], f.image[23], f.image[24]];
    if (![a, b, c, d].every(ok)) return { frame: f, jumped: [] };
    const ax = f.aspect || 1;
    const scale = Math.hypot(((a!.x + b!.x - c!.x - d!.x) / 2) * ax, (a!.y + b!.y - c!.y - d!.y) / 2);
    if (!(scale > 0.02)) return { frame: f, jumped: [] };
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
    if (!jumped.length) return { frame: f, jumped };
    const hide = new Set(jumped);
    const mark = (pts: Point3[]) => pts.map((p, i) => (hide.has(i) ? { ...p, visibility: 0 } : p));
    return { frame: { ...f, image: mark(f.image), world: mark(f.world) }, jumped };
  }
}
