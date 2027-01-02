// Shared by the tracker and the measurement files; on its own so that they do not load each other in a circle.
/** Half-width of the local quadratic fit used by rep peak refinement: at least this, and at least 2.5 frame intervals. */
export const REFINE_HALF_WIDTH_MS = 100;

/**
 * Local quadratic (Savitzky-Golay-like) smoothing for unevenly timed samples: each value is replaced by the constant term
 * of a least-squares quadratic fitted to the samples within +-halfWidth ms. Zero phase; preserves peaks far better than a
 * causal low-pass. Falls back to a linear fit, then the mean, when a window has too few samples.
 */
export function localQuadratic(s: readonly { t: number; v: number }[], halfWidth: number): number[] {
  return s.map((c) => {
    const w = s.filter((x) => Math.abs(x.t - c.t) <= halfWidth);
    const n = w.length;
    if (n < 3) return w.reduce((a, x) => a + x.v, 0) / n;
    // Normal equations in u = (t - tc) / halfWidth.
    let s0 = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0, y0 = 0, y1 = 0, y2 = 0;
    for (const x of w) {
      const u = (x.t - c.t) / halfWidth;
      const u2 = u * u;
      s0 += 1; s1 += u; s2 += u2; s3 += u2 * u; s4 += u2 * u2;
      y0 += x.v; y1 += x.v * u; y2 += x.v * u2;
    }
    const det3 = (a: number[]) => a[0]! * (a[4]! * a[8]! - a[5]! * a[7]!) - a[1]! * (a[3]! * a[8]! - a[5]! * a[6]!) + a[2]! * (a[3]! * a[7]! - a[4]! * a[6]!);
    const D = det3([s0, s1, s2, s1, s2, s3, s2, s3, s4]);
    if (n >= 5 && Math.abs(D) > 1e-9) return det3([y0, s1, s2, y1, s2, s3, y2, s3, s4]) / D;
    const d2 = s0 * s2 - s1 * s1;
    if (Math.abs(d2) > 1e-9) return (y0 * s2 - s1 * y1) / d2;
    return y0 / s0;
  });
}
