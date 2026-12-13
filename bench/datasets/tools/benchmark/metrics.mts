// Benchmark metrics (kynex-obs/1). Pure functions; see metrics.test.mts for known-value checks.
export type V = number[]; // 2 or 3 components
const sub = (a: V, b: V) => a.map((x, i) => x - b[i]!);
const dot = (a: V, b: V) => a.reduce((s, x, i) => s + x * b[i]!, 0);
const norm = (a: V) => Math.sqrt(dot(a, a));
export const dist = (a: V, b: V) => norm(sub(a, b));
const ok = (p: V | null | undefined): p is V => !!p && p.every(Number.isFinite);

/** Normalised 2D error per landmark: |pred - ref| / scale. Missing reference or prediction -> null (excluded). */
export function normError(pred: (V | null)[], ref: (V | null)[], scale: number): (number | null)[] {
  return ref.map((r, i) => (ok(r) && ok(pred[i]) && scale > 0 ? dist(pred[i]!, r) / scale : null));
}
/** PCK: share of VALID landmarks with normalised error below thr (missing annotations excluded, not counted wrong). */
export function pck(errors: (number | null)[], thr: number): { pck: number; n: number } {
  const v = errors.filter((e): e is number => e !== null);
  return { pck: v.length ? v.filter((e) => e < thr).length / v.length : NaN, n: v.length };
}
/** MPJPE over corresponding joints (same units as input). Missing joints excluded. */
export function mpjpe(pred: (V | null)[], ref: (V | null)[]): { mpjpe: number; n: number } {
  const d = ref.flatMap((r, i) => (ok(r) && ok(pred[i]) ? [dist(pred[i]!, r)] : []));
  return { mpjpe: d.length ? d.reduce((a, b) => a + b, 0) / d.length : NaN, n: d.length };
}
/** Root-relative (translation only) MPJPE: both skeletons re-centred on root. Reported separately from absolute. */
export function mpjpeRootAligned(pred: (V | null)[], ref: (V | null)[], root: number) {
  if (!ok(pred[root]) || !ok(ref[root])) return { mpjpe: NaN, n: 0 };
  return mpjpe(pred.map((p) => (ok(p) ? sub(p, pred[root]!) : null)), ref.map((r) => (ok(r) ? sub(r, ref[root]!) : null)));
}
/** Angle ABC in degrees (vertex B), clamped; null if a segment has ~zero length. */
export function angle(a: V, b: V, c: V): number | null {
  const u = sub(a, b), v = sub(c, b), nu = norm(u), nv = norm(v);
  if (!(nu > 1e-9 && nv > 1e-9)) return null;
  return (Math.acos(Math.min(1, Math.max(-1, dot(u, v) / (nu * nv)))) * 180) / Math.PI;
}
export function meanAbsError(pred: (number | null)[], ref: (number | null)[]): { mae: number; n: number } {
  const d = ref.flatMap((r, i) => (r !== null && pred[i] !== null && pred[i] !== undefined ? [Math.abs(pred[i]! - r)] : []));
  return { mae: d.length ? d.reduce((a, b) => a + b, 0) / d.length : NaN, n: d.length };
}
export function cv(xs: number[]): number {
  if (xs.length < 2) return NaN;
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  const sd = Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1));
  return sd / m;
}
/**
 * Stationary mask from the REFERENCE (independent) trajectory: a frame is stationary when every reference joint moved
 * less than `speed` (units/s) over the surrounding window. Never derived from the prediction being judged.
 */
export function stationaryMask(ref: (V | null)[][], t: number[], speed: number, halfWin = 3): boolean[] {
  return t.map((_, i) => {
    const a = Math.max(0, i - halfWin), b = Math.min(t.length - 1, i + halfWin);
    if (b === a || t[b]! - t[a]! <= 0) return false;
    const dt = (t[b]! - t[a]!) / 1000;
    return ref[a]!.every((p, j) => !ok(p) || !ok(ref[b]![j]) || dist(p, ref[b]![j]!) / dt < speed);
  });
}
/** Jitter: RMS frame-to-frame displacement of a landmark, only over consecutive stationary frames. */
export function jitter(track: (V | null)[], mask: boolean[]): { rms: number; n: number } {
  const d: number[] = [];
  for (let i = 1; i < track.length; i++) if (mask[i] && mask[i - 1] && ok(track[i]) && ok(track[i - 1])) d.push(dist(track[i]!, track[i - 1]!));
  return { rms: d.length ? Math.sqrt(d.reduce((a, b) => a + b * b, 0) / d.length) : NaN, n: d.length };
}
/** Availability, gaps (>= gapMs without an observation) and mean recovery time (gap length). */
export function availability(t: number[], observed: boolean[], gapMs: number) {
  const gaps: number[] = []; let last: number | null = null;
  t.forEach((x, i) => { if (!observed[i]) return; if (last !== null && x - last >= gapMs) gaps.push(x - last); last = x; });
  return { share: observed.filter(Boolean).length / Math.max(1, observed.length), gaps: gaps.length, meanGapMs: gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : 0 };
}
/** Repetition events vs independent labels: greedy one-to-one matching of predicted to labelled reps within tolMs. */
export function repAccuracy(pred: { t0: number; t1: number }[], ref: { t0: number; t1: number }[], tolMs: number) {
  const used = new Set<number>(); let tp = 0;
  for (const p of pred) {
    const pc = (p.t0 + p.t1) / 2;
    let best = -1, bd = Infinity;
    ref.forEach((r, j) => { if (used.has(j)) return; const d = Math.abs((r.t0 + r.t1) / 2 - pc); if (d <= tolMs && d < bd) { bd = d; best = j; } });
    if (best >= 0) { used.add(best); tp++; }
  }
  return { tp, fp: pred.length - tp, fn: ref.length - tp, precision: pred.length ? tp / pred.length : NaN, recall: ref.length ? tp / ref.length : NaN };
}
/** Count error when only the labelled count (no boundaries) is independent. */
export const countError = (predicted: number, labelled: number) => ({ error: predicted - labelled, absError: Math.abs(predicted - labelled) });
