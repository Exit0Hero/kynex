import type { LiveState } from "./session-view.ts";

/** Presentation of the existing tracker's relative progress. Never a clinical
 * range-of-motion measurement, treatment recommendation, or rep-count decision. */
export type RangeInput = {
  state: LiveState;
  fresh: boolean;
  measurable: boolean;
  progress: number | null | undefined;
  threshold: number | undefined;
  phase: string | undefined;
  fault: boolean;
  formUnseen: boolean;
  laterality: "bilateral" | "unilateral" | "alternating";
};
export type RangeFeedback = {
  fraction: number;
  target: number;
  phase: "ready" | "out" | "peak" | "return";
  status: "moving" | "target" | "form-review" | "form-unavailable";
};
export function rangeFeedback(i: RangeInput): RangeFeedback | null {
  if (!i.fresh || !i.measurable || (i.state !== "ready" && i.state !== "moving") || i.laterality === "alternating") return null;
  if (typeof i.progress !== "number" || !Number.isFinite(i.progress) || i.progress < 0 || i.progress > 1) return null;
  const target = i.threshold ?? .85;
  if (!Number.isFinite(target) || target <= 0 || target > 1) return null;
  const phase = i.phase === "out" || i.phase === "peak" || i.phase === "return" ? i.phase : "ready";
  // A threshold is not a completed rep; return, hold, duration and fault rules still belong to the tracker.
  return { fraction: i.progress, target, phase, status: i.fault ? "form-review" : i.formUnseen ? "form-unavailable" : i.progress >= target ? "target" : "moving" };
}
