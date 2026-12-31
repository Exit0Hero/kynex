/**
 * Mobility test: the furthest comfortable angle of the neck, shoulders, hips and ankles.
 * Design and frozen pass marks: docs/mobility/2026-12-31-mobility-baseline-design.md.
 * Separate from the rep tracker. Camera estimate only; not clinically validated.
 */
import { bodyTurn, facing, img, mid2, RAD, signedLean, visibility, wrap, type V2 } from "../geometry.ts";
import { idx, LM, type Side } from "../landmarks.ts";
import type { PoseFrame } from "../types.ts";

/**
 * 2 (31 Dec 2026): the neck is a lever on the shoulder line; before, the tilt of the ear line. 3 (same day): each
 * person's own shoulder line is learned first and need not be level. 4 (same day): shoulders that come up toward the
 * head are taken out of the angle. Different versions are never compared.
 */
export const MOBILITY_PROTOCOL = 4;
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
export type MobilityBlock = "no-person" | "not-seen" | "face-camera" | "turn-side" | "other-side" | "stand-straight" | "knees-bent" | "heel-up" | "head-turned" | "shoulders-level" | "shoulders-still";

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

/**
 * The neck as a lever on the shoulder line (owner's method, 31 Dec 2026). The line from shoulder to shoulder is the
 * fixed base; upright, the neck makes a right angle with it on both sides, and what it moves away from that is the
 * result. The lever turns at the base of the neck, a little above the middle of the line (NECK_BASE shoulder widths,
 * provisional: the camera's shoulder points are the joints, lower than the base of the neck), and ends midway
 * between the ears. The phone's own tilt cancels out, because everything is relative to the shoulders.
 */
export const NECK_BASE = 0.15;
export interface NeckLever { left: V2; right: V2; middle: V2; base: V2; head: V2; /** Slope of the shoulder line, degrees. */ line: number; /** From the right angle, positive toward the patient's left. */ angle: number }
/** Points in square units (x times the picture's aspect), or null when they fall together. `line` = a steadier slope to use. */
export function neckLever(f: PoseFrame, line?: number): NeckLever | null {
  const left = img(f, LM.leftShoulder), right = img(f, LM.rightShoulder), head = mid2(img(f, LM.leftEar), img(f, LM.rightEar));
  const width = Math.hypot(left.x - right.x, left.y - right.y);
  if (!(width > 0)) return null;
  const slope = line ?? Math.atan2(left.y - right.y, left.x - right.x) * RAD;
  const ux = Math.cos(slope / RAD), uy = Math.sin(slope / RAD);
  const middle = mid2(left, right);
  const base = { x: middle.x + uy * NECK_BASE * width, y: middle.y - ux * NECK_BASE * width };
  const hx = head.x - base.x, hy = head.y - base.y;
  return { left, right, middle, base, head, line: slope, angle: Math.atan2(hx * ux + hy * uy, hx * uy - hy * ux) * RAD };
}
/** The lever's length and how far the nose is below the ears along it, in shoulder widths. */
function neckShape(f: PoseFrame): { length: number; nose: number } {
  const n = neckLever(f)!, w = Math.hypot(n.left.x - n.right.x, n.left.y - n.right.y), nose = img(f, LM.nose);
  const l = img(f, LM.leftEar), r = img(f, LM.rightEar), e = Math.hypot(l.x - r.x, l.y - r.y) || 1;
  return { length: Math.hypot(n.head.x - n.base.x, n.head.y - n.base.y) / w, nose: Math.abs((nose.x - n.head.x) * (l.y - r.y) - (nose.y - n.head.y) * (l.x - r.x)) / (e * w) };
}
/** The neck is measured with both shoulders and the nose clear; an ear turned from view may be faint, never both. */
function neckSeen(f: PoseFrame): boolean {
  const ears = [visibility(f, [LM.leftEar]), visibility(f, [LM.rightEar])];
  return seen(f, [LM.nose, LM.leftShoulder, LM.rightShoulder]) && Math.max(...ears) >= SEEN && Math.min(...ears) >= 0.2;
}
/**
 * Shoulders need not be level: many people's are not. Each person's own line is learned first, once both shoulders have
 * been steady for SHOULDERS_MS. Only a slope no body has (the phone held far from upright) is refused.
 */
const SHOULDERS_LEVEL = 30, SHOULDERS_MS = 1200;
/** Steady: the line turns less than this between the two halves of that time, with less scatter, and does not travel. */
const LINE_DRIFT = 1.5, LINE_SPREAD = 3, SHOULDERS_TRAVEL = 0.08;
/** During a try the shoulders may move this much from the person's own line. */
const SHOULDERS_MOVE = 15;
/**
 * Shoulders pulled up make the neck look shorter, so the lever reads too much. How far they came up is what the length of
 * the lever lacks for a bend of that size, in neck lengths (a phone that moves cannot cause it). Real clean bends stay
 * within RISE_FREE (bench/mobility/shoulders.ts); the rest is taken out of the angle, and past RISE_MOVE the try is refused.
 */
const RISE_FREE = 0.1, RISE_MOVE = 0.4;
/** Looking down shortens the neck too: the nose then drops below the ears by more than this (shoulder widths). */
const NOD = 0.08;
/** The person is told to keep the shoulders still from here, long before a try is lost, and until they are back. */
const WARN = { tilt: 7, rise: 0.2 }, WARN_OFF = { tilt: 5, rise: 0.14 }, WARN_MS = 200;
/** With the head upright, the line the warning compares with follows slowly: a phone settling in the hand is no shoulder movement. */
const WARN_LINE_MS = 3000;
/** The shoulder line is steadied over about this long; the head is not, so the movement is not delayed. */
const LINE_MS = 200;

/** How far the heel may rise (change of the foot line, degrees) before an ankle reading is refused. */
const HEEL_LIFT = 10;
const KNEE_BEND = 30;

interface Reading { angle: number; foot: number }

/** The raw angle of a step in one frame. Neck: positive = toward the patient's left. */
function read(f: PoseFrame, joint: MobilityJoint, side: Side, dir: 1 | -1, line?: number): Reading {
  const p = (j: "Shoulder" | "Elbow" | "Hip" | "Knee" | "Ankle" | "Heel" | "FootIndex") => img(f, idx(side, j));
  switch (joint) {
    case "neck":
      return { angle: neckLever(f, line)?.angle ?? NaN, foot: 0 };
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
  /** Why each of those was lost, in order. */
  lost: MobilityBlock[];
  /** Neck: what is being learned before the first try, and how far along (0..1). */
  setup: "shoulders" | "head" | null;
  hold: number;
  /** Neck: the shoulders are moving along more than a little; ask the person to keep them still. */
  shouldersMoving: boolean;
}

interface Sample { t: number; a: number }
/** Furthest angle held for HELD_MS: the highest "lowest value" over any such stretch. */
export function heldPeak(s: readonly Sample[]): number | null {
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
const drift = (a: readonly number[]) => Math.abs(average(a.slice(0, Math.floor(a.length / 2))) - average(a.slice(Math.floor(a.length / 2))));
function isStill(a: readonly number[], maxDrift = STILL_DRIFT, maxSpread = STILL_SPREAD): boolean {
  const m = average(a);
  return drift(a) <= maxDrift && Math.sqrt(average(a.map((x) => (x - m) ** 2))) <= maxSpread;
}

/** Runs one step: waits for the start position, then measures up to three tries (three each side for the neck). */
export class MobilityMeasurer {
  readonly step: MobilityStep;
  private readonly tries: MobilityTry[] = [];
  private readonly lostWhy: MobilityBlock[] = [];
  private lastBlock: MobilityBlock = "not-seen";
  /** Neck: the steadied slope of the shoulder line, and its slope at the start. */
  private line: { t: number; deg: number } | null = null;
  /** Neck: this person's own shoulder line, and the steady moments it is being learned from. */
  private level: number | null = null;
  private steady: { t: number; line: number; x: number; y: number; width: number }[] = [];
  private still: { t: number; a: number; foot: number; knee: number; length: number; nose: number }[] = [];
  private rest: { angle: number; foot: number; length: number; nose: number } | null = null;
  /** Neck: shoulder movement for the warning. */
  private warn = { on: false, since: null as number | null, line: 0, at: 0 };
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
  /** For the drawing: the steadied shoulder line, and where upright was at the start (null before the start). */
  get neckFrame(): { line: number; upright: number | null } | null {
    return this.line && { line: this.line.deg, upright: this.rest?.angle ?? null };
  }
  private get finished(): boolean {
    return this.step.joint === "neck" ? this.count("left") >= MOBILITY_TRIES && this.count("right") >= MOBILITY_TRIES : this.count(this.step.side) >= MOBILITY_TRIES;
  }
  private state(phase: MobilityLive["phase"], block: MobilityBlock | null, angle: number | null, side: Side | null): MobilityLive {
    return { phase: this.finished ? "done" : phase, block, angle, side, tries: [...this.tries], missed: this.lostWhy.length, lost: [...this.lostWhy], ...this.setup(), shouldersMoving: this.warn.on };
  }

  private setup(): Pick<MobilityLive, "setup" | "hold"> {
    if (this.step.joint !== "neck" || this.rest) return { setup: null, hold: 1 };
    const s = this.level === null ? this.steady : this.still;
    const need = (this.level === null ? SHOULDERS_MS : STILL_MS) * 0.85;
    return { setup: this.level === null ? "shoulders" : "head", hold: s.length ? Math.min(1, (s[s.length - 1]!.t - s[0]!.t) / need) : 0 };
  }
  /** Warns after a short moment, so a jitter does not, and stays until the shoulders are clearly back. */
  private watchShoulders(tilt: number, rise: number, t: number) {
    const limit = this.warn.on ? WARN_OFF : WARN;
    const moving = tilt > limit.tilt || rise > limit.rise;
    if (!moving) this.warn = { ...this.warn, on: false, since: null };
    else {
      this.warn.since ??= t;
      if (t - this.warn.since >= WARN_MS) this.warn.on = true;
    }
  }
  /** Learns the person's own shoulder line; true once it is known. */
  private learnShoulders(f: PoseFrame): boolean {
    if (this.level !== null) return true;
    const n = neckLever(f);
    if (!n) return false;
    const s = this.steady;
    s.push({ t: f.t, line: n.line, x: n.middle.x, y: n.middle.y, width: Math.hypot(n.left.x - n.right.x, n.left.y - n.right.y) });
    while (s.length && f.t - s[0]!.t > SHOULDERS_MS) s.shift();
    if (s.length < 5) return false;
    const travel = Math.hypot(drift(s.map((p) => p.x)), drift(s.map((p) => p.y))) / average(s.map((p) => p.width));
    if (!isStill(s.map((p) => p.line), LINE_DRIFT, LINE_SPREAD) || travel > SHOULDERS_TRAVEL) {
      s.splice(0, Math.ceil(s.length / 3)); // moving: keep only the latest part, so the wait starts again smoothly
      return false;
    }
    if (f.t - s[0]!.t < SHOULDERS_MS * 0.85) return false;
    this.level = average(s.map((p) => p.line));
    this.line = { t: f.t, deg: this.level };
    this.steady = [];
    return false;
  }

  private blockOf(f: PoseFrame): MobilityBlock | null {
    const { joint, side } = this.step;
    const turn = bodyTurn(f);
    if (joint === "neck") {
      if (!neckSeen(f)) return "not-seen";
      if (turn !== null && turn > 30) return "face-camera";
      const now = neckLever(f)?.line ?? NaN;
      // The person's own line is learned only with both shoulders inside the picture, never from guessed points.
      if (this.level === null && [LM.leftShoulder, LM.rightShoulder].some((i) => f.image[i]!.x < 0.01 || f.image[i]!.x > 0.99 || f.image[i]!.y > 0.99)) return "not-seen";
      if (this.level === null) return Math.abs(now) > SHOULDERS_LEVEL ? "shoulders-level" : null;
      if (headTurned(f)) return "head-turned";
      return Math.abs(wrap(now - this.level)) > SHOULDERS_MOVE ? "shoulders-still" : null;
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
    if (block) this.warn = { ...this.warn, on: block === "shoulders-still", since: null };
    if (block || !f) return (this.live = this.lost(block, now));
    this.lastUsable = now;
    const { joint } = this.step;
    if (joint === "neck") {
      if (!this.learnShoulders(f)) return (this.live = this.state("placing", null, null, null));
      const slope = neckLever(f)?.line ?? 0, k = this.line ? 1 - Math.exp(-Math.max(0, f.t - this.line.t) / LINE_MS) : 1;
      this.line = { t: f.t, deg: this.line ? this.line.deg + k * wrap(slope - this.line.deg) : slope };
    }
    const r = read(f, joint, this.bodySide, this.dir, this.line?.deg);
    if (!Number.isFinite(r.angle) || !Number.isFinite(r.foot)) return (this.live = this.lost("not-seen", now));

    if (!this.rest) {
      const knee = joint === "hip" ? kneeBend(f, this.bodySide) : 0;
      this.still.push({ t: f.t, a: r.angle, foot: r.foot, knee, ...(joint === "neck" ? neckShape(f) : { length: 1, nose: 0 }) });
      while (this.still.length && f.t - this.still[0]!.t > STILL_MS) this.still.shift();
      const as = this.still.map((s) => s.a);
      const mean = average(as);
      // Uneven shoulders under an upright head, or level shoulders on a tilted phone, are both a straight start.
      const off = joint === "neck" ? Math.min(Math.abs(mean), Math.abs(mean + this.level!)) : Math.abs(mean);
      if (off > REST[joint]) return (this.live = this.state("placing", "stand-straight", null, null));
      if (f.t - this.still[0]!.t >= STILL_MS * 0.85 && as.length >= 5 && isStill(as)) {
        // Only the neck is measured from its start: nobody's resting right angle is exactly 90. The other three
        // are measured against the body itself, so a stooped start is not hidden.
        this.rest = { angle: joint === "neck" ? mean : 0, foot: average(this.still.map((s) => s.foot)), length: average(this.still.map((s) => s.length)), nose: average(this.still.map((s) => s.nose)) };
        this.warn = { on: false, since: null, line: this.line?.deg ?? 0, at: f.t };
        return (this.live = this.state("ready", null, 0, null));
      }
      return (this.live = this.state("placing", null, null, null));
    }

    if (joint === "hip" && kneeBend(f, this.bodySide) > KNEE_BEND) return (this.live = this.lost("knees-bent", now));
    if (joint === "ankle" && r.foot - this.rest.foot < -HEEL_LIFT) return (this.live = this.lost("heel-up", now));
    let signed = r.angle - this.rest.angle;
    if (joint === "neck") {
      const shape = neckShape(f), d = signed / RAD, x = (Math.sin(d) * shape.length) / this.rest.length, y = (Math.cos(d) * shape.length) / this.rest.length;
      const rise = Math.sqrt(1 - Math.min(1, x * x)) - y, shrug = shape.nose - this.rest.nose > NOD ? 0 : rise;
      const line = this.line?.deg ?? this.warn.line;
      if (Math.abs(signed) < START.neck && !this.warn.on) this.warn.line += (1 - Math.exp(-Math.max(0, f.t - this.warn.at) / WARN_LINE_MS)) * wrap(line - this.warn.line);
      this.warn.at = f.t;
      this.watchShoulders(Math.abs(wrap(line - this.warn.line)), shrug, f.t);
      if (shrug > RISE_MOVE) return (this.live = this.lost("shoulders-still", now));
      if (shrug > RISE_FREE) signed = Math.atan2(x, y + shrug - RISE_FREE) * RAD;
    }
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
    this.steady = [];
    if (block) this.lastBlock = block;
    if (this.lastUsable !== null && now - this.lastUsable > GAP_MS) this.line = null;
    if (this.lastUsable !== null && now - this.lastUsable > RESTART_MS) this.rest = this.level = null;
    if (this.moving && now - this.moving.lastGood > GAP_MS) this.drop();
    return this.state(this.moving ? "moving" : this.rest ? "ready" : "placing", block, null, null);
  }
  private drop() {
    this.moving = null;
    this.lostWhy.push(this.lastBlock);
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
  return out;
}
/** Where the large label goes. */
export function mainLabelAt(f: PoseFrame, joint: MobilityJoint, near: Side): V2 | null {
  const i = joint === "neck" ? LM.nose : idx(near, joint === "shoulder" ? "Shoulder" : joint === "hip" ? "Hip" : "Ankle");
  const p = f.image[i];
  return p ? { x: p.x, y: p.y } : null;
}
