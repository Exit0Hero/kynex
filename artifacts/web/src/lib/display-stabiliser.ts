import type { PoseFrame } from "@kynex/motion-experimental";
import { LegIdentity } from "./display-leg-identity.ts";

/**
 * Display-only skeleton stabiliser (24 Dec 2026, skeleton-stability sprint; criteria in
 * docs/camera-evidence/2026-12-24_skeleton-stability-criteria.md). Runs on the drawing path BEFORE the existing
 * DisplaySmoother. Never feed its output to the tracker, measurements, form checks or reports: it may move a point to
 * where it is predicted to be for a frame or two, which is fine for a drawing and never acceptable as a measurement.
 *
 * Physical diagnosis (patient camera, lunges): the visible jumps are not small noise, which the shipped One Euro filter
 * already halves, but (1) left/right leg labels exchanged by the pose model for one or a few frames, (2) single-frame
 * spikes of one joint, and (3) limbs stretching between frames. Each is handled by a separate, bounded step:
 *
 * 1. Limb label continuity: for each limb group (legs, arms) the frame's left/right assignment is compared with the
 *    motion-predicted previous drawing; the labels are exchanged for drawing when that is clearly closer.
 * 2. Spike gate: a joint that leaves its predicted position by more than a motion-scaled gate is held at the prediction
 *    for at most HOLD_FRAMES frames; a new position that persists is accepted (genuine fast movement is never hidden for
 *    longer than that).
 * 3. Stretch limit: a segment may not change its drawn length by more than MAX_STRETCH of itself between frames; the
 *    distal joint is moved along the segment. Gradual changes (perspective, foreshortening) pass within a few frames.
 *
 * Joints below the drawing confidence are passed through and their history cleared. Distances use aspect-corrected image
 * units, scaled by the drawn torso length.
 */

const LEG_PAIRS: [number, number][] = [[25, 26], [27, 28], [29, 30], [31, 32]];
const ARM_PAIRS: [number, number][] = [[13, 14], [15, 16], [17, 18], [19, 20], [21, 22]];
/** Segments whose length is rate-limited, proximal first. */
const SEGMENTS: [number, number][] = [[23, 25], [25, 27], [24, 26], [26, 28], [11, 13], [13, 15], [12, 14], [14, 16], [27, 29], [27, 31], [28, 30], [28, 32]];
const MIN_VIS = 0.3;
/** Kinematic parent of each limb joint: a joint may move as far as its parent moved this frame (a real movement moves the limb). */
const PARENT: Record<number, number> = { 13: 11, 14: 12, 15: 13, 16: 14, 17: 15, 19: 15, 21: 15, 18: 16, 20: 16, 22: 16, 25: 23, 26: 24, 27: 25, 28: 26, 29: 27, 31: 27, 30: 28, 32: 28 };
export const HOLD_FRAMES = 1;
/** Gate: fraction of a torso, plus this many times the predicted motion over the frame. */
export const GATE_TORSO = 0.12;
export const GATE_MOTION = 2.0;
/** A new position within this fraction of a torso of the previous rejected one is persistent: accepted. */
const PERSIST_TORSO = 0.1;
/** Exchange limb labels only when the exchanged assignment costs less than this share of the reported one. */
const SWAP_RATIO = 0.5;
/** ... and the reported assignment is off the prediction by at least this fraction of a torso per joint pair. */
const SWAP_MIN_TORSO = 0.15;
export const MAX_STRETCH = 0.15;

interface JointState { x: number; y: number; vx: number; vy: number; t: number; out: number; px: number | null; py: number | null }

export interface StabiliserSteps { swap?: boolean; gate?: boolean; stretch?: boolean; coherent?: number; holdFrames?: number; gateMotion?: number; gateTorso?: number; maxStretch?: number; relocate?: boolean; relocateShare?: number; hipAnchored?: boolean }

export class DisplayStabiliser {
  private readonly steps: StabiliserSteps;
  constructor(steps: StabiliserSteps = {}) { this.steps = steps; }
  private on(k: keyof StabiliserSteps): boolean { return this.steps[k] !== false; }
  private s: (JointState | undefined)[] = [];
  private torso: number | null = null;
  private lastT: number | null = null;
  /** Diagnostics for the benchmark and the live overlay statistics. */
  stats = { frames: 0, swaps: 0, held: 0, accepted: 0, stretched: 0, relocated: 0 };
  /** Limb groups whose labels were exchanged in the last frame (for mapping engine joint ids onto the drawing). */
  swapped: { legs: boolean; arms: boolean } = { legs: false, arms: false };

  private legId = new LegIdentity();
  /** Leg identity's own counters for this run (diagnostics summary). */
  get legStats(): { frames: number; jumps: number; anchored: number; withheld: number; expired: number } { return { ...this.legId.stats }; }
  reset(): void {
    this.legId.reset();
    this.s = [];
    this.torso = null;
    this.lastT = null;
    this.prevLen = {};
    this.swapped = { legs: false, arms: false };
  }

  /** The drawn joint that shows engine joint `j` in the last frame (left/right exchanged where the labels were). */
  drawnJoint(j: number): number {
    for (const [group, pairs] of [["legs", LEG_PAIRS], ["arms", ARM_PAIRS]] as const) {
      if (!this.swapped[group]) continue;
      for (const [l, r] of pairs) { if (j === l) return r; if (j === r) return l; }
    }
    return j;
  }

  apply(frame: PoseFrame): PoseFrame {
    const a = Number.isFinite(frame.aspect) && frame.aspect! > 0 ? frame.aspect! : 0.75;
    if (frame.reacquired || (this.lastT !== null && (frame.t - this.lastT > 500 || frame.t <= this.lastT))) this.reset();
    const dt = this.lastT === null ? 0 : frame.t - this.lastT;
    this.lastT = frame.t;
    this.stats.frames++;
    const img = frame.image.map((p) => ({ ...p }));
    const ok = (i: number) => { const p = img[i]; return !!p && Number.isFinite(p.x) && Number.isFinite(p.y) && (p.visibility ?? 1) >= MIN_VIS; };
    const d = (x1: number, y1: number, x2: number, y2: number) => Math.hypot((x1 - x2) * a, y1 - y2);

    // Torso scale from this frame (shoulder centre to hip centre), slowly tracked.
    const mid = (i: number, k: number) => (ok(i) && ok(k) ? { x: (img[i]!.x + img[k]!.x) / 2, y: (img[i]!.y + img[k]!.y) / 2 } : ok(i) ? img[i]! : ok(k) ? img[k]! : null);
    const sh = mid(11, 12), hp = mid(23, 24);
    if (sh && hp) { const t = d(sh.x, sh.y, hp.x, hp.y); if (t > 0.02) this.torso = this.torso === null ? t : this.torso * 0.9 + t * 0.1; }
    const torso = this.torso ?? 0.25;
    // Motion prediction, capped at a quarter torso per frame so a bad velocity can never carry a joint away.
    const pred = (i: number) => {
      const s = this.s[i]; if (!s) return null;
      let mx = s.vx * Math.min(dt, 150), my = s.vy * Math.min(dt, 150);
      const m = Math.hypot(mx * a, my), cap = 0.25 * (this.torso ?? 0.25);
      if (m > cap) { mx *= cap / m; my *= cap / m; }
      return { x: s.x + mx, y: s.y + my };
    };

    // 1. Limb label continuity. Attempt 3: hip-anchored leg identity instead (legs only; arms untouched).
    if (this.steps.hipAnchored) {
      const f2 = this.legId.apply({ ...frame, image: img });
      if (f2.image !== img) { for (let i = 0; i < img.length; i++) img[i] = { ...f2.image[i]! }; this.stats.swaps++; }
      this.swapped.legs = this.legId.exchanged;
      this.swapped.arms = false;
    }
    for (const [group, pairs] of (this.steps.hipAnchored ? [] : [["legs", LEG_PAIRS], ["arms", ARM_PAIRS]]) as [string, [number, number][]][]) {
      let id = 0, sw = 0, n = 0;
      for (const [l, r] of pairs) {
        const pl = pred(l), pr = pred(r);
        if (!pl || !pr || !ok(l) || !ok(r)) continue;
        id += d(img[l]!.x, img[l]!.y, pl.x, pl.y) + d(img[r]!.x, img[r]!.y, pr.x, pr.y);
        sw += d(img[l]!.x, img[l]!.y, pr.x, pr.y) + d(img[r]!.x, img[r]!.y, pl.x, pl.y);
        n++;
      }
      const swap = this.on("swap") && n >= 2 && id > SWAP_MIN_TORSO * torso * n && sw < SWAP_RATIO * id;
      this.swapped[group as "legs" | "arms"] = swap;
      if (swap) {
        this.stats.swaps++;
        for (const [l, r] of pairs) { const t = img[l]!; img[l] = img[r]!; img[r] = t; }
      }
    }

    // 2. Spike gate per joint. Each joint's raw movement this frame, for its children's coherence allowance.
    const moved = img.map((p, i) => { const s = this.s[i]; return s && ok(i) ? d(p.x, p.y, s.x, s.y) : 0; });
    // Whole-body relocation: when most tracked joints jump at once the body really moved (or the subject was
    // re-found); single-joint spikes are what the gate is for. Accept everything this frame.
    let tracked = 0, jumped = 0;
    for (let i = 11; i < Math.min(img.length, 29); i++) {
      const s = this.s[i]; if (!s || !ok(i)) continue; tracked++;
      if (d(img[i]!.x, img[i]!.y, s.x, s.y) > (this.steps.gateTorso ?? GATE_TORSO) * torso + (this.steps.gateMotion ?? GATE_MOTION) * Math.hypot(s.vx * a, s.vy) * Math.min(dt, 150)) jumped++;
    }
    const relocate = this.steps.relocate !== false && tracked >= 6 && jumped >= tracked * (this.steps.relocateShare ?? 0.5);
    if (relocate) this.stats.relocated++;
    for (let i = 0; i < img.length; i++) {
      const p = img[i]!;
      if (!ok(i)) { this.s[i] = undefined; continue; }
      const s = this.s[i];
      if (!s || dt <= 0) { this.s[i] = { x: p.x, y: p.y, vx: 0, vy: 0, t: frame.t, out: 0, px: null, py: null }; continue; }
      const pr = pred(i)!;
      const speed = Math.hypot(s.vx * a, s.vy) * Math.min(dt, 150);
      const par = PARENT[i];
      const coherent = (this.steps.coherent ?? 0) * (par !== undefined ? moved[par]! : 0);
      const gate = (this.steps.gateTorso ?? GATE_TORSO) * torso + Math.max((this.steps.gateMotion ?? GATE_MOTION) * speed, coherent);
      // Off from the prediction AND from where it was last drawn: a point back where it was is never a spike.
      const off = Math.min(d(p.x, p.y, pr.x, pr.y), d(p.x, p.y, s.x, s.y) + (s.out ? 0 : Infinity));
      if (off > gate && this.on("gate") && !relocate) {
        const persistent = s.px !== null && d(p.x, p.y, s.px, s.py!) < PERSIST_TORSO * torso;
        if (s.out < (this.steps.holdFrames ?? HOLD_FRAMES) && !persistent) {
          s.out++; s.px = p.x; s.py = p.y;
          s.x = pr.x; s.y = pr.y; s.vx *= 0.5; s.vy *= 0.5; s.t = frame.t;
          img[i] = { ...p, x: pr.x, y: pr.y };
          this.stats.held++;
          continue;
        }
        // Persistent or held long enough: it is real. Start from it, moving as it moved since it was last drawn.
        this.stats.accepted++;
        this.s[i] = { x: p.x, y: p.y, vx: 0, vy: 0, t: frame.t, out: 0, px: null, py: null };
        continue;
      }
      const vx = (p.x - s.x) / dt, vy = (p.y - s.y) / dt;
      this.s[i] = { x: p.x, y: p.y, vx: s.vx * 0.5 + vx * 0.5, vy: s.vy * 0.5 + vy * 0.5, t: frame.t, out: 0, px: null, py: null };
    }

    // 3. Stretch limit (proximal to distal, so a moved knee carries into the shin).
    for (const [pi, di] of SEGMENTS) {
      if (!this.on("stretch") || !ok(pi) || !ok(di)) continue;
      const P = img[pi]!, D = img[di]!;
      const len = d(P.x, P.y, D.x, D.y);
      const prev = this.prevLen[pi * 33 + di];
      this.prevLen[pi * 33 + di] = len;
      if (prev === undefined || len < 1e-4) continue;
      const ms = this.steps.maxStretch ?? MAX_STRETCH;
      const lo = prev * (1 - ms), hi = prev * (1 + ms);
      if (len >= lo && len <= hi) continue;
      const target = Math.min(hi, Math.max(lo, len));
      const k = target / len;
      img[di] = { ...D, x: P.x + (D.x - P.x) * k, y: P.y + (D.y - P.y) * k };
      this.prevLen[pi * 33 + di] = target;
      const s = this.s[di]; if (s) { s.x = img[di]!.x; s.y = img[di]!.y; }
      this.stats.stretched++;
    }
    return { ...frame, image: img };
  }

  private prevLen: Record<number, number> = {};
}
