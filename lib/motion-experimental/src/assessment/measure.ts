/**
 * Weekly assessment engine: per-trial starting angle, peak angle and active range from counted reps, per-side summaries,
 * and their confidence and uncertainty. Describes; never corrects; no clinical threshold. Not clinically validated: the
 * uncertainty band uses the engine's SIMULATED error envelope until a goniometer study exists.
 */
import type { RepRecord } from "../tracker.ts";
import type { EpisodeLink, MovementEpisode } from "../measurement/episodes.ts";
import { reliabilityOf, type MeasurementReliability } from "../reliability.ts";
import type { Side } from "../landmarks.ts";
import type { Calibration } from "./calibration.ts";

/** Peak error of the engine on 2,160 synthetic sequences (30 Dec 2026): SIMULATED, not a clinical accuracy. */
export const SIMULATED_ENVELOPE = { medianDeg: 1.7, p95Deg: 7.5, tier: "SIMULATED" as const, source: "run-synthetic --filter experimental-refined, 30 Dec 2026" };

/**
 * Sprint 3 Day 3, S3-5 (bench/results/2026-12-31-sprint3-day3/view-sweep.md): body turn (absolute degrees from facing
 * the camera) in which the exercise's peak error stays within 2 deg of its intended view and at least 90 % of reps are
 * found, at low, waist and high camera heights. SIMULATED (orthographic synthetic skeleton, existing noise models).
 * Exercises not listed have no measured limit and are unchanged.
 */
export const VIEW_LIMITS: Record<string, { minTurn: number; maxTurn: number; tier: "SIMULATED"; source: string }> = {
  squat: { minTurn: 0, maxTurn: 45, tier: "SIMULATED", source: "view-sweep 31 Dec 2026, seeds 501-520" },
  "shoulder-abduction": { minTurn: 0, maxTurn: 30, tier: "SIMULATED", source: "view-sweep 31 Dec 2026, seeds 501-520" },
  marching: { minTurn: 0, maxTurn: 45, tier: "SIMULATED", source: "view-sweep 31 Dec 2026, seeds 501-520" },
};

/** Reason the session's body turn is outside the exercise's measured view limit, or null (inside, unknown turn, or no limit). */
export function viewLimitReason(exerciseId: string, turnDeg: number | null): string | null {
  const lim = VIEW_LIMITS[exerciseId];
  if (!lim || turnDeg === null || !Number.isFinite(turnDeg)) return null;
  const a = Math.abs(turnDeg);
  return a < lim.minTurn || a > lim.maxTurn ? `body turn ${Math.round(a)} deg is outside this exercise's measured view limit (${lim.minTurn}-${lim.maxTurn} deg, ${lim.tier})` : null;
}

export interface Trial {
  side: Side | null;
  startMs: number;
  /** Starting value: the rep's own resting value, else the calibration start for that side; null if neither exists. */
  start: number | null;
  startSource: "rep-rest" | "calibration" | "episode-rest" | null;
  peak: number;
  /** |peak - start|, null without a start. */
  activeRange: number | null;
  turnAtPeak: number | null;
  confidence: "ok" | "low";
  /** Whether the rep reached the exercise's target. Partial reps are measured too: a limited range is what a baseline records. */
  reachedTarget: boolean;
  /** Where the trial came from (Sprint 3 Day 2). Absent on trials from counted reps (unchanged Sprint 2 shape). */
  source?: "episode";
  /** For episode trials: the counting records that overlap it in time (counted, partial, unconfirmed, small), or none. */
  links?: EpisodeLink[];
}

/** Episodes that could not be measured, by reason (Sprint 3 Day 2): reported, never turned into trials. */
export type NotMeasurableCounts = Partial<Record<NonNullable<MovementEpisode["reason"]>, number>>;

/**
 * Sprint 3 Day 2 (criteria bench/results/2026-12-31-sprint3-day2/CRITERIA.md): trials from movement episodes, so a
 * movement too small to count still gives the assessment a measurement. Every measured episode becomes a trial,
 * counted or not; `reachedTarget` is the episode's counting-target fact, nothing more. Episodes that are not measurable
 * give no trial; their reasons are returned for the report. Separate from `trialsFrom`, which is unchanged.
 */
export function trialsFromEpisodes(episodes: readonly MovementEpisode[]): { trials: Trial[]; notMeasurable: NotMeasurableCounts } {
  const trials: Trial[] = [];
  const notMeasurable: NotMeasurableCounts = {};
  for (const e of episodes) {
    if (e.status !== "measured" || e.startValue === null || e.peakValue === null || e.activeRange === null) {
      const k = e.reason ?? "too-short";
      notMeasurable[k] = (notMeasurable[k] ?? 0) + 1;
      continue;
    }
    trials.push({
      side: e.side, startMs: e.startMs, start: e.startValue, startSource: "episode-rest", peak: e.peakValue,
      activeRange: e.activeRange, turnAtPeak: null, confidence: "ok", reachedTarget: e.reachedCountingTarget === true,
      source: "episode", links: [...e.links],
    });
  }
  return { trials, notMeasurable };
}

export interface Stat { median: number; sd: number; min: number; max: number; n: number }

export interface SideSummary {
  side: Side | null;
  trials: number;
  start: Stat | null;
  peak: Stat;
  activeRange: Stat | null;
  /** Half-width of the measurement uncertainty band for the active range, metric units. */
  uncertainty: number;
  uncertaintySource: "within-session-spread" | "simulated-envelope" | "spread-only (no envelope for this unit)";
  reliability: MeasurementReliability;
  usable: boolean;
  reasons: string[];
  clinicallyValidated: false;
}

const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2; };
export function stat(xs: number[]): Stat | null {
  if (!xs.length) return null;
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  const sd = xs.length > 1 ? Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / (xs.length - 1)) : 0;
  return { median: median(xs), sd, min: Math.min(...xs), max: Math.max(...xs), n: xs.length };
}

export function trialsFrom(reps: readonly RepRecord[], calibration?: Calibration | null): Trial[] {
  return reps.map((r) => {
    const rest = r.analysis?.rom.rest ?? null;
    const cal = calibration?.accepted ? calibration.sides.find((s) => s.side === r.side || s.side === null)?.start ?? null : null;
    const start = rest ?? cal;
    return {
      side: r.side, startMs: r.startMs, start, startSource: rest !== null ? "rep-rest" : cal !== null ? "calibration" : null,
      peak: r.peak, activeRange: start === null ? null : Math.abs(r.peak - start),
      turnAtPeak: r.observations?.turnAtPeak ?? null, confidence: r.analysis?.confidence.level ?? "ok", reachedTarget: r.full,
    };
  });
}

export function summarise(exerciseId: string, unit: string, trials: readonly Trial[], calibration?: Calibration | null): SideSummary[] {
  const sides = [...new Set(trials.map((t) => t.side))];
  return sides.map((side) => {
    const ts = trials.filter((t) => t.side === side);
    const ranges = ts.map((t) => t.activeRange).filter((x): x is number => x !== null);
    const starts = ts.map((t) => t.start).filter((x): x is number => x !== null);
    const turns = ts.map((t) => t.turnAtPeak).filter((x): x is number => x !== null);
    const reliability = reliabilityOf(exerciseId, turns.length ? median(turns) : calibration?.turnDeg ?? null);
    const rs = stat(ranges);
    const spread = rs?.sd ?? 0;
    const envelope = unit === "deg" ? SIMULATED_ENVELOPE.p95Deg : null;
    const uncertainty = envelope === null ? spread : Math.max(spread, envelope);
    const reasons: string[] = [];
    if (!reliability.supported) reasons.push(reliability.reason ?? "view does not support this measurement");
    const outside = viewLimitReason(exerciseId, turns.length ? median(turns) : calibration?.turnDeg ?? null);
    if (outside) reasons.push(outside);
    if (!ranges.length) reasons.push("no starting value: active range not measured");
    if (ts.filter((t) => t.confidence === "low").length * 2 > ts.length) reasons.push("most trials low confidence");
    if (calibration && !calibration.accepted) reasons.push("calibration not accepted");
    return {
      side, trials: ts.length, start: stat(starts), peak: stat(ts.map((t) => t.peak))!, activeRange: rs, uncertainty,
      uncertaintySource: envelope === null ? "spread-only (no envelope for this unit)" : spread > envelope ? "within-session-spread" : "simulated-envelope",
      reliability, usable: reasons.length === 0, reasons, clinicallyValidated: false,
    };
  });
}
