/**
 * Phase 6 (P6.9): exercise-aware regional inference scheduling. Pure logic (no browser APIs) so it is testable with a
 * fake clock; the web app owns the workers and asks decide() before each dispatch.
 *  - Tracking modes choose which regional models are wanted (none run in "core").
 *  - One request in flight per model; a minimum interval between dispatches; a dispatch is skipped when the pose that
 *    positions the crop is older than maxFrameAgeMs (300 ms: the live pipeline's own latency is ~60-150 ms on a slow
 *    CPU, and a 120 ms limit skipped almost every dispatch in the close-up hand demo).
 *  - The primary engine is protected: when its frame gap p95 rises above its own baseline x (1 + slack) the regional
 *    interval doubles (up to 8x) and recovers by halving when the primary is healthy again. Regional work slows
 *    down; the primary never does.
 *  - Models load on demand (warm-up), unload after idleUnloadMs unused or when the memory budget is exceeded, and are
 *    disabled with a reason after maxConsecutiveFailures (safe fallback: core body tracking continues).
 */
import type { ModelId } from "./schema.ts";

export type TrackingMode = "core" | "full" | "upper" | "lower" | "hands" | "feet" | "head" | "extended";
export type RegionalModel = Exclude<ModelId, "mp-pose">;
export const MODE_LABELS: Record<TrackingMode, string> = {
  core: "Core body (33 points)", full: "Full body", upper: "Upper body", lower: "Lower body", hands: "Hands", feet: "Feet", head: "Head and neck", extended: "Extended anatomical view",
};
/** Regional models each mode wants, and the dispatch interval it asks for (ms). Feet come from the pose model. */
export const MODE_PLAN: Record<TrackingMode, Partial<Record<RegionalModel, number>>> = {
  core: {}, full: {}, lower: {}, feet: {},
  // Phase 7: minimum periods between dispatches. Results now trigger the next dispatch (pipelining), so these are
  // caps; the primary-protection back-off multiplies them when the primary model slows down.
  upper: { "mp-hand": 150 },
  hands: { "mp-hand": 66 },
  head: { "mp-face": 100 },
  extended: { "mp-hand": 150, "mp-face": 250 },
};
/**
 * Phase 7 (P7.6): the regional model a mode EXISTS for (the active measurement need). Its back-off is capped at 2x so
 * it keeps at least half its rate under contention; models that only enrich a mode keep full protection (up to 8x).
 */
export const MODE_ESSENTIAL: Partial<Record<TrackingMode, RegionalModel>> = { hands: "mp-hand", head: "mp-face" };
/** Regions shown by default in each mode (the user can toggle any region). */
export const MODE_REGIONS: Record<TrackingMode, string[]> = {
  core: ["body"], full: ["body", "derived", "estimated"], upper: ["body", "hand", "derived"], lower: ["body", "foot", "derived"],
  hands: ["body", "hand"], feet: ["body", "foot", "derived"], head: ["body", "face", "derived"], extended: ["body", "hand", "face", "foot", "derived", "estimated"],
};
/** Exercise body region (exercise definitions) -> suggested tracking mode. */
export function modeForExercise(region: string | undefined): TrackingMode {
  if (!region) return "full";
  if (/neck|cervical/.test(region)) return "head";
  if (/wrist|hand|finger/.test(region)) return "hands";
  if (/shoulder|elbow|upper/.test(region)) return "upper";
  if (/knee|hip|ankle|foot|squat|lower/.test(region)) return "lower";
  return "full";
}

export interface SchedulerOptions { /**
   * Phase 7 attempt 2 for P7.6 (DISABLED by default, 0 = off): max share of one core for non-essential regional models.
   * Live result at 0.25 (bench/results/2026-12-10-mobile): squat hand observation 85% -> 33% while primary p95 still
   * +31%: worse trade-off, kept off with its evidence.
   */ dutyBudget?: number; inferSlack?: number; slack?: number; maxBackoff?: number; maxFrameAgeMs?: number; idleUnloadMs?: number; memoryBudgetMB?: number; maxConsecutiveFailures?: number; timeoutMs?: number }
export type ModelState = "unloaded" | "loading" | "ready" | "failed" | "disabled";
export interface ModelStatus { state: ModelState; inFlight: boolean; lastDispatch: number; lastResult: number; backoff: number; dispatches: number; results: number; failures: number; consecutiveFailures: number; timeouts: number; skippedStale: number; skippedBudget: number; reason?: string; lastWanted: number; inferMs: number[] }
export type Decision = { dispatch: true } | { dispatch: false; why: "not-wanted" | "not-ready" | "in-flight" | "interval" | "stale-frame" | "disabled" | "memory" };
export type Action = { kind: "load" | "unload"; model: RegionalModel; reason: string };

export class RegionalScheduler {
  private readonly o: Required<SchedulerOptions>;
  readonly status: Record<RegionalModel, ModelStatus>;
  mode: TrackingMode = "core";
  private baseline: number | null = null;
  private health = 1;
  /** Phase 7: primary-model inference times (the direct contention signal) and the uncontended baseline p95. */
  private infer: number[] = [];
  private inferBaseline: number | null = null;
  private inferRatio = 1;
  private sinceEval = 0;
  constructor(opts: SchedulerOptions = {}) {
    this.o = { dutyBudget: 0, inferSlack: 0.15, slack: 0.25, maxBackoff: 8, maxFrameAgeMs: 300, idleUnloadMs: 20000, memoryBudgetMB: 512, maxConsecutiveFailures: 3, timeoutMs: 2000, ...opts };
    const fresh = (): ModelStatus => ({ state: "unloaded", inFlight: false, lastDispatch: -Infinity, lastResult: -Infinity, backoff: 1, dispatches: 0, results: 0, failures: 0, consecutiveFailures: 0, timeouts: 0, skippedStale: 0, skippedBudget: 0, lastWanted: -Infinity, inferMs: [] });
    this.status = { "mp-hand": fresh(), "mp-face": fresh() };
  }
  /** Back-off ceiling for a model in the current mode (2 for the mode's essential model, else maxBackoff). */
  maxBackoffFor(m: RegionalModel) { return MODE_ESSENTIAL[this.mode] === m ? Math.min(2, this.o.maxBackoff) : this.o.maxBackoff; }
  wanted(m: RegionalModel) { return MODE_PLAN[this.mode][m] !== undefined; }
  /**
   * Minimum time between dispatches: the mode's period x back-off; for models that only ENRICH the mode (not its
   * essential model) also at least median inference / dutyBudget, so they use at most that share of one core.
   */
  /** Phase 7 (P7.3): device tier multiplier on every regional interval (low 2, standard 1, high 0.75). */
  intervalScale = 1;
  interval(m: RegionalModel) {
    const base = (MODE_PLAN[this.mode][m] ?? Infinity) * this.status[m].backoff * this.intervalScale;
    if (MODE_ESSENTIAL[this.mode] === m || !this.o.dutyBudget) return base;
    const inf = this.status[m].inferMs;
    if (inf.length < 3) return base;
    const med = [...inf].sort((a, b) => a - b)[inf.length >> 1]!;
    return Math.max(base, med / this.o.dutyBudget);
  }

  /** Change mode; returns the load / unload actions the caller must perform (models load immediately to warm up). */
  setMode(mode: TrackingMode, now: number): Action[] {
    this.mode = mode;
    return this.housekeeping(now, null);
  }
  /**
   * Feed the primary engine's health each primary frame: its frame-gap p95 (ms). The first healthy reading sets the
   * baseline (the primary on this device before regional work), refreshed while no regional model is busy.
   */
  primaryHealth(gapP95Ms: number) {
    const busy = (Object.keys(this.status) as RegionalModel[]).some((m) => this.status[m].state === "ready" && this.wanted(m));
    if (this.baseline === null || (!busy && gapP95Ms < this.baseline)) this.baseline = gapP95Ms;
    const over = this.baseline !== null && gapP95Ms > this.baseline * (1 + this.o.slack);
    for (const m of Object.keys(this.status) as RegionalModel[]) {
      const s = this.status[m];
      s.backoff = over ? Math.min(this.maxBackoffFor(m), s.backoff * 2) : Math.max(1, s.backoff / 2);
    }
    this.health = this.baseline ? gapP95Ms / this.baseline : 1;
  }
  /**
   * Phase 7 (P7.6): feed every primary-model inference time. Every 15 frames the p95 of the last 30 is compared with
   * the uncontended baseline (the lowest window p95 seen this session; windows while regional work is backed off
   * re-measure it). Above baseline x (1 + inferSlack) regional intervals double (up to maxBackoff); below
   * baseline x 1.05 they halve. The frame-gap signal (primaryHealth) stays as a second trigger, but on a camera-limited
   * device the frame gap is pinned by the camera and does not show contention (Phase 7 profile).
   */
  primaryInference(ms: number) {
    if (!Number.isFinite(ms) || ms <= 0) return;
    this.infer.push(ms); if (this.infer.length > 30) this.infer.shift();
    if (++this.sinceEval < 15 || this.infer.length < 30) return;
    this.sinceEval = 0;
    const s = [...this.infer].sort((a, b) => a - b), p95 = s[Math.ceil(0.95 * s.length) - 1]!;
    if (this.inferBaseline === null || p95 < this.inferBaseline) this.inferBaseline = p95;
    this.inferRatio = p95 / this.inferBaseline;
    const over = this.inferRatio > 1 + this.o.inferSlack, calm = this.inferRatio < 1.05;
    for (const m of Object.keys(this.status) as RegionalModel[]) {
      const st = this.status[m];
      if (over) st.backoff = Math.min(this.maxBackoffFor(m), st.backoff * 2); else if (calm) st.backoff = Math.max(1, st.backoff / 2);
    }
  }
  /** Current primary inference p95 / uncontended baseline (1 = no measurable contention). */
  get primaryInferRatio() { return this.inferRatio; }
  get primaryInferBaselineMs() { return this.inferBaseline; }
  get primaryRatio() { return this.health; }
  get primaryBaselineMs() { return this.baseline; }

  /** Should a frame captured at `frameT` be sent to model m now? Records the decision in the counters. */
  decide(m: RegionalModel, now: number, frameT: number, heapMB: number | null = null): Decision {
    const s = this.status[m];
    if (!this.wanted(m)) return { dispatch: false, why: "not-wanted" };
    s.lastWanted = now;
    if (s.state === "disabled" || s.state === "failed") return { dispatch: false, why: "disabled" };
    if (s.state !== "ready") return { dispatch: false, why: "not-ready" };
    if (s.inFlight) {
      if (now - s.lastDispatch > this.o.timeoutMs) { s.inFlight = false; s.timeouts++; this.fail(m, "timeout"); }
      return { dispatch: false, why: "in-flight" };
    }
    if (heapMB !== null && heapMB > this.o.memoryBudgetMB) { s.skippedBudget++; return { dispatch: false, why: "memory" }; }
    if (now - s.lastDispatch < this.interval(m)) return { dispatch: false, why: "interval" };
    if (now - frameT > this.o.maxFrameAgeMs) { s.skippedStale++; return { dispatch: false, why: "stale-frame" }; }
    s.inFlight = true; s.lastDispatch = now; s.dispatches++;
    return { dispatch: true };
  }
  loaded(m: RegionalModel, ok: boolean, reason?: string) {
    const s = this.status[m];
    if (ok) { s.state = "ready"; delete s.reason; } else { s.state = "failed"; s.reason = reason ?? "load failed"; }
  }
  result(m: RegionalModel, now: number, ok: boolean, inferMs?: number, reason?: string) {
    const s = this.status[m];
    s.inFlight = false;
    if (ok) { s.results++; s.consecutiveFailures = 0; s.lastResult = now; if (inferMs !== undefined) { s.inferMs.push(inferMs); if (s.inferMs.length > 120) s.inferMs.shift(); } }
    else this.fail(m, reason ?? "inference failed");
  }
  private fail(m: RegionalModel, reason: string) {
    const s = this.status[m];
    s.failures++; s.consecutiveFailures++;
    if (s.consecutiveFailures >= this.o.maxConsecutiveFailures) { s.state = "disabled"; s.reason = `${reason} (${s.consecutiveFailures} in a row): regional model off, core tracking continues`; }
  }
  /** Load wanted models, unload unwanted / idle ones, and enforce the memory budget. Call periodically. */
  housekeeping(now: number, heapMB: number | null): Action[] {
    const acts: Action[] = [];
    for (const m of Object.keys(this.status) as RegionalModel[]) {
      const s = this.status[m];
      if (this.wanted(m) && s.state === "unloaded") { s.state = "loading"; s.lastWanted = now; acts.push({ kind: "load", model: m, reason: `mode ${this.mode}` }); }
      else if (!this.wanted(m) && (s.state === "ready" || s.state === "loading") && now - s.lastWanted > this.o.idleUnloadMs) { s.state = "unloaded"; s.inFlight = false; acts.push({ kind: "unload", model: m, reason: "not used by this mode" }); }
    }
    if (heapMB !== null && heapMB > this.o.memoryBudgetMB) {
      // Over budget: unload the least recently wanted regional model.
      const loaded = (Object.keys(this.status) as RegionalModel[]).filter((m) => this.status[m].state === "ready").sort((a, b) => this.status[a].lastWanted - this.status[b].lastWanted);
      const m = loaded[0];
      if (m) { this.status[m].state = "unloaded"; this.status[m].inFlight = false; acts.push({ kind: "unload", model: m, reason: `memory ${Math.round(heapMB)} MB > budget ${this.o.memoryBudgetMB} MB` }); }
    }
    return acts;
  }
  /** Re-enable a disabled model (user action). */
  reset(m: RegionalModel) { const s = this.status[m]; s.state = "unloaded"; s.consecutiveFailures = 0; delete s.reason; }
}
