/**
 * Phase 3 movement foundation (CAMERA_ROADMAP.md, frozen criteria DF, PH, TR, CF, LR, HD). Per-rep analysis kept apart
 * from counting: what moved and how far (movement detection and depth), how it moved (phases, trajectory, range relative
 * to the person's own rest), how sure the camera was (confidence), and the form result. The count itself is still
 * decided by the tracker exactly as before (`counted` = the rep's `full`).
 *
 * Every limit here is an engineering signal limit, not a clinical one. Ranges are relative to the person's own resting
 * value; no absolute accuracy is claimed.
 */
import { PRESENCE_MIN } from "./framing.ts";
import { hiddenLandmarks } from "./geometry.ts";
import type { Side } from "./landmarks.ts";
import type { PoseFrame } from "./types.ts";

/** Where a side is in its movement right now. */
export type MovePhase = "rest" | "out" | "peak" | "return";

export interface RepAnalysis {
  /** Movement detection and depth, without form: "full" = reached full range (and the required hold), else "partial". */
  movement: { depth: "full" | "partial"; reachedFull: boolean; heldEnough: boolean };
  /** Fraction of the target range reached (the rep's progress). */
  depth: number;
  /** Form assessment, separate from the movement. */
  form: { faults: string[]; unassessed: string[] };
  /** Whether the app counts this rep: today's rule (full depth, held, no form fault). */
  counted: boolean;
  /** Time going out, at the peak (within PEAK_WINDOW of the rep's peak progress) and coming back, ms. */
  phases: { outMs: number; peakMs: number; returnMs: number };
  /** The metric at TRAJECTORY_POINTS evenly spaced times from the start to the end of the rep. */
  trajectory: number[];
  /** Range relative to the person: resting value before the rep, excursion from it, fraction of the session's best. */
  rom: { rest: number | null; excursion: number | null; ofTarget: number; ofSessionBest: number | null };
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
    /** Alternating exercises: the previous recorded rep was the same side. */
    sameAsPrevious?: boolean;
  };
  /** D-MR-1: net feet travel over the rep, body heights (null = feet not seen reliably at both ends). */
  feetTravel?: number | null;
}

export const TRAJECTORY_POINTS = 21;
/** A rep is "low confidence" when the counting landmarks were reliable for less than this share of it... */
export const CONF_MIN_SEEN = 0.8;
/** ...or when no frame arrived for longer than this. */
export const CONF_MAX_GAP_MS = 500;
/** Landmark reliability for analysis and form checks: the visibility limit the form checks already use. */
export const RELIABLE_VISIBILITY = 0.5;

/** One frame of a rep, as the analysis needs it. */
export interface RepSample {
  t: number;
  v: number;
  p: number;
  /** All counting landmarks reliable on this frame. */
  ok: boolean;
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
