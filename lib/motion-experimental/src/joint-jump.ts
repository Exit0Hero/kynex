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

  private readonly v2only: boolean;
  private readonly v3 = new Map<number, V3State>();
  private v3Torso: number | null = null;
  private v3Hidden = new Set<number>();
  private confirmedAt = new Map<number, number>();
  /** Diagnostics (time-aware guard): transitions by reason. */
  readonly transitions: Record<string, number> = {};

  /**
   * adaptive: true -> Phase 4 time-aware guard (P4.1); "v2" -> the Phase 3 adaptive guard, kept only to reproduce its
   * benchmarks (over-flags on real video); false/absent -> Phase 2 guard.
   */
  private readonly assisted: boolean;
  constructor(opts: { adaptive?: boolean | "v2"; secondaryAssisted?: boolean } = {}) {
    this.adaptive = !!opts.adaptive; this.v2only = opts.adaptive === "v2"; this.assisted = !!opts.secondaryAssisted;
  }

  private confirmed = new Set<number>();

  reset(): void { this.s.clear(); this.v2.clear(); this.lastT = null; this.confirmed.clear(); this.v3.clear(); this.v3Torso = null; this.v3Hidden.clear(); this.confirmedAt.clear(); }

  /**
   * P3.5: an independent model confirmed these joints' primary positions (fresh, unmoved). Adaptive guard only: a held
   * joint among them is accepted on the next frame instead of waiting for return / early acceptance / HOLD_MS.
   */
  /**
   * P5.1 (secondaryAssisted): an independent model confirmed these joints AT frame time sourceT. A joint held since
   * before sourceT had its held (suspect) position confirmed by the other model: the jump was real movement -> released
   * on the next frame. A confirmation of a frame before the hold began says nothing about it and is ignored.
   */
  confirmAt(joints: readonly number[], sourceT: number): void {
    if (!this.adaptive || !this.assisted) return;
    for (const j of joints) { const st = this.v3.get(j); if (st?.phase === "suspect" && st.onset && st.onset.t <= sourceT) this.confirmedHold.add(j); }
  }
  private confirmedHold = new Set<number>();

  confirm(joints: readonly number[], t?: number): void {
    if (!this.adaptive) return;
    // Timestamped confirmations expire after CONFIRM_MS (time-aware guard); untimed ones apply to the next frame only.
    for (const j of joints) { if (t !== undefined) this.confirmedAt.set(j, t); else this.confirmed.add(j); }
  }

  apply(f: PoseFrame): { frame: PoseFrame; jumped: number[] } {
    if (this.adaptive && !this.v2only) return this.applyV3(f);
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

  /** Phase 4 time-aware guard (see JUMP_V3 below). */
  private applyV3(f: PoseFrame): { frame: PoseFrame; jumped: number[] } {
    const self = this;
    const C = JUMP_V3;
    const hide = (frame: PoseFrame, joints: number[]) => {
      if (!joints.length) return { frame, jumped: joints };
      const h = new Set(joints);
      const mark = (pts: Point3[]) => pts.map((p, i) => (h.has(i) ? { ...p, visibility: 0 } : p));
      return { frame: { ...frame, image: mark(frame.image), world: mark(frame.world), suspect: joints }, jumped: joints };
    };
    // Timing: duplicates and out-of-order frames repeat the previous decisions and change nothing.
    if (self.lastT !== null && f.t <= self.lastT) { bump(self.transitions, "timing-skip"); return hide(f, [...self.v3Hidden].filter((j) => ok(f.image[j]))); }
    if (self.lastT !== null && f.t - self.lastT > C.RESET_MS) { self.v3.clear(); self.v3Hidden.clear(); bump(self.transitions, "gap-reset"); }
    self.lastT = f.t;
    for (const [j, t] of self.confirmedAt) if (f.t - t > C.CONFIRM_MS) { self.confirmedAt.delete(j); bump(self.transitions, "confirm-expired"); }
    const [a, b, c, d] = [f.image[11], f.image[12], f.image[23], f.image[24]];
    const ax = f.aspect || 1;
    const torso = [a, b, c, d].every(ok) ? Math.hypot(((a!.x + b!.x - c!.x - d!.x) / 2) * ax, (a!.y + b!.y - c!.y - d!.y) / 2) : 0;
    const torsoOk = torso > 0.02 && (self.v3Torso === null || Math.abs(torso / self.v3Torso - 1) <= C.TORSO_JUMP);
    if (!torsoOk) {
      bump(self.transitions, "torso-skip");
      if (torso > 0.02 && self.v3Torso !== null) self.v3Torso = 0.8 * self.v3Torso + 0.2 * torso; // adapt slowly to real changes
      return hide(f, [...self.v3Hidden].filter((j) => ok(f.image[j])));
    }
    self.v3Torso = self.v3Torso === null ? torso : 0.9 * self.v3Torso + 0.1 * torso;
    const rel = (j: number, k: number) => ({ x: ((f.image[j]!.x - f.image[k]!.x) * ax) / torso, y: (f.image[j]!.y - f.image[k]!.y) / torso });
    const tol = (dt: number, speed: number, noise: number) =>
      C.FLOOR + C.NOISE_K * noise + 0.5 * C.A_MAX * dt * dt + C.V_K * speed * dt + Math.max(0, dt - C.EXTRAP_S) * speed;
    const predict = (tr: Track, t: number) => { const dt = Math.min(Math.max(0, (t - tr.t) / 1000), C.EXTRAP_S); return { x: tr.rx + tr.vx * dt, y: tr.ry + tr.vy * dt }; };
    const learn = (tr: Track | null, r: { x: number; y: number }): Track => {
      if (!tr) return { t: f.t, rx: r.x, ry: r.y, vx: 0, vy: 0 };
      const dt = (f.t - tr.t) / 1000;
      if (!(dt > 0) || dt > C.EXTRAP_S * 2) return { t: f.t, rx: r.x, ry: r.y, vx: 0, vy: 0 };
      const al = 1 - Math.exp(-dt / C.TAU_S); // time-normalised smoothing of the velocity
      return { t: f.t, rx: r.x, ry: r.y, vx: (1 - al) * tr.vx + al * (r.x - tr.rx) / dt, vy: (1 - al) * tr.vy + al * (r.y - tr.ry) / dt };
    };
    const suspect: number[] = [];
    for (const [j, parent] of JUMP_LINKS) {
      let st = self.v3.get(j);
      const p = f.image[j];
      if (!ok(p) || !ok(f.image[parent])) {
        if (st) {
          if (st.phase !== "occluded") { st.phase = "occluded"; st.since = f.t; st.onset = null; bump(self.transitions, "occluded"); }
          else if (f.t - st.since > C.OCCLUSION_MS) { self.v3.delete(j); bump(self.transitions, "occlusion-reset"); }
        }
        continue;
      }
      const gp = GRANDPARENT[j];
      const rP = rel(j, parent), rG = gp !== undefined && ok(f.image[gp]) ? rel(j, gp) : null;
      if (!st) { self.v3.set(j, { phase: "observed", p: learn(null, rP), g: rG ? learn(null, rG) : null, noise: 0.03, since: f.t, onset: null }); continue; }
      const parentSuspect = suspect.includes(parent);
      const useG = parentSuspect && !!rG && !!st.g;
      if (parentSuspect && !useG) { if (st.phase === "suspect") suspect.push(j); continue; } // cannot judge; no learning
      const tr = useG ? st.g! : st.p, r = useG ? rG! : rP;
      const accept = (reason: string) => {
        if (st!.phase !== "observed") bump(self.transitions, reason);
        const fresh = st!.phase === "observed";
        st!.p = useG ? { ...st!.p, t: f.t, vx: 0, vy: 0 } : fresh ? learn(st!.p, rP) : { t: f.t, rx: rP.x, ry: rP.y, vx: st!.onset?.vx ?? 0, vy: st!.onset?.vy ?? 0 };
        if (rG) st!.g = fresh ? learn(st!.g, rG) : { t: f.t, rx: rG.x, ry: rG.y, vx: 0, vy: 0 };
        st!.phase = "observed"; st!.onset = null; st!.since = f.t;
      };
      const dt = (f.t - tr.t) / 1000;
      const speed = Math.hypot(tr.vx, tr.vy);
      const T = tol(dt, speed, st.noise);
      if (st.phase !== "suspect") {
        // observed or reappearing after an occlusion
        if (T > C.JUDGE_LIMIT) { accept(st.phase === "occluded" ? "occlusion-abstain" : "abstain"); continue; }
        const pr = predict(tr, f.t);
        const res = Math.hypot(r.x - pr.x, r.y - pr.y);
        if (res <= T) {
          if (st.phase === "observed" && dt <= C.EXTRAP_S) st.noise = 0.9 * st.noise + 0.1 * Math.min(res, C.FLOOR);
          accept(st.phase === "occluded" ? "occlusion-recovered" : "observed");
          continue;
        }
        st.phase = "suspect"; st.since = f.t;
        st.onset = { t: f.t, sx: r.x - pr.x, sy: r.y - pr.y, base: { ...tr }, useG, last: { t: f.t, rx: r.x, ry: r.y }, vx: 0, vy: 0, n: 1 };
        bump(self.transitions, "suspect");
        suspect.push(j); self.flagged.set(j, (self.flagged.get(j) ?? 0) + 1);
        continue;
      }
      // suspect
      const o = st.onset!;
      if (o.useG !== useG) {
        // The reference changed during the hold (the parent became suspect, or returned). The onset record is in the
        // other relation, so re-judge in the current one: consistent with the last trusted position -> release;
        // otherwise restart the hold in this relation (fixes correct wrists held for HOLD_MS after an elbow error).
        const ref2 = useG ? st.g : st.p;
        if (ref2) {
          const pr2 = predict(ref2, f.t);
          const d2 = (f.t - ref2.t) / 1000;
          if (Math.hypot(r.x - pr2.x, r.y - pr2.y) <= tol(d2, Math.hypot(ref2.vx, ref2.vy), st.noise)) { accept("released-reference"); continue; }
          st.onset = { t: f.t, sx: r.x - pr2.x, sy: r.y - pr2.y, base: { ...ref2 }, useG, last: { t: f.t, rx: r.x, ry: r.y }, vx: 0, vy: 0, n: 1 };
          suspect.push(j); self.flagged.set(j, (self.flagged.get(j) ?? 0) + 1);
          continue;
        }
        o.useG = useG;
      }
      const dl = (f.t - o.last.t) / 1000;
      const shadow = { x: o.last.rx + o.vx * Math.min(dl, C.EXTRAP_S), y: o.last.ry + o.vy * Math.min(dl, C.EXTRAP_S) };
      const dev = { x: r.x - shadow.x, y: r.y - shadow.y };
      const stepLen = Math.hypot(o.sx, o.sy);
      const returned = Math.hypot(dev.x + o.sx, dev.y + o.sy) <= C.RETURN_K * stepLen && Math.hypot(dev.x, dev.y) > 0.5 * stepLen;
      // Continuous trajectory: the suspect track's own velocity, extrapolated back to the onset, meets the trusted track.
      let continuous = false;
      if (o.n >= 2 && dl > 0) {
        const back = (f.t - o.base.t) / 1000;
        const bx = r.x - o.vx * back, by = r.y - o.vy * back;
        // KNOWN LIMITATION: over longer spans the curvature of a real arc can mimic a connection, releasing a genuine
      // error (seen on synthetic arm raises). A stricter rule (<= 200 ms, connection <= 0.35 x step) met the synthetic
      // targets but raised real-video flags to 12.95% (> Phase 2's 8.30%); not adopted (two-attempt rule). Phase 5.
      // Phase 5 (P5.1) secondaryAssisted: the strict rule (only shortly after onset, and the connection must explain
      // most of the step); real fast movement is released by a fresh independent confirmation instead.
      const gapC = Math.hypot(bx - o.base.rx, by - o.base.ry);
      continuous = self.assisted
        ? back <= 0.2 && gapC <= Math.min(C.CONNECT + C.NOISE_K * st.noise, 0.35 * stepLen)
        : back <= 0.35 && gapC <= C.CONNECT + C.NOISE_K * st.noise;
      }
      const confirmedT = self.confirmedAt.get(j);
      const confirmed = (confirmedT !== undefined && f.t - confirmedT <= C.CONFIRM_MS) || (confirmedT === undefined && self.confirmed.has(j)) || self.confirmedHold.has(j);
      self.confirmedHold.delete(j);
      if (returned) { st.p = useG ? st.p : { t: f.t, rx: rP.x, ry: rP.y, vx: o.base.vx, vy: o.base.vy }; st.phase = "observed"; st.onset = null; st.since = f.t; bump(self.transitions, "returned"); if (rG) st.g = { t: f.t, rx: rG.x, ry: rG.y, vx: 0, vy: 0 }; continue; }
      if (continuous) { accept("released-continuous"); continue; }
      if (confirmed) { self.confirmedAt.delete(j); accept("released-confirmed"); continue; }
      if (f.t - o.t >= HOLD_MS) { accept("expired"); continue; }
      // Still suspect: update the shadow track (time-normalised), never the trusted history.
      if (dl > 0) {
        const al = 1 - Math.exp(-dl / C.TAU_S);
        const nvx = (r.x - o.last.rx) / dl, nvy = (r.y - o.last.ry) / dl;
        o.vx = o.n === 1 ? nvx : (1 - al) * o.vx + al * nvx; o.vy = o.n === 1 ? nvy : (1 - al) * o.vy + al * nvy;
        o.last = { t: f.t, rx: r.x, ry: r.y }; o.n++;
      }
      suspect.push(j); self.flagged.set(j, (self.flagged.get(j) ?? 0) + 1);
    }
    self.confirmed.clear();
    self.v3Hidden = new Set(suspect);
    return hide(f, suspect);
  }
}

/**
 * Phase 4 (P4.1): time-aware joint-jump guard, JointJumpGuard({ adaptive: true }). Replaces the Phase 3 adaptive guard,
 * which flagged 30% of frames of unmodified real landmark streams (Phase 2 guard: 8%; bench/realvideo/guard.ts) because
 * its tolerance ignored the frame interval and a held, still-moving joint could neither "return" nor be "steady".
 *
 * Per limb joint, in the image plane relative to its parent (grandparent while the parent is suspect), torso lengths,
 * explicit states: observed -> suspect -> (observed | released) ; observed -> occluded -> observed.
 *   tolerance(dt) = FLOOR + NOISE_K*noise + 0.5*A_MAX*dt^2 + V_K*speed*dt  (+ speed*(dt - EXTRAP) beyond the
 *   extrapolation bound): elapsed TIME, not frames. A_MAX covers real limb accelerations (development video p99 67
 *   torso/s^2, noise included). When tolerance exceeds JUDGE_LIMIT (about 5 fps, or after an occlusion) the guard
 *   abstains: a jump test cannot judge such gaps.
 * A suspect joint is hidden (visibility 0, coordinates untouched) until:
 *   returned   - a reverse step undoes the onset step (the error ended);
 *   continuous - its suspect track, extrapolated back to the onset time, connects to the last trusted position: a real
 *                fast movement whose acceleration exceeded A_MAX. A held position that merely stays put proves nothing
 *                and never releases (an offset error never connects);
 *   confirmed  - an independent model confirmed it within CONFIRM_MS (stale confirmations expire);
 *   expired    - HOLD_MS passed (a persistent change cannot be judged by a jump test).
 * Suspect frames never update history (no contamination). Duplicate or out-of-order timestamps change no state (the
 * previous decisions are repeated); gaps over RESET_MS reset everything; an implausible torso (anchor missing or its
 * length changing abruptly) skips judgement and learning for that frame.
 */
export const JUMP_V3 = {
  FLOOR: 0.1, NOISE_K: 2, A_MAX: 20, V_K: 0.3, EXTRAP_S: 0.1, JUDGE_LIMIT: 0.6,
  CONNECT: 0.15, RETURN_K: 0.5, CONFIRM_MS: 250, RESET_MS: 500, OCCLUSION_MS: 700, TORSO_JUMP: 0.3, TAU_S: 0.06,
} as const;
type V3Phase = "observed" | "suspect" | "occluded";
interface Track { t: number; rx: number; ry: number; vx: number; vy: number }
interface V3State {
  phase: V3Phase; p: Track; g: Track | null; noise: number; since: number;
  onset: { t: number; sx: number; sy: number; base: Track; useG: boolean; last: { t: number; rx: number; ry: number }; vx: number; vy: number; n: number } | null;
}
const bump = (o: Record<string, number>, k: string) => { o[k] = (o[k] ?? 0) + 1; };

