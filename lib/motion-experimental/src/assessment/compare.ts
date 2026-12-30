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
