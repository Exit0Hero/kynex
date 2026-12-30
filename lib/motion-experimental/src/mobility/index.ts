/**
 * Mobility test: the furthest comfortable angle of the neck, shoulders, hips and ankles.
 * Design and frozen pass marks: docs/mobility/2026-12-31-mobility-baseline-design.md.
 * Separate from the rep tracker. Camera estimate only; not clinically validated.
 */
import { bodyTurn, facing, img, mid2, RAD, signedLean, tilt, visibility, wrap, type V2 } from "../geometry.ts";
import { idx, LM, type Side } from "../landmarks.ts";
import type { PoseFrame } from "../types.ts";

export const MOBILITY_PROTOCOL = 1;
export type MobilityJoint = "neck" | "shoulder" | "hip" | "ankle";
/** One movement in front of the camera. The neck gives both sides; the forward bend has no side. */
export interface MobilityStep { joint: MobilityJoint; side: Side | null }
export const MOBILITY_TRIES = 3;

/** The order keeps turning to a minimum: front, left side, right side (arm, bend, ankle), left side. */
export function mobilitySteps(forwardBend: boolean): MobilityStep[] {
  return [
    { joint: "neck", side: null },
    { joint: "shoulder", side: "left" },
    { joint: "shoulder", side: "right" },
    ...(forwardBend ? [{ joint: "hip" as const, side: null }] : []),
    { joint: "ankle", side: "right" },
    { joint: "ankle", side: "left" },
  ];
}

/** Smallest change (degrees) called a change. Provisional: see the design note. */
export const CHANGE_DEG: Record<MobilityJoint, number> = { neck: 11, shoulder: 23, hip: 11, ankle: 11 };

/** Why the camera is not measuring at this moment. */
export type MobilityBlock = "no-person" | "not-seen" | "face-camera" | "turn-side" | "other-side" | "stand-straight" | "knees-bent" | "heel-up" | "head-turned";

const SEEN = 0.5;
const seen = (f: PoseFrame, ids: number[]) => ids.every((i) => visibility(f, [i]) >= SEEN);

/** Signed angle (degrees) from direction a to direction b, positive when turning toward `dir` (+1 image right) from straight down. */
function turnFrom(a: V2, b: V2, dir: 1 | -1): number {
  const A = Math.atan2(a.x * dir, a.y), B = Math.atan2(b.x * dir, b.y);
  return wrap((B - A) * RAD);
}
const minus = (a: V2, b: V2): V2 => ({ x: a.x - b.x, y: a.y - b.y });

/** The side of the body nearest the camera in a side-on view (smaller depth is nearer). */
export function nearestSide(f: PoseFrame): Side | null {
  const l = (f.world[LM.leftHip]?.z ?? NaN) + (f.world[LM.leftShoulder]?.z ?? NaN);
  const r = (f.world[LM.rightHip]?.z ?? NaN) + (f.world[LM.rightShoulder]?.z ?? NaN);
  return Number.isFinite(l) && Number.isFinite(r) ? (l < r ? "left" : "right") : null;
}

/** Landmarks a step needs (also the ones drawn strongly). */
export function mobilityJoints(joint: MobilityJoint, side: Side): number[] {
  if (joint === "neck") return [LM.nose, LM.leftEar, LM.rightEar, LM.leftShoulder, LM.rightShoulder];
  const n = (["Shoulder", "Elbow", "Hip", "Knee", "Ankle", "Heel", "FootIndex"] as const);
  const use = joint === "shoulder" ? n.slice(0, 3) : joint === "hip" ? [n[0], n[2], n[3], n[4]] : n.slice(3);
  return use.map((j) => idx(side, j));
}

/**
 * How far the nose is from midway between the ears, along the ear line (1 = level with an ear). Real side bends stay
 * under 0.85 on the recorded clips; a head turned past this is not a side bend.
 */
const HEAD_TURN = 0.9;
function headTurned(f: PoseFrame): boolean {
  const l = img(f, LM.leftEar), r = img(f, LM.rightEar), n = img(f, LM.nose), m = mid2(l, r);
  const w2 = (l.x - r.x) ** 2 + (l.y - r.y) ** 2;
  return !(w2 > 0) || (2 * Math.abs((n.x - m.x) * (l.x - r.x) + (n.y - m.y) * (l.y - r.y))) / w2 > HEAD_TURN;
}

/** How far the heel may rise (change of the foot line, degrees) before an ankle reading is refused. */
const HEEL_LIFT = 10;
const KNEE_BEND = 30;

interface Reading { angle: number; foot: number }

/** The raw angle of a step in one frame. Neck: positive = toward the patient's left. */
function read(f: PoseFrame, joint: MobilityJoint, side: Side, dir: 1 | -1): Reading {
  const p = (j: "Shoulder" | "Elbow" | "Hip" | "Knee" | "Ankle" | "Heel" | "FootIndex") => img(f, idx(side, j));
  switch (joint) {
    case "neck":
      return { angle: tilt(img(f, LM.rightShoulder), img(f, LM.leftShoulder)) - tilt(img(f, LM.rightEar), img(f, LM.leftEar)), foot: 0 };
    case "shoulder": {
      // From the arm hanging along the trunk, forward and up. An arm past vertical keeps counting above 180.
      const a = turnFrom(minus(p("Hip"), p("Shoulder")), minus(p("Elbow"), p("Shoulder")), dir);
      return { angle: a < -90 ? a + 360 : a, foot: 0 };
    }
    case "hip":
      // Closing of the angle between trunk and thigh on the front of the body.
      return { angle: 180 - ((turnFrom(minus(p("Knee"), p("Hip")), minus(p("Shoulder"), p("Hip")), dir) + 360) % 360), foot: 0 };
    case "ankle":
      return { angle: signedLean(p("Ankle"), p("Knee")) * dir, foot: Math.atan2(p("Heel").y - p("FootIndex").y, Math.abs(p("FootIndex").x - p("Heel").x)) * RAD };
  }
}

function kneeBend(f: PoseFrame, side: Side): number {
  const h = img(f, idx(side, "Hip")), k = img(f, idx(side, "Knee")), a = img(f, idx(side, "Ankle"));
  return Math.abs(wrap(signedLean(k, h) - signedLean(a, k)));
}

/** Angle above which a try has begun, and the largest believable reading. */
const START: Record<MobilityJoint, number> = { neck: 10, shoulder: 25, hip: 20, ankle: 10 };
const LIMIT: Record<MobilityJoint, number> = { neck: 90, shoulder: 240, hip: 165, ankle: 75 };
/**
 * How far from the start position the first still moment may be. The neck is measured from its start, so a tilted start
 * would shift both sides by that much (two recorded clips, 31 Dec 2026: 14 degrees); it must be close to upright.
 */
const REST: Record<MobilityJoint, number> = { neck: 7, shoulder: 25, hip: 20, ankle: 15 };
const STILL_MS = 800;
/** Still = no drift between the two halves of that time, and no more scatter than camera jitter. */
const STILL_DRIFT = 3;
const STILL_SPREAD = 5;
/** The furthest angle must be held this long. */
export const HELD_MS = 250;
const HELD_MIN_FRAMES = 3;
/** A longer stretch without a usable reading ends the try with no number. */
const GAP_MS = 400;
/** Out of view longer than this: stand still again before measuring. */
const RESTART_MS = 3000;

export interface MobilityTry { side: Side | null; angle: number }
export interface MobilityLive {
  phase: "placing" | "ready" | "moving" | "done";
  block: MobilityBlock | null;
  /** Angle now (from the start position), or null when not measured. */
  angle: number | null;
  /** Side being moved now. */
  side: Side | null;
  tries: MobilityTry[];
  /** Tries started but not clearly seen. */
  missed: number;
}

interface Sample { t: number; a: number }
/** Furthest angle held for HELD_MS: the highest "lowest value" over any such stretch. */
function heldPeak(s: readonly Sample[]): number | null {
  let best: number | null = null;
  for (let i = 0; i < s.length; i++) {
    let low = s[i]!.a;
    for (let j = i; j < s.length; j++) {
      low = Math.min(low, s[j]!.a);
      if (s[j]!.t - s[i]!.t >= HELD_MS && j - i + 1 >= HELD_MIN_FRAMES) {
        if (best === null || low > best) best = low;
        break;
      }
    }
  }
  return best;
}

const average = (v: readonly number[]) => v.reduce((a, b) => a + b, 0) / v.length;
function isStill(a: readonly number[]): boolean {
  const m = average(a), half = Math.floor(a.length / 2);
  return Math.abs(average(a.slice(0, half)) - average(a.slice(half))) <= STILL_DRIFT && Math.sqrt(average(a.map((x) => (x - m) ** 2))) <= STILL_SPREAD;
}

/** Runs one step: waits for the start position, then measures up to three tries (three each side for the neck). */
export class MobilityMeasurer {
  readonly step: MobilityStep;
  private readonly tries: MobilityTry[] = [];
  private missed = 0;
  private still: { t: number; a: number; foot: number; knee: number }[] = [];
  private rest: { angle: number; foot: number } | null = null;
  private dir: 1 | -1 = 1;
  private bodySide: Side = "left";
  private moving: { side: Side | null; samples: Sample[]; lastGood: number } | null = null;
  private live: MobilityLive;
  /** Last moment seen near the start position: a try must be watched from there, never picked up half-way. */
  private lastLow = -Infinity;
  /** Last moment with a usable picture; after a long loss the start position is taken again. */
  private lastUsable: number | null = null;

  constructor(step: MobilityStep) {
    this.step = step;
    this.live = this.state("placing", null, null, null);
  }
  snapshot(): MobilityLive {
    return this.live;
  }
  /** The body side whose joints are being read (side-on steps). */
  get measuredSide(): Side {
    return this.bodySide;
  }
  /** Best try for a side (null for the forward bend), whole degrees; null when none was clearly seen. */
  best(side: Side | null): number | null {
    const v = this.tries.filter((t) => t.side === side).map((t) => t.angle);
    return v.length ? Math.round(Math.max(...v)) : null;
  }
  private count(side: Side | null) {
    return this.tries.filter((t) => t.side === side).length;
  }
  private get finished(): boolean {
    return this.step.joint === "neck" ? this.count("left") >= MOBILITY_TRIES && this.count("right") >= MOBILITY_TRIES : this.count(this.step.side) >= MOBILITY_TRIES;
  }
  private state(phase: MobilityLive["phase"], block: MobilityBlock | null, angle: number | null, side: Side | null): MobilityLive {
    return { phase: this.finished ? "done" : phase, block, angle, side, tries: [...this.tries], missed: this.missed };
  }

  private blockOf(f: PoseFrame): MobilityBlock | null {
    const { joint, side } = this.step;
    const turn = bodyTurn(f);
    if (joint === "neck") {
      if (!seen(f, mobilityJoints("neck", "left"))) return "not-seen";
      if (turn !== null && turn > 30) return "face-camera";
      return headTurned(f) ? "head-turned" : null;
    }
    // Once the start position is known the view is fixed; hips twist a little during a movement.
    if (!this.rest) {
      if (turn !== null && turn < 50) return "turn-side";
      const near = nearestSide(f);
      if (near === null) return "not-seen";
      if (side && near !== side) return "other-side";
      this.bodySide = near;
      this.dir = facing(f);
    } else if (side && nearestSide(f) !== side) return "other-side";
    return seen(f, mobilityJoints(joint, this.bodySide)) ? null : "not-seen";
  }

  update(f: PoseFrame | null, now: number = f?.t ?? 0): MobilityLive {
    if (this.live.phase === "done") return this.live;
    const block: MobilityBlock | null = f ? this.blockOf(f) : "no-person";
    if (block || !f) return (this.live = this.lost(block, now));
    this.lastUsable = now;
    const { joint } = this.step;
    const r = read(f, joint, this.bodySide, this.dir);
    if (!Number.isFinite(r.angle) || !Number.isFinite(r.foot)) return (this.live = this.lost("not-seen", now));

    if (!this.rest) {
      const knee = joint === "hip" ? kneeBend(f, this.bodySide) : 0;
      this.still.push({ t: f.t, a: r.angle, foot: r.foot, knee });
      while (this.still.length && f.t - this.still[0]!.t > STILL_MS) this.still.shift();
      const as = this.still.map((s) => s.a);
      const mean = average(as);
      if (Math.abs(mean) > REST[joint]) return (this.live = this.state("placing", "stand-straight", null, null));
      if (f.t - this.still[0]!.t >= STILL_MS * 0.85 && as.length >= 5 && isStill(as)) {
        // Only the neck is measured from its start: ears and shoulders are rarely level in the picture. The other three
        // are measured against the body itself, so a stooped start is not hidden.
        this.rest = { angle: joint === "neck" ? mean : 0, foot: average(this.still.map((s) => s.foot)) };
        return (this.live = this.state("ready", null, 0, null));
      }
      return (this.live = this.state("placing", null, null, null));
    }

    if (joint === "hip" && kneeBend(f, this.bodySide) > KNEE_BEND) return (this.live = this.lost("knees-bent", now));
    if (joint === "ankle" && r.foot - this.rest.foot < -HEEL_LIFT) return (this.live = this.lost("heel-up", now));
    const signed = r.angle - this.rest.angle;
    const side: Side | null = joint === "neck" ? (signed >= 0 ? "left" : "right") : this.step.side;
    const a = joint === "neck" ? Math.abs(signed) : signed;
    if (a > LIMIT[joint]) return (this.live = this.lost("not-seen", now));

    if (this.moving) {
      const gap = f.t - this.moving.lastGood > GAP_MS;
      const top = Math.max(...this.moving.samples.map((s) => s.a));
      const back = a < Math.max(START[joint], top * 0.4) || this.moving.side !== side;
      if (gap) this.drop();
      else if (back) this.finishTry();
      else {
        this.moving.samples.push({ t: f.t, a });
        this.moving.lastGood = f.t;
      }
    } else if (a < START[joint]) this.lastLow = f.t;
    else if (f.t - this.lastLow <= GAP_MS && (joint !== "neck" || this.count(side) < MOBILITY_TRIES)) {
      this.moving = { side, samples: [{ t: f.t, a }], lastGood: f.t };
    }
    return (this.live = this.state(this.moving ? "moving" : "ready", null, Math.max(0, Math.round(a)), side));
  }

  /** No usable reading: a long gap during a try discards that try. */
  private lost(block: MobilityBlock | null, now: number): MobilityLive {
    this.still = [];
    if (this.lastUsable !== null && now - this.lastUsable > RESTART_MS) this.rest = null;
    if (this.moving && now - this.moving.lastGood > GAP_MS) this.drop();
    return this.state(this.moving ? "moving" : this.rest ? "ready" : "placing", block, null, null);
  }
  private drop() {
    this.moving = null;
    this.missed++;
  }
  private finishTry() {
    const m = this.moving!;
    this.moving = null;
    const peak = heldPeak(m.samples);
    if (peak !== null && peak >= START[this.step.joint]) this.tries.push({ side: m.side, angle: Math.round(peak * 10) / 10 });
  }
}

/* ---------------------------- Live labels (drawing only) ---------------------------- */

export interface AngleLabel { at: V2; deg: number }
/** Small angle labels on the other joints that are clearly seen, in picture coordinates (0..1). Never used for results. */
export function liveLabels(f: PoseFrame, view: "front" | "side", near: Side): AngleLabel[] {
  const out: AngleLabel[] = [];
  const bend = (a: number, b: number, c: number) => {
    if (!seen(f, [a, b, c])) return;
    const u = signedLean(img(f, b), img(f, a)), v = signedLean(img(f, c), img(f, b));
    const p = f.image[b]!;
    if (Number.isFinite(u) && Number.isFinite(v)) out.push({ at: { x: p.x, y: p.y }, deg: Math.round(Math.abs(wrap(u - v))) });
  };
  for (const s of view === "front" ? (["left", "right"] as const) : [near]) {
    bend(idx(s, "Shoulder"), idx(s, "Elbow"), idx(s, "Wrist"));
    bend(idx(s, "Hip"), idx(s, "Knee"), idx(s, "Ankle"));
    if (view === "side") bend(idx(s, "Shoulder"), idx(s, "Hip"), idx(s, "Knee"));
  }
  if (view === "front" && seen(f, [LM.leftShoulder, LM.rightShoulder])) {
    const m = mid2(f.image[LM.leftShoulder]!, f.image[LM.rightShoulder]!);
    out.push({ at: m, deg: Math.round(Math.abs(tilt(img(f, LM.leftShoulder), img(f, LM.rightShoulder)))) });
  }
  return out;
}
/** Where the large label goes. */
export function mainLabelAt(f: PoseFrame, joint: MobilityJoint, near: Side): V2 | null {
  const i = joint === "neck" ? LM.nose : idx(near, joint === "shoulder" ? "Shoulder" : joint === "hip" ? "Hip" : "Ankle");
  const p = f.image[i];
  return p ? { x: p.x, y: p.y } : null;
}
