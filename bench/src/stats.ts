/** Small, dependency-free statistics for benchmark reports. Deterministic (seeded) where randomness is used. */

export function rng(seed: number): () => number {
  // mulberry32
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function gauss(r: () => number): number {
  const u = Math.max(r(), 1e-12), v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

const finite = (xs: number[]) => xs.filter((x) => Number.isFinite(x));

export function mean(xs: number[]): number {
  const v = finite(xs);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN;
}

/** Linear-interpolated quantile, q in [0, 1]. */
export function quantile(xs: number[], q: number): number {
  const v = finite(xs).sort((a, b) => a - b);
  if (!v.length) return NaN;
  const pos = (v.length - 1) * q;
  const lo = Math.floor(pos), hi = Math.ceil(pos);
  return v[lo]! + (v[hi]! - v[lo]!) * (pos - lo);
}
export const median = (xs: number[]) => quantile(xs, 0.5);
export const p95 = (xs: number[]) => quantile(xs, 0.95);

export function sd(xs: number[]): number {
  const v = finite(xs);
  if (v.length < 2) return NaN;
  const m = mean(v);
  return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1));
}

/** Percentile bootstrap 95% CI of a statistic over independent units (e.g. one value per recording). */
export function bootstrapCI(xs: number[], stat: (s: number[]) => number = mean, n = 2000, seed = 7): [number, number] {
  const v = finite(xs);
  if (v.length < 2) return [NaN, NaN];
  const r = rng(seed);
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const s: number[] = [];
    for (let j = 0; j < v.length; j++) s.push(v[Math.floor(r() * v.length)]!);
    out.push(stat(s));
  }
  return [quantile(out, 0.025), quantile(out, 0.975)];
}

/** Wilson score 95% interval for a proportion k/n. */
export function wilson(k: number, n: number): [number, number] {
  if (n <= 0) return [NaN, NaN];
  const z = 1.959964, p = k / n, d = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / d;
  const h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [Math.max(0, c - h), Math.min(1, c + h)];
}
