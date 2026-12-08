/** Offline measurement against independent labels. Not a clinical clearance or a runtime decision. */
import type { AnatomicalFrame } from "./anatomy.ts";
import type { LandmarkName } from "./landmarks.ts";

export interface LabelPoint { x: number; y: number }
export interface LabelFrame {
  /** Fixed source-frame ID, assigned before inference. No nearest-frame substitution. */
  id: string;
  aspect: number;
  /** Reference visible body height in source-image height units; supplied by the annotator. */
  bodyHeight: number;
  /** Annotated visible native joints only. Omitted joints are not assessed. */
  points: Partial<Record<LandmarkName, LabelPoint>>;
}
export interface PredictionFrame { id: string; frame: AnatomicalFrame | null }
export interface PointScore {
  eligible: number;
  available: number;
  withinTolerance: number;
  coverage: number | null;
  /** Missing predictions are failures, not excluded from the PCK denominator. */
  pck: number | null;
  medianError: number | null;
  p95Error: number | null;
}
interface Counts { eligible: number; errors: number[]; within: number }
const counts = (): Counts => ({ eligible: 0, errors: [], within: 0 });
function percentile(values: number[], p: number): number | null {
  if (!values.length) return null;
  const xs = [...values].sort((a, b) => a - b);
  const i = (xs.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i);
  return xs[lo]! + (xs[hi]! - xs[lo]!) * (i - lo);
}
const summarize = (c: Counts): PointScore => ({ eligible: c.eligible, available: c.errors.length, withinTolerance: c.within,
  coverage: c.eligible ? c.errors.length / c.eligible : null, pck: c.eligible ? c.within / c.eligible : null,
  medianError: percentile(c.errors, 0.5), p95Error: percentile(c.errors, 0.95) });
function uniqueIds(items: readonly { id: string }[]): void {
  const ids = new Set(items.map(x => x.id));
  if (ids.size !== items.length || ids.has("")) throw new RangeError("Duplicate or empty frame ID");
}

/** Tolerance is a fraction of annotated body height, chosen before evaluation. No score threshold or inferred points. */
export function scoreLabelledPose(labels: readonly LabelFrame[], predictions: readonly PredictionFrame[], tolerance: number) {
  if (!Number.isFinite(tolerance) || tolerance <= 0) throw new RangeError("Invalid frozen tolerance");
  uniqueIds(labels); uniqueIds(predictions);
  const byId = new Map(predictions.map(p => [p.id, p.frame]));
  const total = counts(), joints: Partial<Record<LandmarkName, Counts>> = {};
  for (const label of labels) {
    if (!Number.isFinite(label.aspect) || label.aspect <= 0 || !Number.isFinite(label.bodyHeight) || label.bodyHeight <= 0) throw new RangeError("Invalid reference geometry");
    const predicted = byId.get(label.id);
    if (predicted && (!Number.isFinite(predicted.aspect) || Math.abs(predicted.aspect - label.aspect) > 1e-6)) throw new RangeError("Prediction and reference aspect mismatch");
    for (const name of Object.keys(label.points) as LandmarkName[]) {
      const ref = label.points[name];
      if (!ref || ![ref.x, ref.y].every(v => Number.isFinite(v) && v >= 0 && v <= 1)) throw new RangeError("Invalid labelled point");
      const joint = (joints[name] ??= counts());
      total.eligible++; joint.eligible++;
      const point = predicted?.points[name];
      if (!point || point.provenance !== "model-estimated" || !point.inFrame || !point.image) continue;
      const error = Math.hypot((point.image.x - ref.x) * label.aspect, point.image.y - ref.y) / label.bodyHeight;
      if (!Number.isFinite(error)) continue;
      for (const bucket of [total, joint]) { bucket.errors.push(error); if (error <= tolerance) bucket.within++; }
    }
  }
  return { tolerance, ...summarize(total), byJoint: Object.fromEntries(Object.entries(joints).map(([name, c]) => [name, summarize(c)])), clinicallyValidated: false as const };
}

export interface RepLabel { endMs: number; kind: "full" | "partial"; side: "left" | "right" | "bilateral" }
/** One-to-one matching, sorted earliest feasible event for each side/kind, with a predeclared timing tolerance. */
export function scoreRepEvents(truth: readonly RepLabel[], predicted: readonly RepLabel[], toleranceMs: number) {
  if (!Number.isFinite(toleranceMs) || toleranceMs < 0) throw new RangeError("Invalid frozen tolerance");
  if ([...truth, ...predicted].some(r => !Number.isFinite(r.endMs))) throw new RangeError("Invalid rep time");
  const group = (r: RepLabel) => `${r.side}:${r.kind}`;
  const groups = new Set([...truth, ...predicted].map(group));
  let tp = 0;
  const errors: number[] = [];
  for (const key of groups) {
    const a = truth.filter(r => group(r) === key).map(r => r.endMs).sort((x, y) => x - y);
    const b = predicted.filter(r => group(r) === key).map(r => r.endMs).sort((x, y) => x - y);
    let i = 0, j = 0;
    while (i < a.length && j < b.length) {
      const dt = b[j]! - a[i]!;
      if (dt < -toleranceMs) { j++; continue; }
      if (dt > toleranceMs) { i++; continue; }
      tp++; errors.push(Math.abs(dt)); i++; j++;
    }
  }
  const fp = predicted.length - tp, fn = truth.length - tp;
  return { tp, fp, fn, precision: predicted.length ? tp / predicted.length : null, recall: truth.length ? tp / truth.length : null,
    f1: 2 * tp + fp + fn ? 2 * tp / (2 * tp + fp + fn) : null, medianTimingErrorMs: percentile(errors, 0.5), p95TimingErrorMs: percentile(errors, 0.95), clinicallyValidated: false as const };
}
