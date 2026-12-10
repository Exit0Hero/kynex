/**
 * Phase 3 movement foundation (CAMERA_ROADMAP.md, frozen criteria DF, PH, TR, CF, LR, HD). Per-rep analysis kept apart
 * from counting: what moved and how far (movement detection and depth), how it moved (phases, trajectory, range relative
 * to the person's own rest), how sure the camera was (confidence), and the form result. The count itself is still
 * decided by the tracker exactly as before (`counted` = the rep's `full`).
 *
 * Every limit here is an engineering signal limit, not a clinical one. Ranges are relative to the person's own resting
 * value; no absolute accuracy is claimed.
 */
import type { MeasurementReliability } from "./reliability.ts";
import { PRESENCE_MIN } from "./framing.ts";
import { hiddenLandmarks } from "./geometry.ts";
import type { Side } from "./landmarks.ts";
import type { PoseFrame } from "./types.ts";

/** Where a side is in its movement right now. */
export type MovePhase = "rest" | "out" | "peak" | "return";

/** Phase 4 PV1: "ok", or why a measurement was not assessed (it then carries no value). */
export type Assessed = "ok" | "low-confidence" | "no-rest" | "side-view" | "side-not-seen" | "no-cycle-start" | "gap" | "no-reference" | "no-stationary";

export interface RepAnalysis {
  /** Movement detection and depth, without form: "full" = reached full range (and the required hold), else "partial". */
  movement: { depth: "full" | "partial"; reachedFull: boolean; heldEnough: boolean };
  /** Fraction of the target range reached (the rep's progress). */
  depth: number;
  /**
   * Form assessment, separate from the movement. Phase 4 CP1: `checks` gives every existing form rule of the exercise as
   * fault / ok / not-assessed (the approved rules only; no new compensation rule).
   */
  form: { faults: string[]; unassessed: string[]; checks: Record<string, "fault" | "ok" | "not-assessed"> };
  /** Whether the app counts this rep: today's rule (full depth, held, no form fault). */
  counted: boolean;
  /** Time going out, at the peak (within PEAK_WINDOW of the rep's peak progress) and coming back, ms. */
  phases: { outMs: number; peakMs: number; returnMs: number } | null;
  /** The metric at TRAJECTORY_POINTS evenly spaced times from the start to the end of the rep. */
  trajectory: number[];
  /** Range relative to the person: resting value before the rep, excursion from it, fraction of the session's best. */
  rom: { rest: number | null; excursion: number | null; ofTarget: number; ofSessionBest: number | null };
  /**
   * Phase 4 step 2 (AV): how far this movement cycle went, from where it started (the observed reliable sample with the
   * least progress since the previous cycle ended, at most CYCLE_LOOKBACK_MS before the rep) to the rep's peak. Available
   * for continuous reps that never return to rest. Not interpolated: null with a reason when not assessed.
   */
  cycle: { start: number | null; excursion: number | null; assessed: Assessed };
  /**
   * Phase 4 step 2 (AV): range from the session reference posture (the first stationary window at rest level this
   * session). Null with a reason when no reference exists yet or confidence is low.
   */
  session: { reference: number | null; excursion: number | null; assessed: Assessed };
  /** Phase 4 BM1: rep duration, ms (null when timing is not assessed). */
  durationMs: number | null;
  /** Phase 4 BM2: mean speed going out and coming back, metric units per second (null when not assessed). */
  speed: { out: number | null; return: number | null };
  /**
   * Phase 4 BM3: time under concentric and eccentric work, ms, for exercises whose direction under gravity is
   * unambiguous (OUT_DIRECTION); null otherwise or when timing is not assessed.
   */
  muscle: { concentricMs: number; eccentricMs: number } | null;
  /** Phase 4 BM4: time near the peak (phases.peakMs) and the tracker's hold time at the end position, ms. */
  hold: { peakMs: number | null; heldMs: number };
  /** Phase 4 PV1: per measurement, assessed or why not. */
  assessed: { range: Assessed; speed: Assessed; timing: Assessed; symmetry?: Assessed };
  /** Phase 4 PV2: median body turn during the rep, degrees (0 = facing the camera, 90 = side-on). */
  view: { turnDeg: number | null };
  /** Final sprint, Section 6: what these measurements are and how far the view supports them (describes; never corrects). */
  reliability: MeasurementReliability;
  /**
   * Phase 4 BM5: bilateral exercises with a per-side metric: each side's excursion during the rep, their difference and
   * relative difference; `within` = inside the measurement uncertainty (SIDE_TIE_REL). Engineering values: the camera
   * shows a left/right bias on symmetric movements (CAMERA_ROADMAP.md, Phase 4 investigation).
   */
  symmetry?: { left: number; right: number; diff: number; rel: number; within: boolean } | null;
  /** How well the camera saw the counting landmarks during the rep (engineering limits CONF_*). */
  confidence: { seen: number; fps: number; maxGapMs: number; level: "ok" | "low" };
  /** Bilateral exercises with a per-side metric: each side's extreme during the rep. */
  sides?: { left: number | null; right: number | null };
  /** One-arm exercises: how far each arm moved during the rep and which moved more. */
  sideCheck?: {
    expected: Side;
    moved: Side | null;
    excursion: { left: number | null; right: number | null };
    mismatch: boolean;
    /**
     * LR-TIE: the two sides moved by amounts within the measurement uncertainty (difference <= SIDE_TIE_REL of the
     * larger), so no side is named (`moved` null) and no mismatch is flagged.
     */
    ambiguous: boolean;
    /** Alternating exercises: the previous recorded rep was the same side. */
    sameAsPrevious?: boolean;
  };
  /** D-MR-1: net feet travel over the rep, body heights (null = feet not seen reliably at both ends). */
  feetTravel?: number | null;
}

export const TRAJECTORY_POINTS = 21;
/**
 * Phase 4 (engineering limit, frozen in CAMERA_ROADMAP.md before implementation): left and right movements whose
 * difference is at most this share of the larger are within what the camera measures for equal movements (calibration:
 * front-view good-form squats, relative left/right knee difference p95 0.29).
 */
export const SIDE_TIE_REL = 0.3;
/**
 * Phase 4 BM3: whether going out is concentric or eccentric work, only where gravity makes it unambiguous. Lowering into a
 * squat or lunge is eccentric; lifting an arm, a shin or the hips against gravity is concentric.
 */
export const OUT_DIRECTION: Record<string, "concentric" | "eccentric"> = {
  squat: "eccentric",
  "forward-lunge": "eccentric",
  "shoulder-flexion": "concentric",
  "shoulder-abduction": "concentric",
  "seated-knee-extension": "concentric",
  "glute-bridge": "concentric",
};
/** A rep is "low confidence" when the counting landmarks were reliable for less than this share of it... */
export const CONF_MIN_SEEN = 0.8;
/** ...or when no frame arrived for longer than this. */
export const CONF_MAX_GAP_MS = 500;
/** Landmark reliability for analysis and form checks: the visibility limit the form checks already use. */
export const RELIABLE_VISIBILITY = 0.5;

/** Phase 4 AV: how far back (before the rep starts) the cycle start is looked for. */
export const CYCLE_LOOKBACK_MS = 3000;
/** Phase 4 UN: stationary window length and fewest frames in it. */
export const STATIONARY_WINDOW_MS = 1000;
export const STATIONARY_MIN_FRAMES = 8;

/** A metric sample for the stationary detector and the cycle start. */
export interface SignalSample {
  t: number;
  v: number;
  p: number;
  ok: boolean;
}

/**
 * Phase 4 UN (UC1 redesign): is this window stationary? Used for the session reference posture. The noise measurement
 * built on it was not accepted (UN4 could not be shown on recordings: CAMERA_ROADMAP.md) and is not reported. Every frame reliable, no gap longer than CONF_MAX_GAP_MS, and a
 * quadratic fit over the window changes by no more than the residual standard deviation (no movement beyond the signal's
 * own scatter; no absolute speed limit). Returns the residual SD (noise) and the median value, or null.
 */
export function stationaryWindow(w: SignalSample[]): { noise: number; value: number } | null {
  const n = w.length;
  if (n < STATIONARY_MIN_FRAMES || !w.every((x) => x.ok)) return null;
  for (let k = 1; k < n; k++) if (w[k]!.t - w[k - 1]!.t > CONF_MAX_GAP_MS) return null;
  const t0 = (w[0]!.t + w[n - 1]!.t) / 2, sc = Math.max(1, (w[n - 1]!.t - w[0]!.t) / 2);
  // Least squares v = a + b x + c x^2, x = (t - t0) / sc in [-1, 1].
  let s0 = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0, y0 = 0, y1 = 0, y2 = 0;
  for (const q of w) {
    const x = (q.t - t0) / sc, x2 = x * x;
    s0 += 1; s1 += x; s2 += x2; s3 += x2 * x; s4 += x2 * x2;
    y0 += q.v; y1 += q.v * x; y2 += q.v * x2;
  }
  const det = (m: number[][]) => m[0]![0]! * (m[1]![1]! * m[2]![2]! - m[1]![2]! * m[2]![1]!) - m[0]![1]! * (m[1]![0]! * m[2]![2]! - m[1]![2]! * m[2]![0]!) + m[0]![2]! * (m[1]![0]! * m[2]![1]! - m[1]![1]! * m[2]![0]!);
  const A = [[s0, s1, s2], [s1, s2, s3], [s2, s3, s4]];
  const D = det(A);
  if (Math.abs(D) < 1e-12) return null;
  const col = (j: number, y: number[]) => A.map((row, i) => row.map((c, k) => (k === j ? y[i]! : c)));
  const Y = [y0, y1, y2];
  const a = det(col(0, Y)) / D, b = det(col(1, Y)) / D, c = det(col(2, Y)) / D;
  let ss = 0, lo = Infinity, hi = -Infinity;
  for (const q of w) {
    const x = (q.t - t0) / sc, fit = a + b * x + c * x * x;
    ss += (q.v - fit) ** 2;
    lo = Math.min(lo, fit); hi = Math.max(hi, fit);
  }
  const noise = Math.sqrt(ss / Math.max(1, n - 3));
  if (hi - lo > noise) return null;
  return { noise, value: median(w.map((q) => q.v)) };
}

/** One frame of a rep, as the analysis needs it. */
export interface RepSample {
  t: number;
  v: number;
  p: number;
  /** All counting landmarks reliable on this frame. */
  ok: boolean;
  /** Phase 4 PV2: body turn on this frame, degrees (null = not measurable). */
  turn?: number | null;
  /** Per-side metric (bilateral) or the other side's metric (one-arm exercises). */
  left?: number | null;
  right?: number | null;
}

/** Every landmark inside the picture with visibility >= RELIABLE_VISIBILITY and, where given, presence >= PRESENCE_MIN. */
export function reliable(f: PoseFrame, ids: number[]): boolean {
  if (hiddenLandmarks(f, ids, RELIABLE_VISIBILITY).length) return false;
  return ids.every((i) => (f.image[i]?.presence ?? 1) >= PRESENCE_MIN);
}

export function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

/**
 * Peak phase = while the progress is within `window` of the rep's peak progress. Its edges are interpolated between
 * frames (PH2 attempt 2: taking the first and last frame inside cut up to one frame off each edge).
 */
export function phasesOf(samples: RepSample[], startT: number, endT: number, peakP: number, window: number) {
  const S = samples.filter((s) => s.t >= startT && s.t <= endT);
  const lim = peakP - window;
  const first = S.findIndex((s) => s.p >= lim);
  if (first < 0) return { outMs: endT - startT, peakMs: 0, returnMs: 0 };
  let last = first;
  for (let k = S.length - 1; k >= first; k--) if (S[k]!.p >= lim) { last = k; break; }
  const cross = (a: RepSample, b: RepSample) => (b.p === a.p ? b.t : a.t + ((lim - a.p) * (b.t - a.t)) / (b.p - a.p));
  const ta = first > 0 ? Math.max(startT, cross(S[first - 1]!, S[first]!)) : S[first]!.t;
  const tb = last < S.length - 1 ? Math.min(endT, cross(S[last]!, S[last + 1]!)) : S[last]!.t;
  const r = (x: number) => Math.round(x);
  return { outMs: r(ta - startT), peakMs: r(tb) - r(ta), returnMs: r(endT) - r(tb) };
}

/** The metric at n evenly spaced times from startT to endT (linear between samples; held at the ends). */
export function trajectoryOf(samples: RepSample[], startT: number, endT: number, n = TRAJECTORY_POINTS): number[] {
  if (!samples.length) return [];
  const out: number[] = [];
  let j = 0;
  for (let k = 0; k < n; k++) {
    const t = startT + ((endT - startT) * k) / (n - 1);
    while (j < samples.length - 1 && samples[j + 1]!.t <= t) j++;
    const a = samples[j]!, b = samples[Math.min(j + 1, samples.length - 1)]!;
    const v = t <= a.t || b.t === a.t ? a.v : t >= b.t ? b.v : a.v + ((b.v - a.v) * (t - a.t)) / (b.t - a.t);
    out.push(Math.round(v * 10) / 10);
  }
  return out;
}

/** Share of the rep with reliable counting landmarks, frame rate, and the longest stretch without a frame. */
export function confidenceOf(samples: RepSample[], startT: number, endT: number) {
  const dur = Math.max(1, endT - startT);
  let seen = 0;
  let maxGap = samples.length ? Math.max(0, samples[0]!.t - startT, endT - samples[samples.length - 1]!.t) : dur;
  for (let k = 0; k < samples.length; k++) {
    const next = k + 1 < samples.length ? samples[k + 1]!.t : endT;
    const gap = next - samples[k]!.t;
    maxGap = Math.max(maxGap, gap);
    if (samples[k]!.ok) seen += Math.min(gap, 200);
  }
  const share = Math.min(1, seen / dur);
  const fps = samples.length > 1 ? ((samples.length - 1) * 1000) / Math.max(1, samples[samples.length - 1]!.t - samples[0]!.t) : 0;
  return {
    seen: Math.round(share * 100) / 100,
    fps: Math.round(fps * 10) / 10,
    maxGapMs: Math.round(maxGap),
    level: share < CONF_MIN_SEEN || maxGap > CONF_MAX_GAP_MS ? ("low" as const) : ("ok" as const),
  };
}

/** The metric at time t (linear between samples; held at the ends). */
export function valueAt(samples: RepSample[], t: number): number | null {
  if (!samples.length) return null;
  let j = 0;
  while (j < samples.length - 1 && samples[j + 1]!.t <= t) j++;
  const a = samples[j]!, b = samples[Math.min(j + 1, samples.length - 1)]!;
  return t <= a.t || b.t === a.t ? a.v : t >= b.t ? b.v : a.v + ((b.v - a.v) * (t - a.t)) / (b.t - a.t);
}

/** LR-TIE: two sides' movements within the measurement uncertainty. */
export function sidesTie(a: number, b: number): boolean {
  const big = Math.max(Math.abs(a), Math.abs(b));
  return big === 0 || Math.abs(a - b) <= SIDE_TIE_REL * big;
}

/** One rep for BM6: its side (null = both) and its assessed excursion and duration (null = not assessed). */
export interface ConsistencyInput {
  side: Side | null;
  excursion: number | null;
  durationMs: number | null;
}
export type Consistency = { n: number; excursionCv: number | null; durationCv: number | null };

/**
 * Phase 4 BM6: rep-to-rep consistency per side (null side = both): coefficient of variation (SD / mean) of the excursion and
 * of the duration over reps where each is assessed; null with fewer than 3 such reps.
 */
export function consistencyOf(reps: ConsistencyInput[]): Record<"left" | "right" | "both", Consistency> {
  const cv = (xs: number[]) => {
    if (xs.length < 3) return null;
    const m = xs.reduce((a, b) => a + b, 0) / xs.length;
    if (!(m > 0)) return null;
    const sd = Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1));
    return Math.round((sd / m) * 10000) / 10000;
  };
  const out = {} as Record<"left" | "right" | "both", Consistency>;
  for (const k of ["left", "right", "both"] as const) {
    const R = reps.filter((r) => (r.side ?? "both") === k);
    const exc = R.map((r) => r.excursion).filter((x): x is number => typeof x === "number");
    const dur = R.map((r) => r.durationMs).filter((x): x is number => typeof x === "number");
    out[k] = { n: R.length, excursionCv: cv(exc), durationCv: cv(dur) };
  }
  return out;
}
