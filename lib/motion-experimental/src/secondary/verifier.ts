/**
 * Phase 3 (P3.4 / P3.5): live secondary verification. Connects the AdaptiveOrchestrator, the persistent secondary
 * client (one worker, MoveNet) and veto-only arbitration to the camera loop. MediaPipe stays the single authoritative
 * pose: this class never moves, averages or invents a landmark.
 *
 * Per primary frame (step):
 *   1. the orchestrator observes the frame (cost, confidence, and the confident-error trigger: the adaptive joint-jump
 *      guard's flags, P3.2);
 *   2. when it decides to verify, the SAME camera image the primary analysed (grab()) is sent with a person crop
 *      around the primary's landmark extent (roiAround) to the secondary worker; one request at a time, timeouts,
 *      stale and cross-session replies discarded by the client;
 *   3. the reply is decoded (2D, no depth) and judged against the RAW primary frame it was taken from (so a joint the
 *      guard hid still gets a verdict);
 *   4. on later primary frames, while the verdict is fresh (<= 250 ms, joint not moved since):
 *        disputed  -> the joint is marked not observed (veto);
 *        confirmed -> returned in `confirmed`, so a guard hold on that joint can be released (two independent models
 *                     agree the primary is right: it was real fast movement). Nothing else changes.
 * Load and inference failures disable the model for the session; the primary is never blocked.
 */
import type { PoseFrame } from "../types.ts";
import { decodeMoveNetRoi, MOVENET_SIZE, roiAround } from "./adapters.ts";
import { AdaptiveOrchestrator, DEFAULT_BUDGETS, PROFILES, type Budgets, type Decision, type ExerciseNeed, type SecondaryKind } from "./orchestrator.ts";
import { applyVeto, judge, MAX_AGE_MS, MOVED, type Arbitration, type SecondarySample } from "./arbitration.ts";
import type { Releasable, SecondaryClient } from "./client.ts";

export interface VerifierOptions {
  kinds: SecondaryKind[];
  need: ExerciseNeed;
  budgets?: Partial<Budgets>;
  audit?: boolean;
  auditIntervalMs?: number;
  /** P4.8: budgets relative to this device's own primary baseline (see orchestrator RELATIVE_*). */
  relative?: boolean;
  /** P4.3: leave-one-out subject matching, so shoulder and hip errors can be judged (arbitration judgeRobust). */
  robustIdentity?: boolean;
  /** P5.1: load the cheapest enabled model when the session starts, so the FIRST trigger can already verify. */
  preload?: boolean;
}

export interface VerifierEvent { type: "dispatch" | "result" | "veto" | "confirm" | "load" | "load-failed" | "timeout" | "error"; detail: unknown }

export interface StepResult {
  frame: PoseFrame | null; vetoed: number[]; confirmed: number[]; dispatched: Decision | null; events: VerifierEvent[];
  /**
   * P5.1: a NEW verdict arrived since the previous step: the joints it confirmed AT ITS SOURCE FRAME (time sourceT),
   * regardless of movement since. For JointJumpGuard.confirmAt (a confirmation inside a hold proves the jump was real).
   */
  verdict?: { sourceT: number; confirmed: number[]; disputed: number[] };
}

const MOVENET: readonly SecondaryKind[] = ["movenet-lightning", "movenet-thunder"];

export class SecondaryVerifier {
  readonly orchestrator: AdaptiveOrchestrator;
  private readonly client: SecondaryClient;
  private readonly budgets: Budgets;
  private readonly robust: boolean;
  private latest: { sample: SecondarySample; judged: Arbitration } | null = null;
  private fresh = false;
  private pendingEvents: VerifierEvent[] = [];
  private ended = false;
  private subjectEpoch = 0;
  readonly stats = { dispatches: 0, results: 0, vetoes: 0, confirms: 0, timeouts: 0, failures: 0, noImage: 0, statuses: {} as Record<string, number>, inferMs: [] as number[] };

  constructor(client: SecondaryClient, opts: VerifierOptions) {
    this.client = client;
    this.budgets = { ...DEFAULT_BUDGETS, ...opts.budgets };
    this.robust = opts.robustIdentity ?? false;
    this.orchestrator = new AdaptiveOrchestrator(opts.kinds.filter((k) => MOVENET.includes(k)), opts.need, { budgets: this.budgets, audit: opts.audit ?? false, relative: opts.relative ?? false, ...(opts.auditIntervalMs ? { auditIntervalMs: opts.auditIntervalMs } : {}) });
    if (opts.preload) {
      const k = this.orchestrator.usable().sort((a, b) => PROFILES[a].rank - PROFILES[b].rank)[0];
      if (k) void this.client.load(k).then((r) => {
        if (this.ended) return;
        if (r.ok) this.orchestrator.markLoaded(k);
        else { this.stats.failures++; this.orchestrator.failed(k); this.pendingEvents.push({ type: "load-failed", detail: r.message ?? "" }); }
      });
    }
  }

  /** Reacquisition starts a new subject history, even if the gap was short. Never let a pending
   * verdict from the previous history confirm or veto the newly acquired subject. Keep model
   * health and the in-flight slot intact until the worker actually replies. */
  resetSubject(): void {
    this.subjectEpoch++;
    this.latest = null;
    this.fresh = false;
    this.pendingEvents = this.pendingEvents.filter((event) => event.type !== "result");
  }

  /** True when a dispatch could happen on the next frame (so the caller keeps that frame's image ready). */
  armed(t: number): boolean { return !this.ended && this.orchestrator.eligible(t); }

  /**
   * @param raw     the selected primary frame BEFORE the guards (null when no subject)
   * @param checked the frame after integrity / swap / jump guards (what the app would otherwise use)
   * @param grab    the camera image this primary frame was computed from, or null; ownership passes to the verifier
   */
  step(raw: PoseFrame | null, checked: PoseFrame | null, info: { costMs: number; jumped: readonly number[] }, grab: () => Releasable | null): StepResult {
    const events = this.pendingEvents; this.pendingEvents = [];
    const none = { frame: checked, vetoed: [], confirmed: [], dispatched: null, events };
    if (this.ended || !checked || !raw) {
      if (!this.ended && checked === null && raw === null) this.orchestrator.observePrimary({ t: NaN, costMs: info.costMs, visibility: null });
      return none;
    }
    this.orchestrator.observePrimary({ t: checked.t, costMs: info.costMs, visibility: checked.image.map((p) => p.visibility ?? 0), anatomyFlag: info.jumped.length > 0 });
    const dispatched = this.orchestrator.decide(checked.t);
    if (dispatched) this.dispatch(dispatched, raw, grab, events);
    // Apply the latest fresh verdict.
    let frame = checked, vetoed: number[] = [], confirmed: number[] = [];
    if (this.latest) {
      const v = applyVeto(checked, this.latest.sample, this.latest.judged);
      frame = v.frame; vetoed = v.vetoed;
      if (v.status === "applied") confirmed = this.confirmedNow(raw, this.latest);
      if (v.status === "stale" && raw.t - this.latest.sample.source.t > MAX_AGE_MS) this.latest = null;
    }
    if (vetoed.length) { this.stats.vetoes++; events.push({ type: "veto", detail: vetoed }); }
    if (confirmed.length) { this.stats.confirms++; events.push({ type: "confirm", detail: confirmed }); }
    let verdict: StepResult["verdict"];
    if (this.fresh && this.latest) {
      this.fresh = false;
      const vs = [...this.latest.judged.verdicts];
      verdict = { sourceT: this.latest.sample.source.t, confirmed: vs.filter(([, v]) => v === "confirmed").map(([i]) => i), disputed: vs.filter(([, v]) => v === "disputed").map(([i]) => i) };
    }
    return { frame, vetoed, confirmed, dispatched, events, ...(verdict ? { verdict } : {}) };
  }

  /** Confirmed joints still applicable to `raw` (fresh, not moved since the analysed frame). */
  private confirmedNow(raw: PoseFrame, l: { sample: SecondarySample; judged: Arbitration }): number[] {
    const s = l.sample.source, ax = raw.aspect || 1;
    const age = raw.t - s.t;
    if (!(age >= 0 && age <= MAX_AGE_MS)) return [];
    const [a, b, c, d] = [s.image[11], s.image[12], s.image[23], s.image[24]];
    if (!a || !b || !c || !d) return [];
    const torso = Math.hypot(((a.x + b.x - c.x - d.x) / 2) * ax, (a.y + b.y - c.y - d.y) / 2);
    if (!(torso > 0.02)) return [];
    const out: number[] = [];
    for (const [i, v] of l.judged.verdicts) {
      if (v !== "confirmed") continue;
      const now = raw.image[i], then = s.image[i];
      if (now && then && Math.hypot((now.x - then.x) * ax, now.y - then.y) / torso <= MOVED) out.push(i);
    }
    return out;
  }

  private dispatch(d: Decision, raw: PoseFrame, grab: () => Releasable | null, events: VerifierEvent[]) {
    for (const u of d.unload) this.client.unload(u);
    if (d.load || !this.client.isReady(d.kind)) {
      // Load now; verify from the next dispatch (the image of this frame would be stale by the time it is ready).
      events.push({ type: "load", detail: d.kind });
      void this.client.load(d.kind).then((r) => {
        if (this.ended) return;
        if (r.ok) this.orchestrator.completed(d.kind, 0);
        else { this.stats.failures++; this.orchestrator.failed(d.kind); this.pendingEvents.push({ type: "load-failed", detail: r.message ?? "" }); }
      });
      return;
    }
    const image = grab();
    if (!image) { this.stats.noImage++; this.orchestrator.abandon(d.kind); return; }
    const roi = roiAround(raw.image, raw.aspect || 1);
    const p = this.client.infer(d.kind, raw.t, image, roi ?? undefined);
    if (!p) { this.orchestrator.abandon(d.kind); return; }
    this.stats.dispatches++;
    events.push({ type: "dispatch", detail: { kind: d.kind, trigger: d.trigger } });
    const source = raw;
    const epoch = this.subjectEpoch;
    void p.then((res) => {
      if (this.ended) return;
      if (res.status === "ok" && epoch !== this.subjectEpoch) {
        // Still account for inference cost and release the scheduling slot, but no old-subject
        // arbitration or escalation. Actual timeout/error handling below remains session-wide.
        this.orchestrator.completed(d.kind, res.inferMs);
        return;
      }
      if (res.status === "ok") {
        const pts = decodeMoveNetRoi(res.keypoints, MOVENET_SIZE[d.kind as keyof typeof MOVENET_SIZE], res.width, res.height, res.roi);
        const sample: SecondarySample = { kind: d.kind, source, candidates: [pts] };
        const judged = judge(sample, { robust: this.robust });
        this.latest = { sample, judged };
        this.fresh = true;
        this.stats.results++;
        this.stats.inferMs.push(res.inferMs);
        if (this.stats.inferMs.length > 200) this.stats.inferMs.shift();
        this.stats.statuses[judged.status] = (this.stats.statuses[judged.status] ?? 0) + 1;
        this.orchestrator.completed(d.kind, res.inferMs, { compared: judged.compared, disputed: judged.disputed }, source.t);
        this.pendingEvents.push({ type: "result", detail: { kind: d.kind, inferMs: Math.round(res.inferMs), status: judged.status, compared: judged.compared, disputed: judged.disputed } });
      } else if (res.status === "timeout") {
        this.stats.timeouts++;
        // A timeout counts as a slow inference (strike); two disable the model for the session.
        this.orchestrator.completed(d.kind, this.budgets.secondaryMs + 1);
        this.pendingEvents.push({ type: "timeout", detail: d.kind });
      } else if (res.status === "ended") {
        this.orchestrator.abandon(d.kind);
      } else {
        this.stats.failures++;
        this.orchestrator.failed(d.kind);
        this.pendingEvents.push({ type: "error", detail: res.message ?? res.status });
      }
    });
  }

  /** Diagnostics snapshot (verifier, client and orchestrator counters). */
  summary(): Record<string, unknown> {
    const ms = [...this.stats.inferMs].sort((a, b) => a - b);
    return { ...this.stats, inferMs: undefined, inferMedMs: ms[Math.floor(ms.length / 2)] ?? null, inferP95Ms: ms[Math.floor(ms.length * 0.95)] ?? null,
      client: { ...this.client.stats, backend: this.client.backend, loadMs: this.client.loadMs }, triggers: { ...this.orchestrator.dispatches }, suspended: this.orchestrator.suspendReason,
      relativeBaseline: this.orchestrator.relativeBaseline() };
  }

  /** Ends the session: no further dispatches; the client (worker, models) is released. */
  end(): void {
    this.ended = true;
    this.latest = null;
    this.client.end();
  }
}
