/**
 * Movement Intelligence V1, day 3: exercise-aware model orchestration (experimental; Movement Lab only).
 *
 *  - POLICIES: one explicit entry per exercise (all 36). The core anatomy comes from the exercise definition's own
 *    `required` landmarks (single source of truth); the policy adds regional needs and foot detail with a rationale.
 *  - planFor(): a deterministic selection. Same policy, context and latency history give the same plan. Roles:
 *    primary, regional, verification (conditional) and unavailable. Every decision carries a reason.
 *  - Orchestrator: sequential scheduling. At most one frame in flight and one pending (the newest; older pending frames
 *    are superseded and closed). Models run one after another, never concurrently. A generation counter cancels
 *    in-flight work on exercise change or stop, and results of an older generation or an older frame are rejected as
 *    stale. Adapters are disposed on stop.
 *  - Verification is confidence-triggered: it runs only when the primary model leaves required points uncertain or
 *    missing. It records what the secondary model saw and the distance between the two. It never upgrades a
 *    measurement: there is no "verified" state, and a missing secondary observation is recorded as missing.
 *  - Observations stay separate per model and role; nothing is averaged or replaced (no fusion: that is day 4).
 */
import { EXERCISES } from "../exercises/index.ts";
import type { ExerciseDefinition, PoseFrame, Point3 } from "../types.ts";
import { faceRoi, handRoi, type Roi } from "../extended/crop.ts";
import { coverageOf, disagreements, LAYOUT_OF, poseIdOf, toAnatomical, type AnatomicalObservation, type Disagreement } from "./anatomy.ts";
import { arbitrate, type Arbitrated, type Rejection } from "./fusion.ts";
import { associate, normRoi, type AssociationResult } from "./association.ts";
import { roiAround } from "../secondary/adapters.ts";
import { compareMeasurements, type MeasureRecord } from "./measure-compare.ts";
import { regionalAssociation, footPitch } from "./regional-reliability.ts";
import { regionalFusionBasis, relativeHeadTilt, type RegionalQuality } from "./regional-evidence.ts";
export { summariseRegionalEvidence } from "./regional-evidence.ts";
export { summarisePrimaryRegional } from "./primary-regional.ts";
export { summariseBiomechanics } from "./biomechanics.ts";
export { summariseTemporalMovement } from "./temporal-movement.ts";
export { summariseCompensation } from "./compensation.ts";
export { summariseLimbReliability } from "./limb-reliability.ts";
export { summariseAnatomicalContinuity } from "./anatomical-continuity.ts";
export { exerciseMeasurementProfile, summariseExerciseIntelligence } from "./exercise-profiles.ts";
export { summariseViewpointEvidence, estimateViewpoint } from "./viewpoint-evidence.ts";
export { summariseAdaptiveAnatomy } from "./adaptive-anatomy.ts";
export { summariseMeasurementConfidence } from "./measurement-confidence.ts";
import type { ModelAdapter, ModelDescriptor, ModelInput, ModelObservation } from "./registry.ts";

export type Role = "primary" | "regional" | "verification" | "unavailable";
export type Regional = "hands" | "face";

export interface ExercisePolicy {
  exerciseId: string;
  regional: Regional[];
  /** The exercise reads heel or toe points: only the pose model provides them (RTMW3D would, but is unavailable). */
  footDetail: boolean;
  rationale: string;
}

const P = (exerciseId: string, regional: Regional[], footDetail: boolean, rationale: string): ExercisePolicy => ({ exerciseId, regional, footDetail, rationale });
/** Explicit model-requirement policy for every exercise in the library. */
export const POLICIES: readonly ExercisePolicy[] = [
  P("neck-rotation", ["face"], false, "Head yaw: face mesh gives head orientation detail the body model lacks (D-15). Face-assisted counting stays disabled."),
  P("neck-side-bend", ["face"], false, "Head tilt: face anchors (eyes, chin) add head detail; shoulders stay the reference (pose)."),
  P("chin-tuck", ["face"], false, "Side-view head translation: face profile anchors add detail; counting remains on the pose model."),
  P("shoulder-shrug", [], false, "Shoulder elevation relative to ears and nose: body model covers all required points."),
  P("shoulder-flexion", ["hands"], false, "Upper limb: hand crop adds wrist and hand orientation for arm-end verification."),
  P("shoulder-abduction", ["hands"], false, "Upper limb, both arms: hand crops add wrist and hand detail."),
  P("elbow-flexion", ["hands"], false, "Forearm and wrist movement: hand crops add wrist and hand detail at the forearm end."),
  P("forward-bend", [], true, "Trunk flexion with heel and foot points: pose only; no available foot model."),
  P("side-bend", [], false, "Trunk lateral flexion: body model covers all required points."),
  P("trunk-rotation", [], false, "Shoulder-pelvis rotation: body model covers all required points."),
  P("back-extension", [], false, "Trunk extension, side view: body model covers all required points."),
  P("bird-dog", [], false, "Quadruped limb lifts: body model; hands rest on the floor and add nothing measurable."),
  P("glute-bridge", [], false, "Hip extension lying down: body model covers all required points."),
  P("straight-leg-raise", [], false, "Hip flexion lying down: body model covers all required points."),
  P("sit-to-stand", [], false, "Hip and knee extension: body model covers all required points."),
  P("squat", [], false, "Hip and knee flexion, front view: body model; MoveNet can verify the COCO-covered joints."),
  P("hip-abduction", [], false, "Frontal-plane hip movement: body model covers all required points."),
  P("marching", [], false, "Alternating hip flexion: body model covers all required points."),
  P("hip-extension", [], false, "Hip extension, side view: body model covers all required points."),
  P("forward-lunge", [], true, "Knee and ankle tracking with foot placement: pose only for heel and toe (D-08)."),
  P("calf-raise", [], true, "Heel elevation: heel and toe points come only from the pose model; RTMW3D foot points unavailable (D-07, D-08)."),
  P("seated-knee-extension", [], false, "Knee extension seated: body model covers all required points."),
  P("hamstring-curl", [], false, "Knee flexion standing: body model covers all required points."),
  P("single-leg-stance", [], true, "Balance: foot points describe the base of support; pose only."),
  P("plank", [], false, "Static trunk alignment: body model covers all required points."),
  // 20 Dec 2026: the 11 exercises upstream moved from tap counting to the camera (f02d053, draft rules). Pose model only:
  // no measured benefit of a secondary or regional model for them yet.
  P("ball-squats", [], false, "Squat against a wall ball: body model covers all required points."),
  P("squats-foam-pad", [], false, "Squat to a foam pad: body model covers all required points."),
  P("wall-push-ups", [], false, "Elbow flexion against a wall: body model covers all required points."),
  P("rows-medium-band", [], false, "Band row, elbow and shoulder: body model covers all required points."),
  P("lats-light-band", [], false, "Band pull-down, shoulder: body model covers all required points."),
  P("lower-traps-ball", [], false, "Arm raise on a ball: body model covers all required points."),
  P("lower-traps-wall-band", [], false, "Arm raise against a wall with a band: body model covers all required points."),
  P("glutes-all-fours-foam-pads", [], false, "Quadruped hip extension: body model covers all required points."),
  P("side-walking", [], true, "Lateral steps: foot points describe the stepping; pose only."),
  P("corner-stretch", [], false, "Chest stretch hold, trunk lean: body model covers all required points."),
  P("hamstring-stretch-belt", [], false, "Lying hamstring stretch hold: body model covers all required points."),
];
export const POLICY_BY_ID: ReadonlyMap<string, ExercisePolicy> = new Map(POLICIES.map((p) => [p.exerciseId, p]));
const EXERCISE_LIST = (Array.isArray(EXERCISES) ? EXERCISES : Object.values(EXERCISES)) as ExerciseDefinition[];
export const EXERCISE_BY_ID: ReadonlyMap<string, ExerciseDefinition> = new Map(EXERCISE_LIST.map((e) => [e.id, e]));

/** Required schema identifiers of an exercise (both sides), from its definition's pose landmark indices. */
export function requiredIds(exerciseId: string): string[] {
  const def = EXERCISE_BY_ID.get(exerciseId);
  if (!def) throw new Error(`unknown exercise ${exerciseId}`);
  return [...new Set([...def.required("left"), ...def.required("right")])].sort((a, b) => a - b).map(poseIdOf);
}

export interface PlanEntry { modelId: string; role: Role; run: boolean; reason: string }
export interface PlanContext {
  /** Descriptors of every registered model (available or not). */
  models: ModelDescriptor[];
  /** Per-frame compute budget for all models together (ms). The primary model always runs. */
  budgetMs: number;
  /** Median measured latency per model; absent = not measured yet. */
  estimatesMs: ReadonlyMap<string, number>;
  /** Viewpoint estimate, if any. A mismatch with the exercise's required view suppresses verification. */
  view?: "front" | "side" | "unknown";
}

const PRIMARY_ORDER = ["mp-pose-full", "movenet-thunder", "movenet-lightning"];
const VERIFY_ORDER = ["movenet-lightning", "movenet-thunder"];
const REGIONAL_MODEL: Record<Regional, string> = { hands: "mp-hand", face: "mp-face" };

/** Deterministic model selection for one exercise. Verification entries are conditional (decided per frame). */
export function planFor(exerciseId: string, ctx: PlanContext): PlanEntry[] {
  const policy = POLICY_BY_ID.get(exerciseId);
  const def = EXERCISE_BY_ID.get(exerciseId);
  if (!policy || !def) throw new Error(`no policy for exercise ${exerciseId}`);
  const avail = new Map(ctx.models.map((d) => [d.id, d]));
  const isAvail = (id: string) => avail.get(id)?.availability.state === "available";
  const out: PlanEntry[] = [];
  let spent = 0;
  const cost = (id: string) => ctx.estimatesMs.get(id);
  const fits = (id: string) => { const c = cost(id); return c === undefined ? { ok: true, why: "cost not measured yet (first call is warm-up): runs to measure" } : spent + c <= ctx.budgetMs ? { ok: true, why: `${c.toFixed(0)} ms within budget (${(ctx.budgetMs - spent).toFixed(0)} ms left)` } : { ok: false, why: `${c.toFixed(0)} ms exceeds remaining budget ${(ctx.budgetMs - spent).toFixed(0)} ms` }; };

  const primary = PRIMARY_ORDER.find(isAvail);
  for (const id of PRIMARY_ORDER) {
    if (id === primary) {
      const req = requiredIds(exerciseId), cov = new Set(coverageOf(LAYOUT_OF[id]!));
      const gaps = req.filter((r) => !cov.has(r));
      out.push({ modelId: id, role: "primary", run: true, reason: (id === "mp-pose-full" ? "Accepted camera model: 33 body points with heel, toe and 3D." : "Fallback primary: MediaPipe Pose unavailable; 2D, no heel or toe.") + (gaps.length ? ` Cannot observe: ${gaps.join(", ")}.` : " Covers every required point.") });
      spent += cost(id) ?? 0;
    }
  }
  if (!primary) out.push({ modelId: "none", role: "primary", run: false, reason: "No body model available: nothing can be measured." });

  for (const r of policy.regional) {
    const id = REGIONAL_MODEL[r];
    if (!isAvail(id)) { out.push({ modelId: id, role: "unavailable", run: false, reason: `Regional ${r} model unavailable.` }); continue; }
    const f = fits(id);
    out.push({ modelId: id, role: "regional", run: f.ok, reason: `${policy.rationale} ${f.why}.` });
    if (f.ok) spent += cost(id) ?? 0;
  }

  const verifier = VERIFY_ORDER.find((id) => isAvail(id) && id !== primary);
  const viewMismatch = ctx.view && ctx.view !== "unknown" && ctx.view !== def.view;
  if (verifier) {
    const f = fits(verifier);
    const run = f.ok && !viewMismatch;
    out.push({ modelId: verifier, role: "verification", run, reason: viewMismatch ? `Viewpoint ${ctx.view} differs from the required ${def.view}: a second model cannot correct the view, so verification is not triggered.`
      : `Conditional: runs only when the primary leaves required points uncertain or missing, on a crop around the primary pose; its person must be associated before it can confirm anything. ${f.why}.` });
  }

  for (const d of ctx.models) if (d.availability.state === "unavailable")
    out.push({ modelId: d.id, role: "unavailable", run: false, reason: `${d.availability.reason}.${policy.footDetail && d.id === "rtmw3d-x" ? " Would add whole-body heel and toe points this exercise reads." : ""}` });
  return out;
}

// ---- Scheduling -------------------------------------------------------------------------------------------------
export interface Execution { modelId: string; role: Role; target?: string; roi?: Roi; latencyMs: number; outcome: "ok" | "error" | "skipped" | "cancelled"; detail?: string }
export interface VerificationRecord {
  id: string;
  primary: "observed" | "uncertain" | "missing";
  /** What the verification model reported. "not-run" carries the reason in `detail`. Never a "verified" state. */
  secondary: "not-run" | "missing" | "observed";
  distancePx?: number;
  definitionDiffers?: boolean;
  detail?: string;
}
export interface OrchestratedFrame {
  frameId: number;
  t: number;
  exerciseId: string;
  generation: number;
  plan: PlanEntry[];
  executions: Execution[];
  /** One entry per model call, kept separate (a hand crop per side is its own observation). */
  observations: { role: Role; target?: string; observation: ModelObservation }[];
  anatomy: AnatomicalObservation[];
  verification: VerificationRecord[];
  disagreements: Disagreement[];
  /** Day 4C: person association of the verification model (crop-based), when it ran. */
  association?: AssociationResult & { roi: Roi | null };
  /** Day 4D: 2D angle comparison primary vs associated verifier (disagreement only, no accuracy claim). */
  measurements?: MeasureRecord[];
  /** Day 6B: regional diagnostics; no regional identity inferred from a crop. */
  regionalQuality?: RegionalQuality;
  /** Present when OrchestratorOptions.toleranceDiag is set (experimental day 4B). */
  arbitration?: FrameArbitration;
}
/**
 * Subject association per observation. Conservative: the primary defines the subject; a regional crop placed from
 * THIS frame's primary pose supplies a geometric candidate, not identity evidence. Regional observations remain
 * unknown-subject and cannot confirm or contradict the primary. Verification-model association is separate.
 */
export interface Association { modelId: string; role: Role; target?: string; subjectId: string | null; basis: string }
export interface FrameArbitration { toleranceDiag: number; tolerancePx: number; associations: Association[]; points: Arbitrated[]; rejected: Rejection[] }
export interface SkipRecord { frameId: number; reason: "superseded" | "stale" | "not-running" | "exercise-changed" | "stopped" }
export interface OrchestratorStats { submitted: number; processed: number; delivered: number; superseded: number; stale: number; errors: number; maxConcurrent: number;
  /** Errors of the primary model only. Optional-model errors never stop a run (P0, 19 Dec 2026). */
  primaryErrors: number }
/** Per-model readiness (P0): ready = started; failed = could not start or switched off, with the reason. */
export interface ModelStatus { modelId: string; state: "ready" | "failed" | "unavailable" | "idle"; reason?: string }
/** An optional model is switched off for the rest of the run after this many consecutive errors. */
export const OPTIONAL_ERROR_LIMIT = 3;

export interface OrchestratorOptions {
  budgetMs: number;
  onFrame: (f: OrchestratedFrame) => void;
  onSkip?: (s: SkipRecord) => void;
  now?: () => number;
  /** Experimental arbitration tolerance as a fraction of the image diagonal (e.g. 0.005, 0.01, 0.02). Not an accuracy threshold. Unset: no arbitration. */
  toleranceDiag?: number;
}

const clampRoi = (r: Roi, W: number, H: number): Roi | null => { const x = Math.max(0, r.x), y = Math.max(0, r.y), w = Math.min(W, r.x + r.width) - x, h = Math.min(H, r.y + r.height) - y; return w > 0 && h > 0 ? { x: Math.round(x), y: Math.round(y), width: Math.round(w), height: Math.round(h) } : null; };
const close = (i: ModelInput | null) => (i?.image as { close?: () => void } | null)?.close?.();
const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]!; };

export class Orchestrator {
  private readonly adapters = new Map<string, ModelAdapter>();
  private readonly loaded = new Set<string>();
  private readonly latencies = new Map<string, number[]>();
  /** First call per model: includes one-time start-up work (GPU shader compilation, D-27), so it is kept out of the estimate. */
  readonly warmupMs = new Map<string, number>();
  private readonly opts: OrchestratorOptions;
  private readonly now: () => number;
  private generation = 0;
  private exerciseId: string | null = null;
  private view: PlanContext["view"];
  private busy = false;
  private pending: ModelInput | null = null;
  private running = 0;
  private lastDelivered = -Infinity;
  private idle: Promise<void> = Promise.resolve();
  readonly stats: OrchestratorStats = { submitted: 0, processed: 0, delivered: 0, superseded: 0, stale: 0, errors: 0, maxConcurrent: 0, primaryErrors: 0 };
  /** P0: optional models that could not start or kept failing; planned as unavailable until retried. */
  private readonly failed = new Map<string, string>();
  private readonly consecutiveErrors = new Map<string, number>();

  constructor(adapters: ModelAdapter[], opts: OrchestratorOptions) {
    for (const a of adapters) this.adapters.set(a.descriptor.id, a);
    this.opts = opts;
    this.now = opts.now ?? (() => performance.now());
  }

  get activeExercise() { return this.exerciseId; }
  estimates(): Map<string, number> { return new Map([...this.latencies].map(([k, v]) => [k, median(v)])); }
  plan(exerciseId = this.exerciseId!): PlanEntry[] {
    const models = [...this.adapters.values()].map((a): ModelDescriptor => {
      const why = this.failed.get(a.descriptor.id);
      return why === undefined ? a.descriptor : { ...a.descriptor, availability: { state: "unavailable", reason: `${a.descriptor.label} ${why}` } };
    });
    return planFor(exerciseId, { models, budgetMs: this.opts.budgetMs, estimatesMs: this.estimates(), view: this.view });
  }
  /** P0: readiness of every model, for the user interface and diagnostics. */
  modelStatus(): ModelStatus[] {
    return [...this.adapters.values()].map(({ descriptor: d }): ModelStatus => {
      const why = this.failed.get(d.id);
      if (why !== undefined) return { modelId: d.id, state: "failed", reason: why };
      if (this.loaded.has(d.id)) return { modelId: d.id, state: "ready" };
      if (d.availability.state === "unavailable") return { modelId: d.id, state: "unavailable", reason: d.availability.reason };
      return { modelId: d.id, state: "idle" };
    });
  }
  /** P0: forget start-up failures so the next exercise selection tries those models again (e.g. after installing files). */
  retryFailed() { this.failed.clear(); this.consecutiveErrors.clear(); }
  setView(v: PlanContext["view"]) { this.view = v; }

  /** Select an exercise: cancels in-flight work, drops the pending frame, loads the models its plan can use (one at a time). */
  async setExercise(exerciseId: string): Promise<void> {
    if (!POLICY_BY_ID.has(exerciseId)) throw new Error(`no policy for exercise ${exerciseId}`);
    // P0: a different exercise is a fresh start for models that failed before; reselecting the same exercise (the
    // preflight does) does not retry, so a slow failing model does not delay the start twice.
    if (exerciseId !== this.exerciseId) this.retryFailed();
    this.generation++;
    this.dropPending("exercise-changed");
    await this.idle;
    this.exerciseId = exerciseId;
    this.lastDelivered = -Infinity;
    const plan = this.plan(exerciseId);
    const want = new Set(plan.filter((e) => e.role !== "unavailable" && (e.run || e.role === "verification")).map((e) => e.modelId));
    const primary = plan.find((e) => e.role === "primary" && e.run)?.modelId;
    for (const id of [...this.loaded]) if (!want.has(id)) { await this.adapters.get(id)!.dispose(); this.loaded.delete(id); }
    for (const id of want) {
      if (this.loaded.has(id)) continue;
      try {
        await this.adapters.get(id)!.init();
        this.loaded.add(id);
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        // P0-4: nothing can be measured without the primary: fail clearly.
        if (id === primary) throw new Error(`primary model ${id} could not start: ${msg}`);
        // P0-3: an optional model that cannot start is planned as unavailable; the run continues without it.
        this.failed.set(id, `could not start: ${msg}`);
        await Promise.resolve().then(() => this.adapters.get(id)!.dispose()).catch(() => {});
      }
    }
  }

  /** Offer a frame. The orchestrator owns `input.image` from here and closes it. */
  submit(input: ModelInput): void {
    this.stats.submitted++;
    if (!this.exerciseId) { close(input); this.opts.onSkip?.({ frameId: input.frameId, reason: "not-running" }); return; }
    if (this.busy) { this.dropPending("superseded"); this.pending = input; return; }
    this.idle = this.drain(input);
  }

  /** Wait until the frame in flight and the pending frame (if any) have been processed. */
  async flush(): Promise<void> { await this.idle; }

  /** Cancel everything, wait for the frame in flight, dispose every model. A frame still in flight is discarded as stale. */
  async stop(): Promise<void> {
    this.generation++;
    this.dropPending("stopped");
    await this.idle;
    this.exerciseId = null;
    for (const id of [...this.loaded]) { await this.adapters.get(id)!.dispose(); this.loaded.delete(id); }
  }

  private dropPending(reason: SkipRecord["reason"]) {
    if (!this.pending) return;
    if (reason === "superseded") this.stats.superseded++;
    this.opts.onSkip?.({ frameId: this.pending.frameId, reason });
    close(this.pending); this.pending = null;
  }

  private async drain(first: ModelInput): Promise<void> {
    this.busy = true;
    let next: ModelInput | null = first;
    while (next) {
      const cur = next;
      try { await this.process(cur); } finally { close(cur); }
      next = this.pending; this.pending = null;
    }
    this.busy = false;
  }

  private async call(id: string, role: Role, input: ModelInput, gen: number, target?: string): Promise<{ exec: Execution; obs?: ModelObservation }> {
    const a = this.adapters.get(id)!;
    if (gen !== this.generation) return { exec: { modelId: id, role, ...(target ? { target } : {}), latencyMs: 0, outcome: "cancelled" } };
    this.running++; this.stats.maxConcurrent = Math.max(this.stats.maxConcurrent, this.running);
    const t0 = this.now();
    try {
      const obs = await a.infer(input);
      const ms = this.now() - t0;
      this.consecutiveErrors.set(id, 0);
      if (!this.warmupMs.has(id)) this.warmupMs.set(id, ms);
      else (this.latencies.get(id) ?? this.latencies.set(id, []).get(id)!).push(ms);
      return { exec: { modelId: id, role, ...(target ? { target } : {}), ...(input.roi ? { roi: input.roi } : {}), latencyMs: ms, outcome: "ok" }, obs };
    } catch (e) {
      this.stats.errors++;
      if (role === "primary") this.stats.primaryErrors++;
      else {
        // P0-5: switch off an optional model that keeps failing; it is retried on the next exercise selection.
        const n = (this.consecutiveErrors.get(id) ?? 0) + 1;
        this.consecutiveErrors.set(id, n);
        if (n >= OPTIONAL_ERROR_LIMIT && !this.failed.has(id)) {
          this.failed.set(id, `switched off after ${n} consecutive errors: ${e instanceof Error ? e.message : String(e)}`);
          this.loaded.delete(id);
          void Promise.resolve().then(() => a.dispose()).catch(() => {});
        }
      }
      return { exec: { modelId: id, role, ...(target ? { target } : {}), latencyMs: this.now() - t0, outcome: "error", detail: e instanceof Error ? e.message : String(e) } };
    } finally { this.running--; }
  }

  private async process(input: ModelInput): Promise<void> {
    const gen = this.generation, exerciseId = this.exerciseId!;
    const plan = this.plan(exerciseId);
    const executions: Execution[] = [];
    const observations: OrchestratedFrame["observations"] = [];
    const keep = (r: { exec: Execution; obs?: ModelObservation }, role: Role, target?: string) => { executions.push(r.exec); if (r.obs) observations.push({ role, ...(target ? { target } : {}), observation: r.obs }); };

    // 1. Primary.
    const prim = plan.find((e) => e.role === "primary" && e.run);
    let primaryAnat: AnatomicalObservation | null = null;
    let pose: PoseFrame | null = null;
    if (prim) {
      const r = await this.call(prim.modelId, "primary", input, gen);
      keep(r, "primary");
      if (r.obs) {
        primaryAnat = toAnatomical(r.obs);
        const img = r.obs.sets.find((s) => s.label === "pose" && s.space === "image-normalized");
        if (img && img.landmarks.length === 33) pose = { t: input.t, image: img.landmarks.map((l): Point3 => ({ x: l.x, y: l.y, z: l.z ?? 0, ...(l.confidence !== undefined ? { visibility: l.confidence } : {}) })), world: [], aspect: input.width / input.height } as PoseFrame;
      }
    }

    // 2. Regional, on crops placed from this frame's primary pose (existing crop rules).
    for (const e of plan.filter((p) => p.role === "regional")) {
      if (!e.run) { executions.push({ modelId: e.modelId, role: "regional", latencyMs: 0, outcome: "skipped", detail: e.reason }); continue; }
      const targets: [string, Roi | null][] = e.modelId === "mp-face" ? [["face", pose ? faceRoi(pose, input.width, input.height) : null]]
        : (["left", "right"] as const).map((s) => [`${s} hand`, pose ? handRoi(pose, s, input.width, input.height) : null]);
      for (const [target, roi] of targets) {
        if (!roi) { executions.push({ modelId: e.modelId, role: "regional", target, latencyMs: 0, outcome: "skipped", detail: pose ? "crop not placed: anchor points not visible in the primary pose" : "no primary pose this frame to place the crop" }); continue; }
        keep(await this.call(e.modelId, "regional", { ...input, roi }, gen, target), "regional", target);
      }
    }

    // 3. Verification, only when the primary leaves required points uncertain or missing.
    const req = requiredIds(exerciseId);
    const ver = plan.find((e) => e.role === "verification");
    const verCov = ver ? new Set(coverageOf(LAYOUT_OF[ver.modelId]!)) : new Set<string>();
    const primStatus = (id: string): VerificationRecord["primary"] => { const p = primaryAnat?.points.find((q) => q.id === id && q.space === "image-normalized" && q.status !== "derived"); return p ? (p.status === "observed" ? "observed" : "uncertain") : "missing"; };
    const doubtful = req.filter((id) => primStatus(id) !== "observed");
    let secAnat: AnatomicalObservation | null = null;
    let verRoi: Roi | null = null;
    let association: AssociationResult | undefined;
    const primObs = observations.find((o) => o.role === "primary")?.observation;
    let notRun = "";
    if (!ver) notRun = "no verification model available";
    else if (!doubtful.length) notRun = "not triggered: primary observed every required point";
    else if (!ver.run) notRun = ver.reason;
    else {
      // Day 4C: run the verifier on a patient-specific crop around this frame's primary pose (Phase 4 roiAround).
      const nr = pose ? roiAround(pose.image, input.width / input.height) : null;
      const px = nr ? clampRoi({ x: nr.x * input.width, y: nr.y * input.height, width: nr.width * input.width, height: nr.height * input.height }, input.width, input.height) : null;
      verRoi = px;
      const r = await this.call(ver.modelId, "verification", px ? { ...input, roi: px } : input, gen);
      keep(r, "verification");
      if (r.obs && primObs) association = associate(primObs, r.obs, px ? normRoi(px, input.width, input.height) : null);
      if (r.obs) secAnat = toAnatomical(r.obs); else notRun = `verification call failed: ${r.exec.detail ?? r.exec.outcome}`;
    }
    if (ver && notRun && doubtful.length && !executions.some((x) => x.role === "verification")) executions.push({ modelId: ver.modelId, role: "verification", latencyMs: 0, outcome: "skipped", detail: notRun });

    const anatomy = observations.map((o) => toAnatomical(o.observation));
    const dis = disagreements(anatomy.filter((a, i, all) => all.findIndex((b) => b.modelId === a.modelId) === i));
    const verification: VerificationRecord[] = req.map((id) => {
      const primary = primStatus(id);
      if (!verCov.has(id)) return { id, primary, secondary: "not-run", detail: ver ? `${ver.modelId} has no counterpart for this point` : notRun };
      if (!secAnat) return { id, primary, secondary: "not-run", detail: notRun };
      const s = secAnat.points.find((q) => q.id === id && q.space === "image-normalized" && q.status === "observed");
      if (!s) return { id, primary, secondary: "missing" };
      const d = dis.find((x) => x.id === id && [x.a.modelId, x.b.modelId].includes(secAnat!.modelId) && [x.a.modelId, x.b.modelId].includes(primaryAnat?.modelId ?? ""));
      return { id, primary, secondary: "observed", ...(d ? { distancePx: d.distancePx, definitionDiffers: d.definitionDiffers } : {}) };
    });

    this.stats.processed++;
    if (gen !== this.generation || input.frameId <= this.lastDelivered) { this.stats.stale++; this.opts.onSkip?.({ frameId: input.frameId, reason: "stale" }); return; }
    this.lastDelivered = input.frameId;
    this.stats.delivered++;
    const measurements = primaryAnat && secAnat && association ? compareMeasurements(primaryAnat, secAnat, association, this.view ?? "unknown") : undefined;
    const regionalQuality = primaryAnat ? {
      candidates: observations.flatMap((o, i) => {
        if (o.role !== "regional") return [];
        const e = executions.find(e => e.role === "regional" && e.target === o.target && e.modelId === o.observation.modelId && e.outcome === "ok");
        return [{ target: o.target ?? "unknown", decision: regionalAssociation(primaryAnat!, anatomy[i]!, o.target, e?.roi) }];
      }),
      feet: (["left", "right"] as const).map(s => footPitch(primaryAnat!, s, this.view ?? "unknown")),
      head: relativeHeadTilt(primaryAnat!, this.view ?? "unknown"),
    } : undefined;
    let arbitration: FrameArbitration | undefined;
    const tol = this.opts.toleranceDiag;
    const pi = observations.findIndex((o) => o.role === "primary");
    if (tol !== undefined && pi >= 0) {
      const subject = `f${input.frameId}:primary`;
      const associations: Association[] = observations.map((o) => o.role === "primary" ? { modelId: o.observation.modelId, role: o.role, subjectId: subject, basis: "primary model defines the subject" }
        : o.role === "regional" ? { modelId: o.observation.modelId, role: o.role, ...(o.target ? { target: o.target } : {}), subjectId: null, basis: regionalFusionBasis(regionalQuality?.candidates ?? [], o.target) }
        : o.role === "verification" && association ? { modelId: o.observation.modelId, role: o.role, subjectId: association.decision === "same" ? subject : association.decision === "different" ? `f${input.frameId}:other` : null, basis: `${association.decision}: ${association.reason}` }
        : { modelId: o.observation.modelId, role: o.role, ...(o.target ? { target: o.target } : {}), subjectId: null, basis: "full-frame model chooses its own person: association unknown" });
      // The torso anchors used to associate the verifier are not also allowed to confirm the primary (no circular support).
      const strip = new Set(association?.anchorIds ?? []);
      const tolerancePx = tol * Math.hypot(input.width, input.height);
      const r = arbitrate({ obs: anatomy[pi]!, subjectId: subject }, anatomy.map((a, i) => ({ obs: observations[i]!.role === "verification" ? { ...a, points: a.points.filter((p) => !strip.has(p.id) && !(p.from ?? []).some((f) => strip.has(f))) } : a, subjectId: associations[i]!.subjectId })).filter((_, i) => i !== pi), tolerancePx);
      arbitration = { toleranceDiag: tol, tolerancePx, associations, ...r };
    }
    this.opts.onFrame({ frameId: input.frameId, t: input.t, exerciseId, generation: gen, plan, executions, observations, anatomy, verification, disagreements: dis, ...(association ? { association: { ...association, roi: verRoi } } : {}), ...(measurements ? { measurements } : {}), ...(arbitration ? { arbitration } : {}), ...(regionalQuality ? { regionalQuality } : {}) });
  }
}
