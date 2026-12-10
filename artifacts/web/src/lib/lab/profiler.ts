/**
 * Phase 7 (P7.1): a small always-available profiler for the Movement Lab. Named stages keep their most recent samples
 * in fixed-size ring buffers (no growth during long sessions); snapshot() reports n, median, p90, p95, p99 and max.
 * Counters record events (stale results, worker failures, configuration changes). Heap and long-task sampling use only
 * what the browser exposes (performance.memory is Chrome-only; long tasks include GC pauses and are the closest
 * available GC signal). No personal data or device identifiers are collected.
 */
export interface StageStats { n: number; med: number; p90: number; p95: number; p99: number; max: number; mean: number }
export interface ProfileSnapshot { durationMs: number; stages: Record<string, StageStats>; counters: Record<string, number>; heap: { t: number; mb: number }[]; longTasks: { n: number; totalMs: number; maxMs: number } }

export class Ring {
  private readonly buf: Float64Array;
  private i = 0;
  private filled = 0;
  constructor(size: number) { this.buf = new Float64Array(size); }
  push(v: number) { if (!Number.isFinite(v)) return; this.buf[this.i] = v; this.i = (this.i + 1) % this.buf.length; if (this.filled < this.buf.length) this.filled++; }
  /** Samples oldest-first. */
  values(): number[] { if (this.filled < this.buf.length) return Array.from(this.buf.subarray(0, this.filled)); return [...Array.from(this.buf.subarray(this.i)), ...Array.from(this.buf.subarray(0, this.i))]; }
  get size() { return this.filled; }
  clear() { this.i = 0; this.filled = 0; }
}

export function stats(values: readonly number[]): StageStats | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const q = (p: number) => s[Math.min(s.length - 1, Math.max(0, Math.ceil(p * s.length) - 1))]!;
  return { n: s.length, med: q(0.5), p90: q(0.9), p95: q(0.95), p99: q(0.99), max: s[s.length - 1]!, mean: s.reduce((a, b) => a + b, 0) / s.length };
}

export class Profiler {
  private readonly rings = new Map<string, Ring>();
  readonly counters: Record<string, number> = {};
  private readonly heap: { t: number; mb: number }[] = [];
  private long = { n: 0, totalMs: 0, maxMs: 0 };
  private obs: PerformanceObserver | null = null;
  private heapTimer: ReturnType<typeof setInterval> | null = null;
  private started = 0;
  private readonly size: number;
  constructor(size = 900) { this.size = size; }
  start(now = performance.now()) {
    this.stop(); // one observer and one heap timer at most (a camera restart used to add a second observer)
    this.started = now;
    try {
      if (typeof PerformanceObserver !== "undefined" && PerformanceObserver.supportedEntryTypes?.includes("longtask")) {
        this.obs = new PerformanceObserver((l) => { for (const e of l.getEntries()) { this.long.n++; this.long.totalMs += e.duration; this.long.maxMs = Math.max(this.long.maxMs, e.duration); } });
        this.obs.observe({ type: "longtask", buffered: false });
      }
    } catch { this.obs = null; }
    const mem = () => (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
    if (mem() && !this.heapTimer) this.heapTimer = setInterval(() => { const m = mem(); if (m) { this.heap.push({ t: Math.round(performance.now() - this.started), mb: Math.round((m.usedJSHeapSize / 1048576) * 10) / 10 }); if (this.heap.length > 3600) this.heap.splice(0, this.heap.length - 3600); } }, 1000);
  }
  stop() { this.obs?.disconnect(); this.obs = null; if (this.heapTimer) clearInterval(this.heapTimer); this.heapTimer = null; }
  reset(now = performance.now()) { for (const r of this.rings.values()) r.clear(); for (const k of Object.keys(this.counters)) delete this.counters[k]; this.heap.length = 0; this.long = { n: 0, totalMs: 0, maxMs: 0 }; this.started = now; }
  /** The most recent n samples of a stage (for windowed decisions such as the adaptive tier). */
  recent(stage: string, n: number): number[] { const v = this.rings.get(stage)?.values() ?? []; return v.slice(Math.max(0, v.length - n)); }
  /** Total long-task time so far (ms), for windowed shares. */
  get longTaskMs() { return this.long.totalMs; }
  add(stage: string, ms: number) { let r = this.rings.get(stage); if (!r) { r = new Ring(this.size); this.rings.set(stage, r); } r.push(ms); }
  count(name: string, by = 1) { this.counters[name] = (this.counters[name] ?? 0) + by; }
  /** Time a synchronous block into a stage. */
  time<T>(stage: string, fn: () => T): T { const t = performance.now(); try { return fn(); } finally { this.add(stage, performance.now() - t); } }
  snapshot(now = performance.now()): ProfileSnapshot {
    const stages: Record<string, StageStats> = {};
    for (const [k, r] of this.rings) { const s = stats(r.values()); if (s) stages[k] = s; }
    return { durationMs: now - this.started, stages, counters: { ...this.counters }, heap: [...this.heap], longTasks: { ...this.long } };
  }
}

/** Heap trend (MB per minute) by least squares over the samples after a warm-up; null when too few samples. */
export function heapTrend(heap: readonly { t: number; mb: number }[], warmupMs = 60000): number | null {
  const h = heap.filter((x) => x.t >= warmupMs);
  if (h.length < 30) return null;
  const mt = h.reduce((a, x) => a + x.t, 0) / h.length, mm = h.reduce((a, x) => a + x.mb, 0) / h.length;
  const sxx = h.reduce((a, x) => a + (x.t - mt) ** 2, 0);
  return sxx > 0 ? (h.reduce((a, x) => a + (x.t - mt) * (x.mb - mm), 0) / sxx) * 60000 : null;
}
