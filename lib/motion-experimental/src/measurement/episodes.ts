/**
 * Sprint 3 Day 1 (criteria bench/results/2026-12-30-sprint3-day1/CRITERIA.md): movement episodes, measured independently
 * of rep counting. Fed with the tracker's own per-frame metric (no second angle calculation), it reports every movement
 * that is reliably measurable, including movements far below the counting threshold, and says why the rest are not.
 *
 * Independence (D-2): this module never reads the rep state machine, and the tracker's counting never reads it.
 * Reliability (D-3): a movement gets values only when its excursion is at least 3 x the session's noise floor (SD of the
 * metric while still, at least 2 units) and at least 5 units, it lasts at least the exercise's minimum rep time, and its
 * frames are seen with no identity doubt. No interpolation (D-4): values only from measured frames.
 * Engineering rules, not clinical thresholds; no correctness or safety meaning is attached to any episode.
 */

/** Why a frame has no measurement. */
import { localQuadratic, REFINE_HALF_WIDTH_MS } from "../quadratic.ts";

export type NotMeasuredReason = "placing" | "calibrating" | "not-visible" | "wrong-view" | "bridged" | "no-value" | "identity-doubt";

/** One frame of the measurement stream for one side. `v` is null when not measured (never 0, never carried forward). */
export interface MeasureSample {
  t: number;
  v: number | null;
  reason: NotMeasuredReason | null;
  /** Mean visibility of the required joints (0-1). */
  confidence: number;
  /** The tracker's own unsmoothed metric on this frame (TrackerOptions.peakRefinement), for the episode peak; null otherwise. */
  raw?: number | null;
  /** Sprint 3 Day 4: lowest visibility of this side's required joints on this frame (0-1); absent = treated as seen. */
  minVis?: number;
  /** Sprint 3 Day 4: the tracker's body turn on this frame, degrees; absent or null = unknown. */
  turn?: number | null;
}

/** Sprint 3 Day 4: a required joint is clearly seen at this visibility (the tracker's existing minVisibility, per joint). */
export const CLEARLY_SEEN = 0.5;
export type VisibilityClass = "fully-seen" | "partly-seen" | "hidden";

export type EpisodeLink = "counted" | "partial" | "unconfirmed" | "small";

export interface MovementEpisode {
  side: "left" | "right";
  status: "measured" | "not-measurable";
  /** Set when not measurable. */
  reason: "too-short" | "interrupted: not seen" | "interrupted: identity doubt" | "ended during movement" | null;
  startMs: number;
  peakMs: number;
  endMs: number;
  /** Resting value before the movement (median of the last still second), metric units; null when not measurable. */
  startValue: number | null;
  /** Furthest value towards the exercise's target, metric units; null when not measurable. */
  peakValue: number | null;
  /** |peak - start|, metric units; null when not measurable. */
  activeRange: number | null;
  /** The session's noise floor and the smallest excursion reported with values, at the time of the episode. */
  noiseFloor: number;
  minReliable: number;
  /** Frames in the episode, and how many carried a measurement. */
  frames: number;
  measuredFrames: number;
  /** Whether the peak reached the exercise's counting target (fact only; not a judgement). Null when not measurable. */
  reachedCountingTarget: boolean | null;
  /** Counting records that overlap this episode in time (filled by linkEpisodes). */
  links: EpisodeLink[];
  /**
   * Sprint 3 Day 4 (criteria bench/results/2026-12-31-sprint3-day4/CRITERIA.md), from the frames seen since the movement
   * was detected: fully seen = every frame measured with every required joint clearly seen; hidden = the peak frame not
   * clearly seen, or fewer than half the frames fully seen; partly seen otherwise.
   */
  visibility: VisibilityClass;
  /** Body turn at the peak frame (the tracker's own turn), degrees; null if unknown. */
  turnAtPeak: number | null;
  /** Mean over the episode's frames of the lowest required-joint visibility (0-1). Reported only. */
  confidence: number | null;
  /** Whether the episode may be used for recovery comparisons: measured, fully seen and inside the exercise's view limit. */
  reliable: boolean;
  /** Why it may not be used (empty when reliable). */
  exclusions: string[];
}

export interface EpisodeOptions {
  /** +1 when the movement increases the metric (rest < target), -1 otherwise. */
  direction: 1 | -1;
  /** Shortest movement reported with values (the exercise's minimum rep time), ms. */
  minMs: number;
  /** Counting rule, absolute metric values, only to state reachedCountingTarget. */
  countRest: number;
  countTarget: number;
  countFull: number;
  noiseFloorMin?: number;
  minExcursion?: number;
  noiseK?: number;
  /** Longest run of unmeasured frames inside a movement before it is "interrupted: not seen", ms. */
  maxGapMs?: number;
  /** Sprint 3C: a movement must stay above half its size this long, ms (0 = not asked, as in Sprint 3). */
  minHalfHeightMs?: number;
  /** Sprint 3C: the resting value measured from the joints averaged over this still stretch (null = not available). */
  restOver?: ((fromMs: number, toMs: number) => number | null) | null;
  /** Sprint 3C: the peak near this time from a curve fitted to the joints over +-halfMs (null = not available). */
  peakNear?: ((t: number, halfMs: number) => number | null) | null;
}

const sd = (xs: number[]) => {
  if (xs.length < 2) return 0;
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1));
};
const med = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); const n = s.length; return n % 2 ? s[n >> 1]! : (s[n / 2 - 1]! + s[n / 2]!) / 2; };

/** Sprint 3C: a movement of the smallest reported size must stay above half its size this long, ms; twice the size, half as
 * long (never under minHalfHeightMs). Noise is both small and brief; a real quick movement is large. */
export const SMALLEST_HALF_HEIGHT_MS = 750;

/** Sprint 3C: the peak is fitted over this share of the time spent above half the size, either way (never under 170 ms). */
export const PEAK_FIT_SHARE = 0.3;
/** Sprint 3C: still seconds this recent set the level movements are found from, ms (posture can drift over longer). */
export const REST_LEVEL_MS = 8000;

/** Longest unbroken time a movement stayed at or above half its size, ms. */
export function halfHeightMs(path: readonly { t: number; v: number }[], size: number): number {
  let best = 0, from: number | null = null;
  for (const x of path) { if (x.v >= size / 2) { from ??= x.t; best = Math.max(best, x.t - from); } else from = null; }
  return best;
}

/** Finds movement episodes on one side's measurement stream. */
export class EpisodeFinder {
  readonly side: "left" | "right";
  private o: Required<EpisodeOptions>;
  private win: { t: number; v: number }[] = [];
  private sds: number[] = [];
  private lastSdT = -Infinity;
  private rest: number | null = null;
  private rests: { t: number; v: number }[] = [];
  private fineRest: number | null = null;
  private fineT = -Infinity;
  private moving: null | { startT: number; peakT: number; peakV: number; rest: number; lastSeenT: number; frames: number; measured: number; noise: number; emin: number; raw: { t: number; v: number }[]; path: { t: number; v: number }[]; seenFrames: number; visSum: number; visN: number; peakSeen: boolean; peakTurn: number | null } = null;
  private lastT: number | null = null;
  /** Candidate movements that never reached the reliable size (not reported individually). */
  belowReliable = 0;
  readonly episodes: MovementEpisode[] = [];

  constructor(side: "left" | "right", o: EpisodeOptions) {
    this.side = side;
    this.o = { noiseFloorMin: 2, minExcursion: 5, noiseK: 3, maxGapMs: 300, minHalfHeightMs: 0, restOver: null, peakNear: null, ...o };
  }

  /** Current noise floor: the median of 1-second window SDs seen while not moving, at least noiseFloorMin
   * (attempt 1, development seeds: the 20th percentile was too optimistic on noisy still arms). */
  get noiseFloor(): number {
    if (!this.sds.length) return this.o.noiseFloorMin;
    return Math.max(this.o.noiseFloorMin, med(this.sds));
  }
  get minReliable(): number { return Math.max(this.o.noiseK * this.noiseFloor, this.o.minExcursion); }

  protected get isMoving(): boolean { return this.moving !== null; }
  protected get restLevel(): number | null { return this.rest; }

  push(s: MeasureSample): void {
    const doubt = s.reason === "identity-doubt";
    const gapSinceLast = this.lastT === null ? 0 : s.t - this.lastT;
    this.lastT = s.t;
    const mv = this.moving;
    if (mv) {
      mv.frames++;
      const mvis = s.minVis ?? 1;
      mv.visSum += mvis; mv.visN++;
      if (doubt) return this.interrupt("interrupted: identity doubt", s.t);
      if (s.v === null) { if (s.t - mv.lastSeenT > this.o.maxGapMs) this.interrupt("interrupted: not seen", s.t); return; }
      if (s.t - mv.lastSeenT > this.o.maxGapMs || gapSinceLast > this.o.maxGapMs) return this.interrupt("interrupted: not seen", s.t);
      mv.measured++;
      mv.lastSeenT = s.t;
      if (mvis >= CLEARLY_SEEN) mv.seenFrames++;
      if (s.raw !== undefined && s.raw !== null && Number.isFinite(s.raw)) mv.raw.push({ t: s.t, v: s.raw });
      const d = this.o.direction * (s.v - mv.rest);
      if (this.o.minHalfHeightMs) mv.path.push({ t: s.t, v: d });
      if (d > this.o.direction * (mv.peakV - mv.rest)) { mv.peakV = s.v; mv.peakT = s.t; mv.peakSeen = mvis >= CLEARLY_SEEN; mv.peakTurn = s.turn ?? null; }
      const exc = this.o.direction * (mv.peakV - mv.rest);
      if (d <= Math.max(0.3 * mv.emin, 0.25 * exc) && exc > 0) this.finish(s.t);
      return;
    }
    if (s.v === null || doubt || gapSinceLast > this.o.maxGapMs) {
      // Identity doubt or a loss: the resting value is re-established from a fresh still second.
      if (doubt || gapSinceLast > this.o.maxGapMs) { this.win = []; this.rest = null; this.fineRest = null; this.rests = []; }
      return;
    }
    this.win.push({ t: s.t, v: s.v });
    while (this.win.length && this.win[0]!.t < s.t - 1000) this.win.shift();
    const span = this.win.length ? s.t - this.win[0]!.t : 0;
    if (span >= 800 && this.win.length >= 8) {
      const w = sd(this.win.map((x) => x.v));
      if (s.t - this.lastSdT >= 500) { this.sds.push(w); this.lastSdT = s.t; if (this.sds.length > 600) this.sds.shift(); }
      if (w <= 1.5 * this.noiseFloor) {
        this.rest = med(this.win.map((x) => x.v));
        if (this.o.minHalfHeightMs) {
          // One still second can sit low by chance: the level movements are found from is the median of the last still seconds.
          if (s.t - (this.rests.at(-1)?.t ?? -Infinity) >= 500) this.rests.push({ t: s.t, v: this.rest });
          while (this.rests.length && s.t - this.rests[0]!.t > REST_LEVEL_MS) this.rests.shift();
          if (this.rests.length) this.rest = med(this.rests.map((x) => x.v));
        }
        if (this.o.restOver && s.t - this.fineT >= 200) { this.fineRest = this.o.restOver(this.win[0]!.t, s.t) ?? this.fineRest; this.fineT = s.t; }
      }
    }
    if (this.rest === null) return;
    const emin = this.minReliable;
    const d = this.o.direction * (s.v - this.rest);
    if (d >= 0.5 * emin) {
      // Start: back to the last sample still near rest (within 0.2 of the reliable size).
      let startT = s.t;
      for (let i = this.win.length - 1; i >= 0; i--) { if (this.o.direction * (this.win[i]!.v - this.rest) <= 0.2 * emin) break; startT = this.win[i]!.t; }
      this.moving = { startT, peakT: s.t, peakV: s.v, rest: this.rest, lastSeenT: s.t, frames: 1, measured: 1, noise: this.noiseFloor, emin, raw: s.raw !== undefined && s.raw !== null && Number.isFinite(s.raw) ? [{ t: s.t, v: s.raw }] : [],
        path: this.o.minHalfHeightMs ? this.win.filter((x) => x.t >= startT).map((x) => ({ t: x.t, v: this.o.direction * (x.v - this.rest!) })) : [],
        seenFrames: (s.minVis ?? 1) >= CLEARLY_SEEN ? 1 : 0, visSum: s.minVis ?? 1, visN: 1, peakSeen: (s.minVis ?? 1) >= CLEARLY_SEEN, peakTurn: s.turn ?? null };
    }
  }

  private base(endT: number, measured: boolean) {
    const mv = this.moving!;
    const visibility: VisibilityClass = !mv.peakSeen || mv.seenFrames * 2 < mv.frames ? "hidden" : mv.seenFrames === mv.frames ? "fully-seen" : "partly-seen";
    const exclusions: string[] = [];
    if (!measured) exclusions.push("not measured");
    exclusions.push(...this.extraExclusions());
    if (visibility !== "fully-seen") exclusions.push(visibility === "hidden" ? "joints hidden at the peak or for most of the movement" : "joints partly hidden during the movement");
    return {
      side: this.side, startMs: mv.startT, peakMs: mv.peakT, endMs: endT, noiseFloor: mv.noise, minReliable: mv.emin, frames: mv.frames, measuredFrames: mv.measured, links: [] as EpisodeLink[],
      visibility, turnAtPeak: mv.peakTurn === null ? null : Math.round(mv.peakTurn), confidence: mv.visN ? Math.round((100 * mv.visSum) / mv.visN) / 100 : null,
      reliable: exclusions.length === 0, exclusions,
    };
  }

  /** Sprint 3C: further reasons a movement may not be used for comparisons (none here). */
  protected extraExclusions(): string[] { return []; }

  private interrupt(reason: "interrupted: not seen" | "interrupted: identity doubt", t: number) {
    const mv = this.moving!;
    if (this.o.direction * (mv.peakV - mv.rest) >= mv.emin)
      this.episodes.push({ ...this.base(t, false), status: "not-measurable", reason, startValue: null, peakValue: null, activeRange: null, reachedCountingTarget: null });
    else this.belowReliable++;
    this.moving = null;
    this.win = [];
    // After a doubt or a loss the resting value may not be this person's: a fresh still second is needed first.
    this.rest = null;
    this.fineRest = null;
    this.rests = [];
  }

  private finish(t: number) {
    const mv = this.moving!;
    const exc = this.o.direction * (mv.peakV - mv.rest);
    if (exc < mv.emin) this.belowReliable++;
    else if (this.o.minHalfHeightMs && halfHeightMs(mv.path, exc) < Math.max(this.o.minHalfHeightMs, (SMALLEST_HALF_HEIGHT_MS * mv.emin) / exc)) this.belowReliable++;
    else if (t - mv.startT < this.o.minMs) this.episodes.push({ ...this.base(t, false), status: "not-measurable", reason: "too-short", startValue: null, peakValue: null, activeRange: null, reachedCountingTarget: null });
    else {
      // Attempt 1: the peak from the tracker's own unsmoothed metric, locally quadratic-smoothed (the same method as the
      // tracker's rep peak refinement), when at least 5 unsmoothed samples were seen; else the smoothed peak.
      // Sprint 3C: a slower movement turns more slowly, so its peak is fitted over a fifth of its time above half its size.
      let peak = mv.peakV;
      if (mv.raw.length >= 5) {
        const dts = mv.raw.slice(1).map((x, i) => x.t - mv.raw[i]!.t).sort((a, b) => a - b);
        const dt = dts[dts.length >> 1] ?? 33;
        let best = NaN;
        for (const v of localQuadratic(mv.raw, Math.max(REFINE_HALF_WIDTH_MS, 2.5 * dt, this.o.minHalfHeightMs ? 0.2 * halfHeightMs(mv.path, exc) : 0)))
          if (Number.isFinite(v) && (Number.isNaN(best) || this.o.direction * (v - best) > 0)) best = v;
        if (Number.isFinite(best)) peak = best;
      }
      if (this.o.peakNear) peak = this.o.peakNear(mv.peakT, Math.min(400, Math.max(170, PEAK_FIT_SHARE * halfHeightMs(mv.path, exc)))) ?? peak;
      const start = this.fineRest ?? mv.rest;
      const p = (peak - this.o.countRest) / (this.o.countTarget - this.o.countRest);
      this.episodes.push({ ...this.base(t, true), status: "measured", reason: null, startValue: start, peakValue: peak, activeRange: this.o.direction * (peak - start), reachedCountingTarget: p >= this.o.countFull });
    }
    this.moving = null;
    this.win = [];
  }

  /** Episodes so far, plus a movement still under way reported as "ended during movement" (does not change state). */
  snapshot(): MovementEpisode[] {
    const out = this.episodes.map((e) => ({ ...e, links: [...e.links] }));
    const mv = this.moving;
    if (mv && this.o.direction * (mv.peakV - mv.rest) >= mv.emin)
      out.push({ ...this.base(this.lastT ?? mv.lastSeenT, false), status: "not-measurable", reason: "ended during movement", startValue: null, peakValue: null, activeRange: null, reachedCountingTarget: null });
    return out;
  }
}

/** Joins episodes to the counting records that overlap them in time (D-5); counting records are not changed. */
export function linkEpisodes(
  episodes: MovementEpisode[],
  rec: { reps: { startMs: number; endMs: number; full: boolean; side?: string | null }[]; uncertain: { startMs: number; endMs: number; side?: string | null }[]; small?: { startMs: number; endMs: number; side?: string | null }[] },
): MovementEpisode[] {
  const hit = (e: MovementEpisode, r: { startMs: number; endMs: number; side?: string | null }) => r.startMs <= e.endMs && r.endMs >= e.startMs && (!r.side || r.side === e.side);
  for (const e of episodes) {
    const l = new Set<EpisodeLink>();
    for (const r of rec.reps) if (hit(e, r)) l.add(r.full ? "counted" : "partial");
    for (const r of rec.uncertain) if (hit(e, r)) l.add("unconfirmed");
    for (const r of rec.small ?? []) if (hit(e, r)) l.add("small");
    e.links = [...l];
  }
  return episodes;
}
