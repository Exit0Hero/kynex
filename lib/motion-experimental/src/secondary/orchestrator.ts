/**
 * Adaptive secondary-model orchestration (camera switches secondary*; all off by default).
 *
 * The primary pose model (MediaPipe) runs on every frame and is never blocked. A secondary model runs only when:
 *   - "low-confidence": a joint the exercise needs has stayed below the confidence floor for LOW_CONF_MS, or
 *   - "anatomy": the anatomical outlier check or the limb swap guard flagged this subject within ANATOMY_MS, or
 *   - "distal": the exercise needs feet or hands that the primary does not provide in detail (low rate), or
 *   - "audit": an optional low-rate spot check (its own switch).
 * and only while every budget holds: primary processing cost p95, frame-gap p95, sustained frame rate against the
 * session's own baseline (thermal proxy), secondary inference time, and the memory cap for loaded models.
 * At most one secondary inference is in flight; dispatches are at least MIN_INTERVAL_MS apart; a model that fails to
 * load or keeps exceeding its time budget is disabled for the session; with none left, the primary carries on alone.
 *
 * Platform-independent: it decides; the caller captures frames, runs workers and reports back.
 */
export type SecondaryKind = "movenet-lightning" | "movenet-thunder" | "rtmpose" | "rtmw" | "hand";
export type Trigger = "low-confidence" | "anatomy" | "distal" | "audit";

export interface ModelProfile {
  kind: SecondaryKind;
  /** Different architecture and training from the primary: its agreement or disagreement is independent evidence. */
  independent: boolean;
  /** What it can observe in a form the arbitration accepts. */
  provides: readonly ("body" | "feet" | "hands")[];
  /** Approximate resident size when loaded (weights + runtime), MB. Public model sizes; not measured on device. */
  approxMB: number;
  /** Cost rank, cheapest first (choice order among equals). */
  rank: number;
}

export const PROFILES: Record<SecondaryKind, ModelProfile> = {
  "movenet-lightning": { kind: "movenet-lightning", independent: true, provides: ["body"], approxMB: 12, rank: 1 },
  "movenet-thunder": { kind: "movenet-thunder", independent: true, provides: ["body"], approxMB: 25, rank: 3 },
  rtmpose: { kind: "rtmpose", independent: true, provides: ["body"], approxMB: 30, rank: 2 },
  rtmw: { kind: "rtmw", independent: true, provides: ["body", "feet", "hands"], approxMB: 60, rank: 5 },
  hand: { kind: "hand", independent: false, provides: ["hands"], approxMB: 15, rank: 4 },
};

export interface Budgets {
  /** Primary processing time (model + smoothing + callbacks), p95 over the last 30 frames, ms. */
  primaryCostMs: number;
  /** Interval between primary frames, p95 over the last 30 frames, ms. */
  frameGapMs: number;
  /** A secondary inference slower than this counts a strike; two strikes disable that model. */
  secondaryMs: number;
  /** Cap on the summed approxMB of loaded secondary models. */
  memoryMB: number;
  /** Suspend when the 10 s frame rate falls below (1 - this) x the session baseline (thermal / throttling proxy). */
  fpsDrop: number;
}

/** Engineering defaults (not tuned): budget pressure suspends secondaries before the primary target (p95 <= 150 ms). */
export const DEFAULT_BUDGETS: Budgets = { primaryCostMs: 45, frameGapMs: 100, secondaryMs: 300, memoryMB: 64, fpsDrop: 0.15 };
export const MIN_INTERVAL_MS = 800;
/**
 * Phase 4 (P4.8) relative budgets (opts.relative): instead of fixed primary-cost / frame-gap limits, the primary is
 * protected relative to ITS OWN baseline on this device, measured over the first RELATIVE_BASELINE_MS before any
 * secondary dispatch: dispatch only while primary cost p95 <= baseline x (1 + RELATIVE_SLACK) and frame-gap p95 <=
 * baseline x (1 + RELATIVE_SLACK), never above the hard ceilings (a primary slower than these gets no verification at
 * all), and the secondary's share of wall time over the last 10 s stays <= SECONDARY_DUTY.
 */
export const RELATIVE_BASELINE_MS = 3000;
export const RELATIVE_SLACK = 0.25;
export const RELATIVE_CEILING = { primaryCostMs: 120, frameGapMs: 160 } as const;
export const SECONDARY_DUTY = 0.1;
export const LOW_CONF = 0.65;
export const LOW_CONF_MS = 200;
export const ANATOMY_MS = 500;
export const DISTAL_INTERVAL_MS = 4000;
export const AUDIT_INTERVAL_MS = 10000;
export const SUSPEND_MS = 10000;
const WINDOW = 30;
/** Primary frames that must be observed before any secondary dispatch (budgets judgeable). */
export const WARM_FRAMES = 10;

export interface ExerciseNeed {
  /** MediaPipe indices the exercise's measurement needs. */
  requiredJoints: readonly number[];
  feet?: boolean;
  hands?: boolean;
}

export interface PrimaryObservation {
  t: number;
  /** Primary processing time for this frame, ms. */
  costMs: number;
  /** Per-landmark visibility of the selected subject (null when no subject this frame). */
  visibility: readonly number[] | null;
  /** The anatomical outlier check or the swap guard flagged something on this frame. */
  anatomyFlag?: boolean;
}

type ModelState = "available" | "loading" | "loaded" | "failed" | "disabled";
export interface Decision { kind: SecondaryKind; trigger: Trigger; load: boolean; unload: SecondaryKind[] }

const p95 = (v: number[]) => { if (!v.length) return 0; const s = [...v].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(0.95 * (s.length - 1) + 0.5))]!; };

export class AdaptiveOrchestrator {
  private readonly need: ExerciseNeed;
  private readonly budgets: Budgets;
  private readonly audit: boolean;
  private readonly auditIntervalMs: number;
  private readonly relative: boolean;
  private relBase: { cost: number; gap: number } | null = null;
  private relStart: number | null = null;
  private secondaryLog: [number, number][] = [];
  private readonly state = new Map<SecondaryKind, ModelState>();
  private readonly strikes = new Map<SecondaryKind, number>();
  private readonly lastUsed = new Map<SecondaryKind, number>();
  private costs: number[] = [];
  private gaps: number[] = [];
  private frameTimes: number[] = [];
  private baselineFps: number | null = null;
  private lastT: number | null = null;
  private lowSince: number | null = null;
  private lastAnatomy = -Infinity;
  private inFlight: SecondaryKind | null = null;
  private lastDispatch = -Infinity;
  private lastDistal = -Infinity;
  private lastAudit = -Infinity;
  private suspendedUntil = -Infinity;
  private suspendCount = 0;
  private escalate = false;
  /** Diagnostics. */
  suspendReason: string | null = null;
  readonly dispatches: Record<Trigger, number> = { "low-confidence": 0, anatomy: 0, distal: 0, audit: 0 };

  constructor(enabled: Iterable<SecondaryKind>, need: ExerciseNeed, opts: { budgets?: Partial<Budgets>; audit?: boolean; auditIntervalMs?: number; relative?: boolean } = {}) {
    this.relative = opts.relative ?? false;
    for (const k of enabled) this.state.set(k, "available");
    this.need = need;
    this.budgets = { ...DEFAULT_BUDGETS, ...opts.budgets };
    this.audit = opts.audit ?? false;
    this.auditIntervalMs = Math.max(MIN_INTERVAL_MS, opts.auditIntervalMs ?? AUDIT_INTERVAL_MS);
  }

  /** Models still usable this session. */
  usable(): SecondaryKind[] {
    return [...this.state].filter(([, s]) => s !== "failed" && s !== "disabled").map(([k]) => k);
  }

  modelState(kind: SecondaryKind): ModelState | undefined { return this.state.get(kind); }

  /** P5.1: a model was loaded ahead of need (preload): mark it loaded without using a dispatch. */
  markLoaded(kind: SecondaryKind): void { if (this.state.get(kind) === "available" || this.state.get(kind) === "loading") this.state.set(kind, "loaded"); }

  /** Relative-budget baseline (P4.8), when measured. */
  relativeBaseline(): { cost: number; gap: number } | null { return this.relBase; }

  observePrimary(o: PrimaryObservation): void {
    if (!Number.isFinite(o.t)) return;
    if (this.lastT !== null && o.t > this.lastT) {
      this.gaps.push(o.t - this.lastT);
      if (this.gaps.length > WINDOW) this.gaps.shift();
    }
    if (this.lastT === null || o.t > this.lastT) this.lastT = o.t;
    if (Number.isFinite(o.costMs) && o.costMs >= 0) { this.costs.push(o.costMs); if (this.costs.length > WINDOW) this.costs.shift(); }
    this.frameTimes.push(o.t);
    while (this.frameTimes.length && this.frameTimes[0]! < o.t - 10000) this.frameTimes.shift();
    // Baseline frame rate: the first full 10 s of the session.
    if (this.baselineFps === null && this.frameTimes.length > 1 && o.t - this.frameTimes[0]! >= 9900) this.baselineFps = this.fps();
    if (this.relative && !this.relBase) {
      this.relStart ??= o.t;
      if (o.t - this.relStart >= RELATIVE_BASELINE_MS && this.costs.length >= WARM_FRAMES && this.gaps.length >= WARM_FRAMES)
        this.relBase = { cost: p95(this.costs), gap: p95(this.gaps) };
    }
    if (o.anatomyFlag) this.lastAnatomy = o.t;
    const vis = o.visibility;
    const low = !vis || this.need.requiredJoints.some((j) => !((vis[j] ?? 0) >= LOW_CONF));
    // No subject at all is not a reason to ask another model (nothing to verify).
    if (vis && low) this.lowSince ??= o.t;
    else this.lowSince = null;
  }

  private fps(): number {
    const f = this.frameTimes;
    return f.length > 1 ? ((f.length - 1) * 1000) / (f[f.length - 1]! - f[0]!) : 0;
  }

  /** Budget check; sets suspendReason and suspends with back-off when a budget is broken. */
  private withinBudget(t: number): boolean {
    if (t < this.suspendedUntil) return false;
    // No dispatch before the budgets can be judged: at least WARM_FRAMES primary frames observed.
    if (this.costs.length < WARM_FRAMES || this.gaps.length < WARM_FRAMES) return false;
    let reason: string | null = null;
    if (this.relative) {
      if (!this.relBase) return false; // baseline not measured yet: no dispatch
      const costLimit = Math.min(this.relBase.cost * (1 + RELATIVE_SLACK), RELATIVE_CEILING.primaryCostMs);
      const gapLimit = Math.min(this.relBase.gap * (1 + RELATIVE_SLACK), RELATIVE_CEILING.frameGapMs);
      while (this.secondaryLog.length && this.secondaryLog[0]![0] < t - 10000) this.secondaryLog.shift();
      const duty = this.secondaryLog.reduce((a, [, ms]) => a + ms, 0) / 10000;
      if (this.relBase.cost > RELATIVE_CEILING.primaryCostMs || this.relBase.gap > RELATIVE_CEILING.frameGapMs) reason = `device too slow (baseline ${this.relBase.cost.toFixed(0)} ms / ${this.relBase.gap.toFixed(0)} ms)`;
      else if (p95(this.costs) > costLimit) reason = `primary cost p95 ${p95(this.costs).toFixed(0)} > ${costLimit.toFixed(0)} ms (baseline +${RELATIVE_SLACK * 100}%)`;
      else if (p95(this.gaps) > gapLimit) reason = `frame gap p95 ${p95(this.gaps).toFixed(0)} > ${gapLimit.toFixed(0)} ms (baseline +${RELATIVE_SLACK * 100}%)`;
      else if (duty > SECONDARY_DUTY) { this.suspendReason = `secondary duty ${(duty * 100).toFixed(0)}%`; return false; } // wait, no back-off
    } else if (p95(this.costs) > this.budgets.primaryCostMs) reason = `primary cost p95 ${p95(this.costs).toFixed(0)} ms`;
    else if (p95(this.gaps) > this.budgets.frameGapMs) reason = `frame gap p95 ${p95(this.gaps).toFixed(0)} ms`;
    else if (this.baselineFps && this.frameTimes.length > 1 && t - this.frameTimes[0]! >= 9900 && this.fps() < (1 - this.budgets.fpsDrop) * this.baselineFps)
      reason = `frame rate ${this.fps().toFixed(1)} < ${((1 - this.budgets.fpsDrop) * this.baselineFps).toFixed(1)} fps`;
    if (reason) {
      this.suspendCount++;
      this.suspendedUntil = t + Math.min(SUSPEND_MS * 2 ** (this.suspendCount - 1), 60000);
      this.suspendReason = reason;
      return false;
    }
    this.suspendReason = null;
    return true;
  }

  private loadedMB(except?: SecondaryKind): number {
    let mb = 0;
    for (const [k, s] of this.state) if (s === "loaded" && k !== except) mb += PROFILES[k].approxMB;
    return mb;
  }

  private trigger(t: number): Trigger | null {
    if (t - this.lastAnatomy <= ANATOMY_MS) return "anatomy";
    if (this.lowSince !== null && t - this.lowSince >= LOW_CONF_MS) return "low-confidence";
    if ((this.need.feet || this.need.hands) && t - this.lastDistal >= DISTAL_INTERVAL_MS) return "distal";
    if (this.audit && t - this.lastAudit >= this.auditIntervalMs) return "audit";
    return null;
  }

  private choose(trigger: Trigger): SecondaryKind | null {
    const ok = this.usable();
    const wanted: ("body" | "feet" | "hands")[] = trigger === "distal" ? [...(this.need.feet ? ["feet" as const] : []), ...(this.need.hands ? ["hands" as const] : [])] : ["body"];
    let cands = ok.filter((k) => wanted.some((w) => PROFILES[k].provides.includes(w)));
    // Body verification needs an independent model; a same-family model's agreement proves little.
    if (trigger !== "distal") cands = cands.filter((k) => PROFILES[k].independent);
    if (!cands.length) return null;
    cands.sort((a, b) => PROFILES[a].rank - PROFILES[b].rank);
    // Escalate past the cheapest verifier when its last result was inconclusive or disputed.
    if (this.escalate && cands.length > 1) return cands[1]!;
    return cands[0]!;
  }

  /** Cheap, side-effect-free: could decide() dispatch at time t (slot free, spacing passed, a model usable, not suspended)? */
  eligible(t: number): boolean {
    return !this.inFlight && t - this.lastDispatch >= MIN_INTERVAL_MS && t >= this.suspendedUntil && this.usable().length > 0;
  }

  /** What to run now, or null. Call once per primary frame, after observePrimary. */
  decide(t: number): Decision | null {
    if (this.inFlight || t - this.lastDispatch < MIN_INTERVAL_MS || !this.usable().length) return null;
    const trigger = this.trigger(t);
    if (!trigger || !this.withinBudget(t)) return null;
    const kind = this.choose(trigger);
    if (!kind) return null;
    const load = this.state.get(kind) !== "loaded";
    const unload: SecondaryKind[] = [];
    if (load) {
      if (PROFILES[kind].approxMB > this.budgets.memoryMB) { this.state.set(kind, "disabled"); return null; }
      // Unload least recently used models until the new one fits the memory cap.
      const loaded = [...this.state].filter(([k, s]) => s === "loaded" && k !== kind).map(([k]) => k)
        .sort((a, b) => (this.lastUsed.get(a) ?? 0) - (this.lastUsed.get(b) ?? 0));
      let mb = this.loadedMB(kind);
      while (mb + PROFILES[kind].approxMB > this.budgets.memoryMB && loaded.length) {
        const u = loaded.shift()!;
        unload.push(u);
        this.state.set(u, "available");
        mb -= PROFILES[u].approxMB;
      }
      this.state.set(kind, "loading");
    }
    this.inFlight = kind;
    this.lastDispatch = t;
    this.lastUsed.set(kind, t);
    if (trigger === "distal") this.lastDistal = t;
    if (trigger === "audit") this.lastAudit = t;
    this.dispatches[trigger]++;
    return { kind, trigger, load, unload };
  }

  /** The worker could not load or run the model: disabled for the session; the primary is unaffected. */
  failed(kind: SecondaryKind): void {
    this.state.set(kind, "failed");
    if (this.inFlight === kind) this.inFlight = null;
  }

  /** A result arrived. `compared`/`disputed` from arbitration (joints compared / joints it disputed). */
  completed(kind: SecondaryKind, inferMs: number, verdict?: { compared: number; disputed: number }, t?: number): void {
    if (this.inFlight === kind) this.inFlight = null;
    if (t !== undefined && inferMs > 0) this.secondaryLog.push([t, inferMs]);
    if (this.state.get(kind) === "loading") this.state.set(kind, "loaded");
    if (inferMs > this.budgets.secondaryMs) {
      const s = (this.strikes.get(kind) ?? 0) + 1;
      this.strikes.set(kind, s);
      if (s >= 2) this.state.set(kind, "disabled");
    }
    if (verdict) this.escalate = verdict.compared < 4 || verdict.disputed / Math.max(1, verdict.compared) >= 0.25;
  }

  /** The result is no longer wanted (camera discontinuity, subject change): free the slot. */
  abandon(kind: SecondaryKind): void {
    if (this.inFlight === kind) this.inFlight = null;
    if (this.state.get(kind) === "loading") this.state.set(kind, "available");
  }
}
