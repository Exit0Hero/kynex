/**
 * Cervical range of motion: head orientation against the upper torso, from the person's own calibrated neutral.
 * Specification: docs/cervical/2026-12-31-crom-spec.md. Research only, not clinically validated.
 * Movement, ROM, compensation, target, completion and reliability are separate answers; a target never hides a movement.
 */
import { visibility, wrap } from "../geometry.ts";
import { LM } from "../landmarks.ts";
import type { PoseFrame } from "../types.ts";
import { heldPeak, neckLever } from "../mobility/index.ts";
import { compensationsOf, DEFAULT_LIMITS, type CompensationKind, type CompensationLimits, type CompensationReading } from "./compensation.ts";
import { confidenceFor, PROVEN, worst, type CervicalMethod, type Confidence, type ConfidenceResult } from "./confidence.ts";
import { averageQuat, between, frontalOf, headTurnHint, inverse, median, mul, sagittalOf, shoulderHeights, shoulderWidth, toAngles, torsoOf, unmirror, unmirrorQuat, type Angles, type Quat } from "./orientation.ts";

export const CROM_VERSION = "crom-1.0.0";
export type CervicalMovement = "lateral-flexion" | "rotation" | "flexion-extension";
export type CervicalDirection = "left" | "right" | "flexion" | "extension";

export interface CervicalConfig {
  exerciseId: string;
  movement: CervicalMovement;
  /** Prescribed degrees per direction. Set by the physio only; the engine never changes them. */
  target: Partial<Record<CervicalDirection, number>>;
  /** A movement is noticed from here. */
  startDeg: number;
  /** A repetition counts as completed from here (and after holdMs and the return). */
  completeDeg: number;
  /** Highest prescribed angle; going past it is reported, never encouraged. */
  maxDeg: number | null;
  holdMs: number;
  /** Fastest allowed movement, degrees a second; null = not checked. */
  maxSpeed: number | null;
  returnToNeutral: boolean;
  returnDeg: number;
  limits: CompensationLimits;
  /**
   * Furthest a resting head may be from straight and still be taken as neutral. A held stretch must not become the
   * starting point (two real recordings, 31 Dec 2026). A physio raises it for a patient who cannot sit straighter.
   */
  neutralLimit: Angles;
  /** The camera source is mirrored (not just the display). */
  mirroredSource: boolean;
}
export const cervicalConfig = (movement: CervicalMovement, o: Partial<CervicalConfig> = {}): CervicalConfig => ({
  exerciseId: `cervical-${movement}`, movement, target: {}, startDeg: 8, completeDeg: 15, maxDeg: null, holdMs: 0, maxSpeed: null, returnToNeutral: true, returnDeg: 5, limits: DEFAULT_LIMITS, neutralLimit: { roll: 12, pitch: 30, yaw: 20 }, mirroredSource: false, ...o,
});

/** Extra input beside the pose: the head from the face model when it ran on this frame, and the picture's quality. */
export interface CervicalExtra { head?: Quat | null; faceConfidence?: number; light?: "good" | "poor"; blur?: "good" | "poor" }

export interface CervicalRep {
  direction: CervicalDirection;
  startedAt: number;
  endedAt: number;
  romDegrees: number | null;
  /** The owner's neck lever at the same time (side bend only): a different measure, never compared with ROM. */
  neckLeverDegrees: number | null;
  completed: boolean;
  targetReached: boolean | null;
  aboveMaximum: boolean;
  tooFast: boolean | null;
  heldMs: number;
  compensation: CompensationReading;
  compensations: CompensationKind[];
  offAxisDegrees: number | null;
  validPercent: number;
  confidence: ConfidenceResult;
}
export interface CervicalLive {
  phase: "calibrating" | "ready" | "moving" | "calibration-invalid";
  /** 0..1 while calibrating. */
  progress: number;
  method: CervicalMethod;
  /** Degrees from neutral, signed (left, flexion +); null when not measurable now. */
  angle: number | null;
  problem: "not-seen" | "no-method" | "unsteady" | "not-straight" | "moved" | null;
}
export interface CervicalROMResult {
  exerciseId: string;
  movementType: CervicalMovement;
  direction: CervicalDirection;
  neutralAngleDegrees: number | null;
  peakROMDegrees: number | null;
  averagePeakROMDegrees: number | null;
  prescribedROMDegrees: number | null;
  targetAchievementPercent: number | null;
  detectedRepetitions: number;
  completedRepetitions: number;
  measurementMethod: CervicalMethod;
  confidenceLevel: Confidence;
  confidenceReasons: string[];
  validFramePercentage: number;
  torsoCompensationDegrees: number | null;
  /** Null = the hips were not seen, so a shrug could not be judged. */
  shoulderCompensationDetected: boolean | null;
  offAxisMovementDegrees: number | null;
  neckLeverDegrees: number | null;
  calibrationValid: boolean;
  longitudinalComparisonEligible: boolean;
  timestamp: string;
  algorithmVersion: string;
}

const CALIBRATION_MS = 2500, CALIBRATION_USABLE = 0.8, CALIBRATION_SPREAD = 3;
const GAP_MS = 400, LOST_MS = 3000, MOVED_MS = 1000;
/** The body may be this far from the view a flat method needs before it stops measuring. */
const FRONT_MAX = 35, SIDE_MIN = 55;
/** Beyond these no neck goes: something was measured wrongly, so there is no number. */
const POSSIBLE: Record<CervicalMovement, number> = { "lateral-flexion": 70, rotation: 110, "flexion-extension": 100 };

interface Sample { t: number; signal: number; threeD: Angles | null; flat: number | null; eyeEar: number | null; q: Quat | null; lever: number | null; torso: { roll: number; pitch: number | null; yaw: number }; heights: { left: number; right: number } | null; ahead: number | null; width: number; turn: number; hint: number | null; seen: number; light?: "good" | "poor"; blur?: "good" | "poor" }
interface Neutral { signal: number; q: Quat | null; flat: number | null; eyeEar: number | null; lever: number | null; torso: { roll: number; pitch: number | null; yaw: number }; heights: Sample["heights"]; ahead: number | null; width: number; turn: number; hint: number | null; spread: number }
interface Open { sign: 1 | -1; samples: Sample[]; frames: number; usable: number; lastGood: number; top: number }

const mid = (v: readonly (number | null)[]): number | null => median(v.filter((x): x is number => x !== null));
const spreadOf = (v: readonly number[]): number => { const m = median(v)!; return 1.4826 * median(v.map((x) => Math.abs(x - m)))!; };

export class CervicalEngine {
  readonly config: CervicalConfig;
  private method: CervicalMethod = "UNAVAILABLE";
  private neutral: Neutral | null = null;
  private valid = false;
  private pool: { t: number; tried: boolean; s: Sample | null; flat: Sample | null }[] = [];
  private open: Open | null = null;
  private armed = false;
  private lastGood: number | null = null;
  private movedSince: number | null = null;
  private readonly done: CervicalRep[] = [];
  private framesAll = 0;
  private framesUsable = 0;
  private live: CervicalLive = { phase: "calibrating", progress: 0, method: "UNAVAILABLE", angle: null, problem: null };

  constructor(config: CervicalConfig) {
    this.config = config;
  }
  get repetitions(): readonly CervicalRep[] {
    return this.done;
  }
  snapshot(): CervicalLive {
    return this.live;
  }
  /** Asks for a new neutral. Refused during a repetition: neutral never changes silently under a movement. */
  recalibrate(): boolean {
    if (this.open) return false;
    this.neutral = null;
    this.valid = false;
    this.pool = [];
    this.armed = false;
    this.lastGood = null;
    this.movedSince = null;
    this.live = { phase: "calibrating", progress: 0, method: "UNAVAILABLE", angle: null, problem: null };
    return true;
  }

  update(frame: PoseFrame | null, extra: CervicalExtra = {}, now: number = frame?.t ?? 0): CervicalLive {
    const f = frame && this.config.mirroredSource ? unmirror(frame) : frame;
    const head = extra.head && this.config.mirroredSource ? unmirrorQuat(extra.head) : extra.head ?? null;
    if (!this.neutral) return (this.live = this.calibrate(f, head, extra, now));
    if (!this.valid) return this.live;
    // The face model may run on some frames only; frames without it say nothing either way.
    if (this.method === "3D_HEAD_TORSO" && f && extra.head === undefined) return this.live;
    const s = f ? this.sample(f, this.method, head, extra) : null;
    this.framesAll++;
    if (this.open) this.open.frames++;
    if (!s) return (this.live = this.lost(now));
    this.framesUsable++;
    this.lastGood = now;
    if (this.moved(s, now)) return (this.live = this.invalidate());
    const a = this.movement(s);
    this.track({ ...s, signal: a });
    return (this.live = { phase: this.open ? "moving" : "ready", progress: 1, method: this.method, angle: a, problem: null });
  }

  /* ------------------------------ one frame ------------------------------ */

  private sample(f: PoseFrame, method: CervicalMethod, head: Quat | null, extra: CervicalExtra): Sample | null {
    const torso = torsoOf(f);
    if (!torso) return null;
    const { movement } = this.config, turn = Math.min(90, Math.abs(torso.yaw));
    const frontal = turn <= FRONT_MAX ? frontalOf(f) : null;
    const sagittal = turn >= SIDE_MIN ? sagittalOf(f) : null;
    const q = head ? mul(inverse(torso.q), head) : null;
    const signal = method === "3D_HEAD_TORSO" ? (q ? 0 : null) : method === "2D_FRONTAL" ? (frontal?.ears ?? null) : method === "2D_SAGITTAL" ? (sagittal?.angle ?? null) : null;
    if (signal === null) return null;
    const ids = method === "2D_SAGITTAL" ? [LM.nose, sagittal!.side === "left" ? LM.leftEar : LM.rightEar, sagittal!.side === "left" ? LM.leftShoulder : LM.rightShoulder] : method === "2D_FRONTAL" ? [LM.leftEar, LM.rightEar, LM.leftShoulder, LM.rightShoulder] : [LM.leftShoulder, LM.rightShoulder];
    const seen = Math.min(...ids.map((i) => visibility(f, [i])), method === "3D_HEAD_TORSO" ? (extra.faceConfidence ?? 1) : 1);
    return {
      t: f.t, signal, threeD: null, q, flat: movement === "lateral-flexion" ? (frontal?.ears ?? null) : movement === "flexion-extension" ? (sagittal?.angle ?? null) : null,
      eyeEar: frontal && frontal.eyes !== null ? wrap(frontal.eyes - frontal.ears) : null, lever: movement === "lateral-flexion" && frontal ? (neckLever(f)?.angle ?? null) : null,
      torso: { roll: torso.trunk ?? torso.roll, pitch: method === "2D_SAGITTAL" ? sagittal!.trunk : torso.pitchKnown ? torso.pitch : null, yaw: torso.yaw },
      heights: turn <= FRONT_MAX ? shoulderHeights(f) : null, ahead: sagittal?.ahead ?? null, width: shoulderWidth(f), turn, hint: headTurnHint(f), seen, light: extra.light, blur: extra.blur,
    };
  }
  /** Degrees from neutral in the exercise's own plane; also fills in the 3D angles. */
  private movement(s: Sample): number {
    const n = this.neutral!;
    // Movement in the torso's axes: relative x transpose(neutral). See the specification, section 4.
    if (s.q && n.q) s.threeD = toAngles(mul(s.q, inverse(n.q)));
    if (this.method !== "3D_HEAD_TORSO") return wrap(s.signal - n.signal);
    const a = s.threeD!;
    return this.config.movement === "rotation" ? a.yaw : this.config.movement === "lateral-flexion" ? a.roll : a.pitch;
  }

  /* ------------------------------ neutral ------------------------------ */

  private flatMethod(): CervicalMethod {
    return this.config.movement === "lateral-flexion" ? "2D_FRONTAL" : this.config.movement === "flexion-extension" ? "2D_SAGITTAL" : "UNAVAILABLE";
  }
  private calibrate(f: PoseFrame | null, head: Quat | null, extra: CervicalExtra, now: number): CervicalLive {
    const flat = this.flatMethod();
    const threeD = f && extra.head !== undefined ? this.sample(f, "3D_HEAD_TORSO", head, extra) : null;
    this.pool.push({ t: now, tried: extra.head !== undefined, s: threeD, flat: f && flat !== "UNAVAILABLE" ? this.sample(f, flat, head, extra) : null });
    while (this.pool.length && now - this.pool[0]!.t > CALIBRATION_MS) this.pool.shift();
    const span = now - this.pool[0]!.t;
    const wait = (problem: CervicalLive["problem"], method: CervicalMethod = "UNAVAILABLE"): CervicalLive => ({ phase: "calibrating", progress: Math.min(1, span / (CALIBRATION_MS * 0.95)), method, angle: null, problem });
    // 3D when the face was found on most looks, however few looks a slow phone manages; the flat method only without a face.
    const faces = this.pool.flatMap((p) => (p.s ? [p.s] : [])), flats = this.pool.flatMap((p) => (p.flat ? [p.flat] : []));
    const looks = this.pool.filter((p) => p.tried).length;
    const use3D = faces.length >= 3 && faces.length >= looks * 0.6;
    const method: CervicalMethod = use3D ? "3D_HEAD_TORSO" : flat;
    if (method === "UNAVAILABLE") return wait(f ? "no-method" : "not-seen");
    const good = use3D ? faces : flats;
    if (!good.length || (!use3D && good.length < this.pool.length * CALIBRATION_USABLE)) return wait("not-seen", method);
    const q = averageQuat(good.flatMap((s) => (s.q ? [s.q] : [])));
    const spread = use3D && q ? median(good.map((s) => between(s.q!, q)))! * 1.4826 : spreadOf(good.map((s) => s.signal));
    const half = good.length >> 1, drift = use3D || half < 3 ? 0 : Math.abs(median(good.slice(0, half).map((s) => s.signal))! - median(good.slice(half).map((s) => s.signal))!);
    if (Math.max(spread, drift) > CALIBRATION_SPREAD) {
      this.pool.splice(0, Math.ceil(this.pool.length / 3));
      return wait("unsteady", method);
    }
    // Straight against the shoulders or against the picture: uneven shoulders and a tilted phone are both fine.
    const limit = this.config.neutralLimit, torsoRoll = median(good.map((s) => s.torso.roll))!;
    const rest = use3D && q ? toAngles(q) : { roll: method === "2D_FRONTAL" ? median(good.map((s) => s.signal))! : 0, pitch: 0, yaw: 0 };
    if (Math.min(Math.abs(rest.roll), Math.abs(rest.roll + torsoRoll)) > limit.roll || Math.abs(rest.pitch) > limit.pitch || Math.abs(rest.yaw) > limit.yaw) return wait("not-straight", method);
    if (span < CALIBRATION_MS * 0.95 || good.length < 8) return wait(null, method);
    const heights = good.flatMap((s) => (s.heights ? [s.heights] : []));
    this.neutral = {
      signal: median(good.map((s) => s.signal))!, q, flat: mid(good.map((s) => s.flat)), eyeEar: mid(good.map((s) => s.eyeEar)), lever: mid(good.map((s) => s.lever)),
      torso: { roll: median(good.map((s) => s.torso.roll))!, pitch: mid(good.map((s) => s.torso.pitch)), yaw: median(good.map((s) => s.torso.yaw))! },
      heights: heights.length ? { left: median(heights.map((h) => h.left))!, right: median(heights.map((h) => h.right))! } : null,
      ahead: mid(good.map((s) => s.ahead)), width: median(good.map((s) => s.width))!, turn: median(good.map((s) => s.turn))!, hint: mid(good.map((s) => s.hint)), spread: Math.max(spread, drift),
    };
    this.method = method;
    this.valid = true;
    this.pool = [];
    this.lastGood = now;
    return { phase: "ready", progress: 1, method, angle: 0, problem: null };
  }
  /** The camera or the person has clearly moved to a new place: the neutral no longer applies. */
  private moved(s: Sample, now: number): boolean {
    const n = this.neutral!, side = this.method === "2D_SAGITTAL";
    const off = (!side && Math.abs(s.width / n.width - 1) > 0.25 && Math.abs(s.turn - n.turn) <= 20) || Math.abs(s.turn - n.turn) > (this.config.movement === "rotation" ? 45 : 20);
    if (!off) this.movedSince = null;
    else this.movedSince ??= now;
    return this.movedSince !== null && now - this.movedSince >= MOVED_MS;
  }
  private invalidate(): CervicalLive {
    this.valid = false;
    this.open = null;
    return { phase: "calibration-invalid", progress: 0, method: this.method, angle: null, problem: "moved" };
  }
  private lost(now: number): CervicalLive {
    if (this.lastGood !== null && now - this.lastGood > LOST_MS) return this.invalidate();
    // An interrupted repetition gives no number and is not counted: what happened in the gap is unknown.
    if (this.open && now - this.open.lastGood > GAP_MS) {
      this.open = null;
      this.armed = false;
    }
    return { phase: this.open ? "moving" : "ready", progress: 1, method: this.method, angle: null, problem: "not-seen" };
  }

  /* ------------------------------ repetitions ------------------------------ */

  private track(s: Sample) {
    const c = this.config, a = s.signal, size = Math.abs(a);
    const o = this.open;
    if (o) {
      const along = a * o.sign;
      if (s.t - o.lastGood > GAP_MS) {
        this.open = null;
        this.armed = size < c.startDeg;
        return;
      }
      const back = c.returnToNeutral ? along <= c.returnDeg : along <= Math.max(c.returnDeg, o.top / 2);
      if (back) {
        this.finish(o, s.t);
        this.armed = size < c.startDeg;
        return;
      }
      o.samples.push(s);
      o.usable++;
      o.lastGood = s.t;
      o.top = Math.max(o.top, along);
    } else if (size < c.startDeg) this.armed = true;
    else if (this.armed) {
      this.open = { sign: a > 0 ? 1 : -1, samples: [s], frames: 1, usable: 1, lastGood: s.t, top: size };
      this.armed = false;
    }
  }
  private directionOf(sign: 1 | -1): CervicalDirection {
    return this.config.movement === "flexion-extension" ? (sign > 0 ? "flexion" : "extension") : sign > 0 ? "left" : "right";
  }
  private finish(o: Open, endedAt: number) {
    this.open = null;
    const c = this.config, n = this.neutral!, direction = this.directionOf(o.sign);
    const series = (get: (s: Sample) => number | null | undefined) => o.samples.flatMap((s) => { const v = get(s); return v === null || v === undefined ? [] : [{ t: s.t, a: v }]; });
    /** The largest change held for a moment, keeping its sign; null when it could not be seen on most frames. */
    const largest = (get: (s: Sample) => number | null | undefined): number | null => {
      const v = series(get);
      if (v.length < o.samples.length / 2) return null;
      const up = heldPeak(v) ?? 0, down = heldPeak(v.map((x) => ({ t: x.t, a: -x.a }))) ?? 0;
      return Math.max(up, down) <= 0 ? 0 : up >= down ? up : -down;
    };
    const peak = heldPeak(series((s) => s.signal * o.sign));
    if (peak === null || peak < c.startDeg) return; // a flicker, not a movement
    const top = o.samples.filter((s) => s.signal * o.sign >= peak * 0.8);
    const at = <T extends number>(get: (s: Sample) => T | null) => mid(top.map(get));
    const lateral = c.movement === "lateral-flexion";
    // A change of the shoulder line without the trunk (hips not seen) still counts as torso roll.
    const compensation: CompensationReading = {
      torsoRoll: this.method === "2D_SAGITTAL" ? null : largest((s) => wrap(s.torso.roll - n.torso.roll)),
      torsoPitch: n.torso.pitch === null ? null : largest((s) => (s.torso.pitch === null ? null : wrap(s.torso.pitch - n.torso.pitch!))),
      torsoYaw: this.method === "2D_SAGITTAL" ? null : largest((s) => wrap(s.torso.yaw - n.torso.yaw)),
      shrug: n.heights ? largest((s) => (s.heights ? Math.max(s.heights.left - n.heights!.left, s.heights.right - n.heights!.right) : null)) : null,
      headForward: n.ahead === null ? null : largest((s) => (s.ahead === null ? null : s.ahead - n.ahead!)),
      offAxis: this.method === "3D_HEAD_TORSO" ? Object.fromEntries((["roll", "pitch", "yaw"] as const).filter((k) => k !== (lateral ? "roll" : c.movement === "rotation" ? "yaw" : "pitch")).map((k) => [k, at((s) => s.threeD?.[k] ?? null)])) : {},
    };
    const off = Object.values(compensation.offAxis).filter((v): v is number => typeof v === "number").map(Math.abs);
    // Without the face model only a head turn can be noticed, from the picture.
    const hint = at((s) => s.hint);
    const offAxisDegrees = off.length ? Math.max(...off) : lateral && hint !== null ? Math.max(0, hint - (n.hint ?? 0)) : null;
    const lever = n.lever === null ? null : heldPeak(series((s) => (s.lever === null ? null : wrap(s.lever - n.lever!) * o.sign)));
    const flatPeak = this.method === "3D_HEAD_TORSO" && n.flat !== null ? at((s) => (s.flat === null ? null : wrap(s.flat - n.flat!) * o.sign)) : null;
    const steps = o.samples.slice(2).map((s, i) => Math.abs(s.signal - 2 * o.samples[i + 1]!.signal + o.samples[i]!.signal));
    const validPercent = Math.round((100 * o.usable) / o.frames);
    const turn = at((s) => s.turn) ?? 0;
    const confidence = confidenceFor({
      method: this.method, validPercent, visibility: at((s) => s.seen) ?? 0,
      viewError: this.method === "2D_SAGITTAL" ? 90 - turn : turn,
      outOfPlane: this.method === "2D_SAGITTAL" ? null : offAxisDegrees,
      proven: PROVEN.includes(`${this.method}/${c.movement}`),
      eyeEar: this.method === "2D_FRONTAL" && n.eyeEar !== null ? (() => { const v = at((s) => (s.eyeEar === null ? null : wrap(s.eyeEar - n.eyeEar!))); return v === null ? null : Math.abs(v); })() : null,
      methods: flatPeak === null ? null : // The ear line is known to read low, so only a flat reading above the 3D one is a warning.
        Math.max(0, flatPeak - at((s) => s.signal * o.sign)!),
      scatter: median(steps) ?? 0, calibrationSpread: n.spread, calibrationValid: this.valid,
      trunkSeen: c.movement !== "flexion-extension" || compensation.torsoPitch !== null,
      light: top.some((s) => s.light === "poor") ? "poor" : undefined, blur: top.filter((s) => s.blur === "poor").length > top.length / 2 ? "poor" : undefined,
    });
    if (peak > POSSIBLE[c.movement]) {
      confidence.level = "unavailable";
      confidence.reasons.push("not-possible");
    }
    const known = confidence.level !== "unavailable";
    const rom = known ? Math.round(peak * 10) / 10 : null;
    const threshold = Math.max(c.startDeg, Math.min(c.completeDeg, peak));
    const held = o.samples.filter((s) => s.signal * o.sign >= threshold);
    const heldMs = held.length ? held.at(-1)!.t - held[0]!.t : 0;
    const speeds = o.samples.slice(3).map((s, i) => Math.abs(s.signal - o.samples[i]!.signal) / Math.max(0.001, (s.t - o.samples[i]!.t) / 1000));
    const target = c.target[direction] ?? null;
    this.done.push({
      direction, startedAt: o.samples[0]!.t, endedAt, romDegrees: rom, neckLeverDegrees: known && lever !== null ? Math.round(lever * 10) / 10 : null,
      completed: known && peak >= c.completeDeg && heldMs >= c.holdMs, targetReached: target === null || rom === null ? null : rom >= target, aboveMaximum: known && c.maxDeg !== null && peak > c.maxDeg,
      tooFast: c.maxSpeed === null || !speeds.length ? null : [...speeds].sort((x, y) => x - y)[Math.floor(speeds.length * 0.9)]! > c.maxSpeed,
      heldMs: Math.round(heldMs), compensation, compensations: compensationsOf(compensation, c.limits), offAxisDegrees: offAxisDegrees === null ? null : Math.round(offAxisDegrees * 10) / 10, validPercent, confidence,
    });
  }

  /* ------------------------------ report ------------------------------ */

  /** One record per direction moved. Low-confidence repetitions count as movements but never raise the reported peak. */
  results(timestamp: string): CervicalROMResult[] {
    const one = (v: number | null) => (v === null ? null : Math.round(v * 10) / 10);
    const largest = (v: (number | null | undefined)[]) => { const k = v.filter((x): x is number => typeof x === "number"); return k.length ? k.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a)) : null; };
    const both: CervicalDirection[] = this.config.movement === "flexion-extension" ? ["flexion", "extension"] : ["left", "right"];
    return both.map((direction) => {
      const reps = this.done.filter((r) => r.direction === direction);
      const rank: Confidence[] = ["high", "moderate", "low"];
      const level = rank.find((l) => reps.some((r) => r.confidence.level === l)) ?? "unavailable";
      // The peak comes from trustworthy repetitions; low ones are used only when there is nothing better.
      const used = reps.filter((r) => r.romDegrees !== null && (level === "low" ? true : worst(r.confidence.level, "moderate") !== "low"));
      const roms = used.map((r) => r.romDegrees!), peak = roms.length ? Math.max(...roms) : null;
      const from = used.find((r) => r.romDegrees === peak);
      const target = this.config.target[direction] ?? null;
      const shrugs = reps.map((r) => r.compensation.shrug).filter((x) => x !== null);
      const confidenceLevel = from?.confidence.level ?? "unavailable";
      return {
        exerciseId: this.config.exerciseId, movementType: this.config.movement, direction,
        neutralAngleDegrees: this.neutral ? one(this.neutral.q && this.method === "3D_HEAD_TORSO" ? toAngles(this.neutral.q)[this.config.movement === "rotation" ? "yaw" : this.config.movement === "lateral-flexion" ? "roll" : "pitch"] : this.neutral.signal) : null,
        peakROMDegrees: peak, averagePeakROMDegrees: roms.length ? one(roms.reduce((a, b) => a + b, 0) / roms.length) : null,
        prescribedROMDegrees: target, targetAchievementPercent: target && peak !== null ? Math.round((100 * peak) / target) : null,
        detectedRepetitions: reps.length, completedRepetitions: reps.filter((r) => r.completed).length,
        measurementMethod: this.method, confidenceLevel, confidenceReasons: from?.confidence.reasons ?? [...new Set(reps.flatMap((r) => r.confidence.reasons))],
        validFramePercentage: this.framesAll ? Math.round((100 * this.framesUsable) / this.framesAll) : 0,
        torsoCompensationDegrees: one(largest(reps.flatMap((r) => [r.compensation.torsoRoll, r.compensation.torsoPitch, r.compensation.torsoYaw]))),
        shoulderCompensationDetected: shrugs.length ? reps.some((r) => r.compensations.includes("shoulder-shrug")) : null,
        offAxisMovementDegrees: one(largest(reps.map((r) => r.offAxisDegrees))), neckLeverDegrees: from?.neckLeverDegrees ?? null,
        calibrationValid: this.valid, longitudinalComparisonEligible: this.valid && (confidenceLevel === "high" || confidenceLevel === "moderate"),
        timestamp, algorithmVersion: CROM_VERSION,
      };
    });
  }
}
