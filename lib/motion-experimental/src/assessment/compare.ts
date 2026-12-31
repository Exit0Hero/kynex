/**
 * Weekly assessment engine: each weekly record against the original baseline, per side. Reports the change and whether
 * it is beyond the combined measurement uncertainty. No clinical threshold, no "better/worse" wording, no advice: the
 * physiotherapist interprets.
 */
import type { AssessmentRecord } from "./record.ts";
import type { SideSummary } from "./measure.ts";
import type { Side } from "../landmarks.ts";

export type ChangeVerdict = "beyond-uncertainty" | "within-uncertainty" | "not-comparable";

export interface SideChange {
  side: Side | null;
  verdict: ChangeVerdict;
  reasons: string[];
  /** Weekly minus baseline (medians), metric units; null when not measured. */
  delta: { start: number | null; peak: number | null; activeRange: number | null };
  /** Combined half-width (root sum of squares of both records' uncertainty). */
  uncertainty: number | null;
}

export interface LeftRight { difference: number; uncertainty: number; beyondUncertainty: boolean }

export interface Comparison {
  exerciseId: string;
  baselineHash: string;
  weeklyHash: string;
  week: number;
  sides: SideChange[];
  /** Left minus right active range, in each record (unilateral and alternating exercises). */
  leftRight: { baseline: LeftRight | null; weekly: LeftRight | null };
  clinicallyValidated: false;
}

function leftRight(sums: readonly SideSummary[]): LeftRight | null {
  const l = sums.find((s) => s.side === "left"), r = sums.find((s) => s.side === "right");
  if (!l?.activeRange || !r?.activeRange || !l.usable || !r.usable) return null;
  const u = Math.hypot(l.uncertainty, r.uncertainty), d = l.activeRange.median - r.activeRange.median;
  return { difference: d, uncertainty: u, beyondUncertainty: Math.abs(d) > u };
}

export function compareToBaseline(baseline: AssessmentRecord, weekly: AssessmentRecord): Comparison {
  const global: string[] = [];
  if (baseline.kind !== "baseline") global.push("the first record is not a baseline");
  if (baseline.exerciseId !== weekly.exerciseId) global.push("different exercises");
  if (baseline.protocolHash !== weekly.protocolHash) global.push("different assessment protocol");
  if (!baseline.calibration.accepted) global.push("baseline calibration not accepted");
  if (!weekly.calibration.accepted) global.push("weekly calibration not accepted");
  if (baseline.calibration.view !== weekly.calibration.view) global.push(`different view (${baseline.calibration.view ?? "unknown"} vs ${weekly.calibration.view ?? "unknown"})`);
  const sides = [...new Set([...baseline.summaries, ...weekly.summaries].map((s) => s.side))];
  const out: SideChange[] = sides.map((side) => {
    const b = baseline.summaries.find((s) => s.side === side), w = weekly.summaries.find((s) => s.side === side);
    const reasons = [...global];
    if (!b || !w) reasons.push("side missing in one record");
    if (b && !b.usable) reasons.push(`baseline not usable: ${b.reasons.join("; ")}`);
    if (w && !w.usable) reasons.push(`weekly not usable: ${w.reasons.join("; ")}`);
    const dm = (f: (s: SideSummary) => number | undefined) => (b && w && f(b) !== undefined && f(w) !== undefined ? f(w)! - f(b)! : null);
    const delta = { start: dm((s) => s.start?.median), peak: dm((s) => s.peak.median), activeRange: dm((s) => s.activeRange?.median) };
    if (delta.activeRange === null) reasons.push("active range not measured in both records");
    const uncertainty = b && w ? Math.hypot(b.uncertainty, w.uncertainty) : null;
    const verdict: ChangeVerdict = reasons.length || uncertainty === null || delta.activeRange === null ? "not-comparable" : Math.abs(delta.activeRange) > uncertainty ? "beyond-uncertainty" : "within-uncertainty";
    return { side, verdict, reasons, delta, uncertainty };
  });
  return { exerciseId: weekly.exerciseId, baselineHash: baseline.hash, weeklyHash: weekly.hash, week: weekly.week, sides: out, leftRight: { baseline: leftRight(baseline.summaries), weekly: leftRight(weekly.summaries) }, clinicallyValidated: false };
}

/**
 * Sprint 3 Day 5 (criteria bench/results/2026-12-31-sprint3-day5/CRITERIA.md, S3-8): smallest change in a side's
 * active-range median the camera can tell apart from its own measurement noise (MDC95 = 1.96 x sqrt 2 x SEM), from
 * synthetic test-retest pairs (development seeds 201-220 vs 301-320, all disturbance sets, full and limited people,
 * reliable episodes only). SIMULATED: measurement noise only, not a person's day-to-day variation; not clinically
 * validated. Exercises not listed get "insufficient confidence".
 */
export const MDC95: Record<string, { deg: number; tier: "SIMULATED"; clinicallyValidated: false; source: string }> = {
  // bench/results/2026-12-31-sprint3-day5/repeatability-dev.md. The arm raise and marching values are inflated by the
  // still-limb false episodes of S3-2b (recorded failure): a 10-15 deg false movement on the resting side pulls a side's
  // median down when few movements are clearly seen. Not tuned; recorded as measured.
  squat: { deg: 4.5, tier: "SIMULATED", clinicallyValidated: false, source: "Day 5 dev pairs 201-220 vs 301-320" },
  "shoulder-abduction": { deg: 23.0, tier: "SIMULATED", clinicallyValidated: false, source: "Day 5 dev pairs 201-220 vs 301-320" },
  marching: { deg: 17.5, tier: "SIMULATED", clinicallyValidated: false, source: "Day 5 dev pairs 201-220 vs 301-320" },
};

export type WeeklyVerdict = "improvement" | "stable" | "possible plateau" | "possible deterioration" | "insufficient confidence";

export interface SideVerdict {
  side: Side | null;
  verdict: WeeklyVerdict;
  /** Always "engineering estimate": never a clinical finding. */
  label: "engineering estimate";
  tier: "SIMULATED";
  clinicallyValidated: false;
  mdc95: number | null;
  baseline: number | null;
  latest: number | null;
  /** Latest minus baseline (active-range medians), metric units. */
  change: number | null;
  week: number;
  reason: string;
}

/** A side's active-range median, used only when the summary is usable with at least 3 trials. */
function sideValue(r: AssessmentRecord, side: Side | null): number | null {
  const s = r.summaries.find((x) => x.side === side);
  return s && s.usable && s.trials >= 3 && s.activeRange ? s.activeRange.median : null;
}

/**
 * Weekly verdict per side, from the baseline and the weekly records in order (rules 1-5 of the Day 5 criteria, in that
 * order). Inputs are measurement records only: sessions done or missed (adherence) are not an input by design.
 */
export function weeklyVerdicts(baseline: AssessmentRecord, weeks: readonly AssessmentRecord[]): SideVerdict[] {
  const latest = weeks.at(-1);
  if (!latest) return [];
  const mdc = MDC95[baseline.exerciseId]?.deg ?? null;
  const cmp = compareToBaseline(baseline, latest);
  const sides = [...new Set([...baseline.summaries, ...latest.summaries].map((s) => s.side))];
  return sides.map((side): SideVerdict => {
    const b = sideValue(baseline, side), l = sideValue(latest, side);
    const base = { side, label: "engineering estimate" as const, tier: "SIMULATED" as const, clinicallyValidated: false as const, mdc95: mdc, baseline: b, latest: l, change: b !== null && l !== null ? l - b : null, week: latest.week };
    const notComparable = (cmp.sides.find((x) => x.side === side)?.reasons ?? []).filter((r) => !/not usable|not measured|side missing/.test(r));
    // Rule 1.
    if (mdc === null) return { ...base, verdict: "insufficient confidence", reason: "no measured minimum detectable change for this exercise" };
    if (b === null) return { ...base, verdict: "insufficient confidence", reason: "baseline has fewer than 3 clearly measured movements on this side" };
    if (l === null) return { ...base, verdict: "insufficient confidence", reason: "this week has fewer than 3 clearly measured movements on this side" };
    if (notComparable.length) return { ...base, verdict: "insufficient confidence", reason: `not comparable with the baseline: ${notComparable.join("; ")}` };
    const d = l - b;
    // Rule 2.
    if (-d > mdc) return { ...base, verdict: "possible deterioration", reason: `range ${(-d).toFixed(1)} less than the baseline, more than the ${mdc} smallest detectable change` };
    // Rule 3.
    const vals = weeks.map((w) => sideValue(w, side));
    const twoBefore = weeks.length >= 3 ? vals[weeks.length - 3] ?? null : null;
    if (d > mdc && !(twoBefore !== null && Math.abs(l - twoBefore) <= mdc))
      return { ...base, verdict: "improvement", reason: `range ${d.toFixed(1)} more than the baseline, more than the ${mdc} smallest detectable change` };
    // Rule 4.
    const usable = vals.filter((v): v is number => v !== null);
    const lastThree = usable.slice(-3);
    const earlierAbove = vals.slice(0, -1).some((v) => v !== null && v - b > mdc);
    if (weeks.length >= 3 && earlierAbove && lastThree.length === 3 && Math.max(...lastThree) - Math.min(...lastThree) <= mdc)
      return { ...base, verdict: "possible plateau", reason: `the last three weeks are within the ${mdc} smallest detectable change of each other, after an earlier change from the baseline` };
    // Rule 5.
    return { ...base, verdict: "stable", reason: `change ${d.toFixed(1)} is within the ${mdc} smallest detectable change` };
  });
}
