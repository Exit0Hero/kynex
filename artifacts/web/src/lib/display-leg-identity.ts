import type { PoseFrame } from "@kynex/motion-experimental";

/**
 * Display only (24 Dec 2026, skeleton-stability attempt 3; docs/camera-evidence/2026-12-24_skeleton-stability-criteria.md).
 * Hip-anchored leg identity for the drawing. Never reaches the tracker, measurements, coaching or reports.
 *
 * The flaw it corrects (attempt 2): label continuity compared new points with the previous DRAWING, so one exchange was
 * carried forward for as long as the legs stayed apart, and a hip could be joined to the other leg's knee.
 *
 * Here the drawing exchanges the model's leg labels only while there is evidence for it:
 * 1. Evidence: the model's own knee/ankle labels jump to the other leg between two consecutive frames (its raw points,
 *    not the drawing). Each such jump toggles the exchange.
 * 2. Hip anchor (veto): where the hips are clearly apart (not side-on) and the knees too, an exchange that would put
 *    each knee on the other hip's side is refused. It never creates an exchange (angled lunges cross on screen).
 * 3. Withhold rather than invent: when identity cannot be told (knees and ankles overlapping, a leg joint below
 *    confidence, a gap, a re-acquisition) the drawing uses the model's labels unchanged.
 * 4. No exchange is held longer than MAX_EXCHANGE_MS without fresh evidence.
 */
const LEG_PAIRS: [number, number][] = [[25, 26], [27, 28], [29, 30], [31, 32]];
/** Joints whose label jump is the evidence (knees and ankles: the feet follow the ankles). */
const EVIDENCE: [number, number][] = [[25, 26], [27, 28]];
const MIN_VIS = 0.5;
const GAP_MS = 500;
export const MAX_EXCHANGE_MS = 2000;
/** A raw label jump: the exchanged pairing costs less than this share of the reported one... */
const JUMP_RATIO = 0.5;
/** ...and the reported pairing moved at least this fraction of a torso per joint. */
const JUMP_MIN_TORSO = 0.15;
/** Legs closer than this (torso fractions) at both knees and ankles cannot be told apart. */
const OVERLAP_TORSO = 0.12;
/** Hips this far apart (torso fractions, aspect-corrected) are not side-on: the hip anchor applies. */
const HIPS_APART_TORSO = 0.25;
const KNEES_APART_TORSO = 0.15;

type XY = { x: number; y: number };

export class LegIdentity {
  /** True while the drawing exchanges the model's leg labels. */
  exchanged = false;
  stats = { frames: 0, jumps: 0, anchored: 0, withheld: 0, expired: 0 };
  private prev: XY[] | null = null;
  private lastT: number | null = null;
  private since = 0;
  private torso: number | null = null;

  reset(): void {
    this.exchanged = false;
    this.prev = null;
    this.lastT = null;
    this.torso = null;
  }

  /** The drawn label of an engine joint, for side-specific overlays (red joints). */
  drawnJoint(j: number): number {
    if (!this.exchanged) return j;
    for (const [l, r] of LEG_PAIRS) { if (j === l) return r; if (j === r) return l; }
    return j;
  }

  apply(frame: PoseFrame): PoseFrame {
    this.stats.frames++;
    const a = Number.isFinite(frame.aspect) && frame.aspect! > 0 ? frame.aspect! : 0.75;
    if (frame.reacquired || (this.lastT !== null && (frame.t - this.lastT > GAP_MS || frame.t <= this.lastT))) this.reset();
    this.lastT = frame.t;
    const img = frame.image;
    const ok = (i: number) => { const p = img[i]; return !!p && Number.isFinite(p.x) && Number.isFinite(p.y) && (p.visibility ?? 1) >= MIN_VIS; };
    const d = (p: XY, q: XY) => Math.hypot((p.x - q.x) * a, p.y - q.y);
    const midOf = (i: number, k: number) => ({ x: (img[i]!.x + img[k]!.x) / 2, y: (img[i]!.y + img[k]!.y) / 2 });
    if (ok(11) && ok(12) && ok(23) && ok(24)) {
      const t = d(midOf(11, 12), midOf(23, 24));
      if (t > 0.02) this.torso = this.torso === null ? t : this.torso * 0.9 + t * 0.1;
    }
    const torso = this.torso ?? 0.25;
    const legsSeen = EVIDENCE.every(([l, r]) => ok(l) && ok(r));
    const raw = img.map((p) => ({ x: p.x, y: p.y }));

    if (!legsSeen) {
      // 3. Cannot tell: the model's labels, unchanged.
      if (this.exchanged) this.stats.withheld++;
      this.exchanged = false;
      this.prev = null;
      return frame;
    }
    // 1. Evidence: a jump in the model's own labels between consecutive frames.
    // Evidence only where the labels can be told apart: both knees and both ankles clearly apart in both frames.
    const apart = (p: XY[]) => EVIDENCE.every(([l, r]) => d(p[l]!, p[r]!) >= OVERLAP_TORSO * torso);
    if (this.prev && apart(this.prev) && apart(raw)) {
      let id = 0, sw = 0;
      for (const [l, r] of EVIDENCE) {
        id += d(raw[l]!, this.prev[l]!) + d(raw[r]!, this.prev[r]!);
        sw += d(raw[l]!, this.prev[r]!) + d(raw[r]!, this.prev[l]!);
      }
      if (id > JUMP_MIN_TORSO * torso * EVIDENCE.length && sw < JUMP_RATIO * id) {
        this.exchanged = !this.exchanged;
        this.since = frame.t;
        this.stats.jumps++;
      }
    }
    this.prev = raw;
    // 3. Overlapping legs: identity cannot be told; use the model's labels.
    const overlap = EVIDENCE.every(([l, r]) => d(raw[l]!, raw[r]!) < OVERLAP_TORSO * torso);
    if (overlap && this.exchanged) { this.exchanged = false; this.stats.withheld++; }
    // 2. Hip anchor (veto only) where the body is not side-on: never draw an exchange that puts each knee on the other
    // hip's side when the model's own labels keep them on their own side. It never creates an exchange: in an angled
    // lunge a front knee can cross the hip line on screen, and the model's labels are then the better evidence.
    if (this.exchanged && ok(23) && ok(24)) {
      const hipDx = (raw[23]!.x - raw[24]!.x) * a, kneeDx = (raw[25]!.x - raw[26]!.x) * a;
      if (Math.abs(hipDx) > HIPS_APART_TORSO * torso && Math.abs(kneeDx) > KNEES_APART_TORSO * torso && Math.sign(hipDx) === Math.sign(kneeDx)) {
        this.exchanged = false; this.stats.anchored++;
      }
    }
    // 4. Expiry without fresh evidence.
    if (this.exchanged && frame.t - this.since > MAX_EXCHANGE_MS) { this.exchanged = false; this.stats.expired++; }
    if (!this.exchanged) return frame;
    const out = img.map((p) => ({ ...p }));
    for (const [l, r] of LEG_PAIRS) { const t = out[l]!; out[l] = out[r]!; out[r] = t; }
    return { ...frame, image: out };
  }
}
