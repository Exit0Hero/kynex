/**
 * Reference labels for one sequence. For synthetic sequences they come from the generator (exact). For recordings they
 * must be made by a person blind to engine output; metrics are then REFERENCE-RELATIVE (agreement with that person),
 * never clinical accuracy.
 */
export type RepKind = "full" | "partial" | "none";

export interface RepLabel {
  /** "none" = a movement that must NOT be counted (e.g. a sub-threshold bend, a step). */
  kind: RepKind;
  startMs: number;
  peakMs: number;
  endMs: number;
  /** Person's own side for one-sided reps; null for both-sided movements. */
  side: "left" | "right" | null;
  /** Reference value of the exercise metric at the peak (metric units), when known. */
  peakValue?: number | null;
}

export interface SequenceLabels {
  exercise: string;
  reps: RepLabel[];
  /** Intervals where the person is still (for stationary jitter). */
  stationary: { startMs: number; endMs: number }[];
  /** Exact metric over time (synthetic only), for lag and error traces. */
  truth?: { t: number; v: number }[];
  /** Who or what made the labels. */
  source: "synthetic-generator" | "human-annotator" | "owner-count";
}
