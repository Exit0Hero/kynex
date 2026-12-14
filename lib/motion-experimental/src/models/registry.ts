/**
 * Movement Intelligence V1 (sprint day 1): a common registry and observation contract for the existing pose, hand and
 * face models. Development/experimental only (Movement Lab and dev harnesses); the exercise camera does not use it.
 *
 * Rules:
 * - One model is active at a time. select() disposes the previous model before initialising the next, and compare()
 *   runs models strictly one after another on identical frames (no simultaneous inference).
 * - Observations carry only what the model output: a landmark the model did not return is absent, never invented.
 * - Confidence semantics stay model-specific (MediaPipe visibility/presence, MoveNet score, none for face mesh).
 * - Coordinate spaces are never mixed: each landmark set declares its own space.
 */

/** Where a landmark set's coordinates live. Sets in different spaces are never averaged or compared numerically. */
export type CoordinateSpace =
  | "image-normalized" // full frame, x right / y down in [0,1]; z (if any) is model-relative depth, not metric
  | "world-metric-hip-centred" // MediaPipe pose world landmarks, metres, model-estimated
  | "world-metric-hand-centred"; // MediaPipe hand world landmarks, metres, centred on that hand

/** What the per-landmark confidence number means for this model. Not comparable across kinds. */
export type ConfidenceKind = "mp-visibility" | "mp-presence" | "movenet-score" | "none";

export interface ObservedLandmark {
  /** The model's own landmark name (e.g. MediaPipe "left_knee", COCO "left_knee", hand "index_tip"). */
  name: string;
  /** Index in the model's native output. */
  index: number;
  x: number;
  y: number;
  z?: number;
  /** Model-specific confidence; see the landmark set's confidenceKind. Absent when the model gives none. */
  confidence?: number;
  /** MediaPipe pose only: presence (the model's separate in-frame probability). */
  presence?: number;
}

export interface LandmarkSet {
  /** e.g. "pose", "pose-world", "hand-0", "face". */
  label: string;
  space: CoordinateSpace;
  confidenceKind: ConfidenceKind;
  /** Optional instance-level score (e.g. hand detection score) and handedness, as the model reports it. */
  instanceScore?: number;
  handedness?: "Left" | "Right";
  landmarks: ObservedLandmark[];
}

export interface ModelObservation {
  modelId: string;
  /** Identifier of the input frame (sequence index or capture id) and its capture time in ms. */
  frameId: number;
  t: number;
  imageWidth: number;
  imageHeight: number;
  /** Wall time of this inference call (ms). */
  latencyMs: number;
  /** Empty when the model found nothing; never filled with placeholders. */
  sets: LandmarkSet[];
  /** Runtime notes for this call (e.g. "no person detected"). */
  notes?: string[];
}

export type Availability = { state: "available" } | { state: "unavailable"; reason: string };

export interface ModelDescriptor {
  id: string;
  label: string;
  family: "pose" | "hand" | "face";
  /** Native landmark count and naming scheme of one instance. */
  landmarkCount: number;
  landmarkScheme: string;
  spaces: CoordinateSpace[];
  confidenceKind: ConfidenceKind;
  /** Documented model limitations, shown with every comparison. */
  limitations: string[];
  availability: Availability;
}

/** The image handed to an adapter. Adapters must not keep it after infer() returns. */
export interface ModelInput {
  frameId: number;
  t: number;
  width: number;
  height: number;
  /** Browser: ImageBitmap (or anything the adapter accepts). Opaque to the registry. */
  image: unknown;
  /** Optional crop (source pixels) for regional models; their image landmarks are mapped back to the full frame. */
  roi?: { x: number; y: number; width: number; height: number };
}

export interface ModelAdapter {
  readonly descriptor: ModelDescriptor;
  init(): Promise<void>;
  infer(input: ModelInput): Promise<ModelObservation>;
  dispose(): Promise<void>;
}

export interface MemoryProbe {
  /** Current JS heap use in bytes, or null when the platform does not expose it. */
  (): number | null;
}

export interface ModelDiagnostics {
  modelId: string;
  initMs: number | null;
  calls: number;
  failures: number;
  latencyP50: number | null;
  latencyP95: number | null;
  /** Share of calls that returned at least one landmark set. */
  detectionRate: number | null;
  /** Mean landmarks returned per call (all sets), and mean share of the descriptor's landmarks in the primary set. */
  meanLandmarks: number | null;
  primaryCoverage: number | null;
  heapBeforeMB: number | null;
  heapPeakMB: number | null;
  lastError?: string;
}

const pct = (v: number[], q: number) => {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))]!;
};

class Stats {
  initMs: number | null = null;
  lat: number[] = [];
  failures = 0;
  detected = 0;
  lms = 0;
  cov = 0;
  heapBefore: number | null = null;
  heapPeak: number | null = null;
  lastError?: string;
  readonly d: ModelDescriptor;
  constructor(d: ModelDescriptor) { this.d = d; }
  heap(b: number | null) { if (b !== null) this.heapPeak = Math.max(this.heapPeak ?? 0, b); }
  out(): ModelDiagnostics {
    const n = this.lat.length;
    return {
      modelId: this.d.id, initMs: this.initMs, calls: n + this.failures, failures: this.failures,
      latencyP50: pct(this.lat, 0.5), latencyP95: pct(this.lat, 0.95),
      detectionRate: n ? this.detected / n : null, meanLandmarks: n ? this.lms / n : null, primaryCoverage: n ? this.cov / n : null,
      heapBeforeMB: this.heapBefore === null ? null : this.heapBefore / 1048576, heapPeakMB: this.heapPeak === null ? null : this.heapPeak / 1048576,
      ...(this.lastError ? { lastError: this.lastError } : {}),
    };
  }
}

/**
 * Holds every registered model, keeps at most one initialised, and records per-model diagnostics.
 * Calls are serialised: a second select()/infer() waits for the first to finish.
 */
export class ModelRegistry {
  private adapters = new Map<string, ModelAdapter>();
  private stats = new Map<string, Stats>();
  private active: ModelAdapter | null = null;
  private chain: Promise<unknown> = Promise.resolve();
  /** Set while an inference is running (guard against overlapping calls). */
  private busy = false;
  private readonly memory: MemoryProbe;
  constructor(memory: MemoryProbe = () => null) { this.memory = memory; }

  register(a: ModelAdapter): void {
    if (this.adapters.has(a.descriptor.id)) throw new Error(`model ${a.descriptor.id} already registered`);
    this.adapters.set(a.descriptor.id, a);
  }
  list(): ModelDescriptor[] { return [...this.adapters.values()].map((a) => a.descriptor); }
  get activeId(): string | null { return this.active?.descriptor.id ?? null; }
  diagnostics(id?: string): ModelDiagnostics[] {
    return [...this.stats.values()].filter((s) => !id || s.d.id === id).map((s) => s.out());
  }

  private serial<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.chain.then(fn, fn);
    this.chain = run.catch(() => undefined);
    return run;
  }

  /** Dispose the active model (if any), then initialise `id`. Unavailable models are refused. */
  select(id: string): Promise<void> {
    return this.serial(async () => {
      const a = this.adapters.get(id);
      if (!a) throw new Error(`unknown model ${id}`);
      if (a.descriptor.availability.state === "unavailable") throw new Error(`${id} unavailable: ${a.descriptor.availability.reason}`);
      if (this.active === a) return;
      await this.releaseActive();
      const st = new Stats(a.descriptor);
      this.stats.set(id, st);
      st.heapBefore = this.memory();
      const t0 = performance.now();
      try { await a.init(); } catch (e) { st.lastError = e instanceof Error ? e.message : String(e); try { await a.dispose(); } catch { /* already failed */ } throw e; }
      st.initMs = performance.now() - t0;
      st.heap(this.memory());
      this.active = a;
    });
  }

  /** Run the active model on one frame. */
  infer(input: ModelInput): Promise<ModelObservation> {
    return this.serial(async () => {
      const a = this.active;
      if (!a) throw new Error("no model selected");
      if (this.busy) throw new Error("overlapping inference");
      const st = this.stats.get(a.descriptor.id)!;
      this.busy = true;
      try {
        const o = await a.infer(input);
        st.lat.push(o.latencyMs);
        if (o.sets.length) st.detected++;
        st.lms += o.sets.reduce((n, s) => n + s.landmarks.length, 0);
        st.cov += o.sets.length ? Math.min(1, o.sets[0]!.landmarks.length / a.descriptor.landmarkCount) : 0;
        st.heap(this.memory());
        return o;
      } catch (e) {
        st.failures++;
        st.lastError = e instanceof Error ? e.message : String(e);
        throw e;
      } finally { this.busy = false; }
    });
  }

  /** Dispose the active model. Safe to call repeatedly. */
  release(): Promise<void> { return this.serial(() => this.releaseActive()); }
  private async releaseActive() {
    const a = this.active;
    this.active = null;
    if (a) await a.dispose();
  }

  /**
   * Sequential comparison on identical frames: for each model in turn, select -> infer every frame -> release.
   * `frames` is called once per model so each model receives freshly created images of the same frames.
   */
  async compare(ids: string[], frames: () => AsyncIterable<ModelInput>, onObservation?: (o: ModelObservation) => void): Promise<ModelDiagnostics[]> {
    const out: ModelDiagnostics[] = [];
    for (const id of ids) {
      const a = this.adapters.get(id);
      if (!a || a.descriptor.availability.state === "unavailable") continue;
      try {
        await this.select(id);
        for await (const f of frames()) {
          try { const o = await this.infer(f); onObservation?.(o); } catch { /* counted in diagnostics */ }
          finally { (f.image as { close?: () => void } | null)?.close?.(); }
        }
      } catch { /* init failure recorded in diagnostics */ }
      await this.release();
      out.push(...this.diagnostics(id));
    }
    return out;
  }
}

/** Descriptor for a model that exists in the codebase but may not run yet (shown, never selectable). */
export const RTMW3D_DESCRIPTOR: ModelDescriptor = {
  id: "rtmw3d-x",
  label: "RTMW3D-x (whole-body 3D)",
  family: "pose",
  landmarkCount: 133,
  landmarkScheme: "COCO-WholeBody (133)",
  spaces: ["image-normalized"],
  confidenceKind: "none",
  limitations: [
    "Third-party ONNX conversion; official checkpoint equivalence unverified (Phase 9 amendment A1).",
    "Commercial licence clearance unresolved (A3).",
  ],
  availability: { state: "unavailable", reason: "Phase 9 paused at the A5 RAM gate: model not downloaded, no inference has run" },
};
