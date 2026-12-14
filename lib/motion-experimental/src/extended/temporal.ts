/**
 * Phase 6 (P6.12): timestamp-aware temporal analytics for a proxy series. Raw and filtered results are always
 * reported side by side; nothing is clamped. Unavailable samples stay gaps (never interpolated across more than
 * maxGapMs).
 *  - raw rate: finite difference between consecutive available samples
 *  - spikes: Hampel filter (median +- k * 1.4826 * MAD over a time window) flags single-frame jumps (jitter)
 *  - filtered rate: local linear regression slope over a time window on the spike-free samples (handles uneven dt)
 *  - each raw peak is classified: "spike" (involves a flagged sample), "short-interval" (dt < half the median dt,
 *    i.e. a timestamp artefact can inflate it), or "sustained" (consistent over neighbouring samples: a candidate
 *    genuine fast movement)
 */
export interface Sample { t: number; v: number | null }
export interface RateOptions { maxGapMs?: number; windowMs?: number; hampelWindowMs?: number; hampelK?: number }
export interface RateResult {
  n: number; medianDtMs: number | null;
  rawRates: { t: number; rate: number; dt: number }[];
  filteredRates: { t: number; rate: number }[];
  spikes: number[];
  rawPeak: { rate: number; t: number; cause: "spike" | "short-interval" | "sustained" } | null;
  filteredPeak: { rate: number; t: number } | null;
  /** Regression window actually used (ms). */
  windowMs: number;
  /** Spike-free values (null where a spike was removed or no sample). */
  cleaned: Sample[];
}
const median = (a: number[]) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2; };

export function rates(series: readonly Sample[], opts: RateOptions = {}): RateResult {
  const { maxGapMs = 150, windowMs = 120, hampelWindowMs = 200, hampelK = 3 } = opts;
  const av = series.map((s, i) => ({ ...s, i })).filter((s): s is { t: number; v: number; i: number } => s.v !== null && Number.isFinite(s.v));
  const dts = av.slice(1).map((s, k) => s.t - av[k]!.t).filter((d) => d > 0 && d <= maxGapMs);
  const medDt = dts.length ? median(dts) : null;
  // Hampel spike flags.
  const spikes: number[] = [];
  av.forEach((s, k) => {
    const win = av.filter((q) => Math.abs(q.t - s.t) <= hampelWindowMs / 2 && q !== s).map((q) => q.v);
    if (win.length < 3) return;
    const m = median(win), mad = 1.4826 * median(win.map((x) => Math.abs(x - m)));
    if (Math.abs(s.v - m) > hampelK * Math.max(mad, 1e-6) && Math.abs(s.v - m) > 1e-9) spikes.push(av[k]!.i);
  });
  const spikeSet = new Set(spikes);
  const rawRates: RateResult["rawRates"] = [];
  let rawPeak: RateResult["rawPeak"] = null;
  for (let k = 1; k < av.length; k++) {
    const a = av[k - 1]!, b = av[k]!, dt = b.t - a.t;
    if (!(dt > 0) || dt > maxGapMs) continue;
    const rate = ((b.v - a.v) / dt) * 1000;
    rawRates.push({ t: b.t, rate, dt });
    if (!rawPeak || Math.abs(rate) > Math.abs(rawPeak.rate)) {
      const cause = spikeSet.has(a.i) || spikeSet.has(b.i) ? "spike" : medDt && dt < medDt / 2 ? "short-interval" : "sustained";
      rawPeak = { rate, t: b.t, cause };
    }
  }
  const clean = av.filter((s) => !spikeSet.has(s.i));
  // The regression window must hold >= 3 samples: widen it to 2.5 sampling intervals at low frame rates (reported).
  const win = Math.max(windowMs, medDt ? 2.5 * medDt : windowMs);
  const filteredRates: RateResult["filteredRates"] = [];
  let filteredPeak: RateResult["filteredPeak"] = null;
  for (const s of clean) {
    const w = clean.filter((q) => Math.abs(q.t - s.t) <= win / 2);
    // Require samples on both sides and no gap inside the window.
    if (w.length < 3 || w[0]!.t >= s.t || w.at(-1)!.t <= s.t || w.slice(1).some((q, k) => q.t - w[k]!.t > maxGapMs)) continue;
    const mt = w.reduce((a, q) => a + q.t, 0) / w.length, mv = w.reduce((a, q) => a + q.v, 0) / w.length;
    const sxx = w.reduce((a, q) => a + (q.t - mt) ** 2, 0);
    if (!(sxx > 0)) continue;
    const rate = (w.reduce((a, q) => a + (q.t - mt) * (q.v - mv), 0) / sxx) * 1000;
    filteredRates.push({ t: s.t, rate });
    if (!filteredPeak || Math.abs(rate) > Math.abs(filteredPeak.rate)) filteredPeak = { rate, t: s.t };
  }
  const cleaned = series.map((s, i) => ({ t: s.t, v: s.v !== null && !spikeSet.has(i) ? s.v : null }));
  return { n: av.length, medianDtMs: medDt, rawRates, filteredRates, spikes, rawPeak, filteredPeak, cleaned, windowMs: win };
}

/** Acceleration proxy (units per s^2) from the filtered rates; reported as the peak magnitude. */
export function peakAcceleration(r: RateResult, maxGapMs = 150): number | null {
  let peak: number | null = null;
  const f = r.filteredRates;
  for (let k = 1; k < f.length; k++) {
    const dt = f[k]!.t - f[k - 1]!.t;
    if (!(dt > 0) || dt > maxGapMs) continue;
    const a = ((f[k]!.rate - f[k - 1]!.rate) / dt) * 1000;
    if (peak === null || Math.abs(a) > Math.abs(peak)) peak = a;
  }
  return peak;
}

export interface Cycle { start: number; peakT: number; end: number; peak: number; trough: number; durationMs: number; peakRate: number | null }
/**
 * Movement phases: cycles away from and back to the series' lower level, using hysteresis at 35% / 65% of the
 * session range (needs range >= minRange). Peak values are taken from the raw spike-free samples, so filtering does not
 * shave peak depth.
 */
export function cyclesOf(series: readonly Sample[], minRange: number, opts: RateOptions = {}): { cycles: Cycle[]; consistency: { peakCv: number | null; durationCv: number | null } } {
  const r = rates(series, opts);
  const vals = r.cleaned.filter((s): s is { t: number; v: number } => s.v !== null);
  if (vals.length < 3) return { cycles: [], consistency: { peakCv: null, durationCv: null } };
  const lo = Math.min(...vals.map((s) => s.v)), hi = Math.max(...vals.map((s) => s.v));
  if (hi - lo < minRange) return { cycles: [], consistency: { peakCv: null, durationCv: null } };
  const up = lo + 0.65 * (hi - lo), down = lo + 0.35 * (hi - lo);
  const cycles: Cycle[] = [];
  let state: "low" | "high" = vals[0]!.v >= up ? "high" : "low", start = vals[0]!.t, best = vals[0]!, trough = vals[0]!.v;
  for (const s of vals) {
    if (state === "low") { trough = Math.min(trough, s.v); if (s.v >= up) { state = "high"; best = s; } else if (s.v <= down) start = s.t; }
    else {
      if (s.v > best.v) best = s;
      if (s.v <= down) {
        const peakRate = r.filteredRates.filter((q) => q.t >= start && q.t <= s.t).reduce<number | null>((a, q) => (a === null || Math.abs(q.rate) > Math.abs(a) ? q.rate : a), null);
        cycles.push({ start, peakT: best.t, end: s.t, peak: best.v, trough, durationMs: s.t - start, peakRate });
        state = "low"; start = s.t; trough = s.v;
      }
    }
  }
  const cv = (a: number[]) => { if (a.length < 2) return null; const m = a.reduce((x, y) => x + y, 0) / a.length; const sd = Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1)); return m !== 0 ? sd / Math.abs(m) : null; };
  return { cycles, consistency: { peakCv: cv(cycles.map((c) => c.peak - c.trough)), durationCv: cv(cycles.map((c) => c.durationMs)) } };
}

/**
 * Timing between two series (bilateral timing, segment coordination): the lag (ms) in [-maxLagMs, maxLagMs] that
 * maximises the correlation of B shifted against A, on a common grid; + = B lags A.
 */
export function lagOf(a: readonly Sample[], b: readonly Sample[], opts: { stepMs?: number; maxLagMs?: number; maxGapMs?: number } = {}): { lagMs: number; correlation: number; n: number } | null {
  const { stepMs = 33, maxLagMs = 500, maxGapMs = 150 } = opts;
  const valueAt = (s: readonly Sample[], t: number): number | null => {
    let lo = 0, hi = s.length - 1;
    if (hi < 0 || t < s[0]!.t || t > s[hi]!.t) return null;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (s[m]!.t <= t) lo = m; else hi = m; }
    const p = s[lo]!, q = s[hi]!;
    if (p.v === null || q.v === null || q.t - p.t > maxGapMs) return null;
    return q.t === p.t ? p.v : p.v + ((q.v - p.v) * (t - p.t)) / (q.t - p.t);
  };
  if (!a.length || !b.length) return null;
  const t0 = Math.max(a[0]!.t, b[0]!.t), t1 = Math.min(a.at(-1)!.t, b.at(-1)!.t);
  let best: { lagMs: number; correlation: number; n: number } | null = null;
  for (let lag = -maxLagMs; lag <= maxLagMs; lag += stepMs) {
    const xs: number[] = [], ys: number[] = [];
    for (let t = t0; t <= t1; t += stepMs) { const x = valueAt(a, t), y = valueAt(b, t + lag); if (x !== null && y !== null) { xs.push(x); ys.push(y); } }
    if (xs.length < 10) continue;
    const mx = xs.reduce((p, q) => p + q, 0) / xs.length, my = ys.reduce((p, q) => p + q, 0) / ys.length;
    const sxy = xs.reduce((p, x, i) => p + (x - mx) * (ys[i]! - my), 0), sxx = xs.reduce((p, x) => p + (x - mx) ** 2, 0), syy = ys.reduce((p, y) => p + (y - my) ** 2, 0);
    if (!(sxx > 0 && syy > 0)) continue;
    const c = sxy / Math.sqrt(sxx * syy);
    if (!best || c > best.correlation) best = { lagMs: lag, correlation: c, n: xs.length };
  }
  return best;
}
