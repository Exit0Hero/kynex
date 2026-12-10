/**
 * Phase 6 (P6.8-P6.9): main-thread side of the regional models. Fed every PRIMARY frame by the Movement Lab; decides
 * (through the pure RegionalScheduler) whether to send a crop to the regional worker, maps results back to the full
 * frame, keeps only the latest result per model, and runs the anatomy graph. The primary camera loop never waits for
 * a regional model: dispatch is fire-and-forget and results are folded in when they arrive.
 */
import { extended } from "@kynex/motion-experimental";
import type { PoseFrame } from "@kynex/motion";
import type { FromRegional, RegionalKind, ToRegional } from "./regional.worker.ts";

export interface RegionalTransport {
  post(m: ToRegional, transfer?: Transferable[]): void;
  onMessage(cb: (m: FromRegional) => void): void;
  onFailure(cb: (message: string) => void): void;
  terminate(): void;
}
type Grab = (source: CanvasImageSource, roi: extended.Roi) => Promise<ImageBitmap>;
export interface RegionalEngineOptions {
  base?: string;
  delegate?: "CPU" | "GPU";
  scheduler?: extended.SchedulerOptions;
  graph?: extended.GraphOptions;
  grab?: Grab;
  heapMB?: () => number | null;
  /** Phase 7 profiling sink (Movement Lab profiler); optional. */
  profiler?: { add(stage: string, ms: number): void; count(name: string, by?: number): void };
}
export interface ModelInfo { kind: RegionalKind; state: extended.ModelState; reason?: string; loadMs: number | null; dispatches: number; results: number; failures: number; timeouts: number; skippedStale: number; inferMedMs: number | null; intervalMs: number | null; lastResultAgeMs: number | null }

const unpack = (a: Float32Array): extended.Pt[] => { const out: extended.Pt[] = []; for (let i = 0; i < a.length; i += 3) out.push({ x: a[i]!, y: a[i + 1]!, z: a[i + 2]! }); return out; };
const median = (a: number[]) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]!; };
export const defaultGrab: Grab = (source, r) => createImageBitmap(source as ImageBitmapSource, r.x, r.y, r.width, r.height);

export class RegionalEngine {
  readonly scheduler: extended.RegionalScheduler;
  readonly graph: extended.AnatomyGraph;
  private transport: RegionalTransport | null = null;
  private readonly o: Required<Omit<RegionalEngineOptions, "scheduler" | "graph" | "profiler">>;
  private readonly prof: RegionalEngineOptions["profiler"] | null;
  private nextId = 1;
  private pending = new Map<number, { kind: RegionalKind; t: number; rois: (extended.Roi | null)[]; W: number; H: number; postedAt?: number }>();
  private loadMs: Partial<Record<RegionalKind, number>> = {};
  private gaps: number[] = [];
  private lastFrame = -Infinity;
  private lastHealth = -Infinity;
  private lastHouse = -Infinity;
  /** Recent primary poses with the time they were received, so late regional results attach to the right pose. */
  private poses: { t: number; pose: PoseFrame }[] = [];
  /** Consecutive pose-positioned hand dispatches that found nothing, and when the full frame was last tried. */
  private handCropMisses = 0;
  private lastFullFrameTry = -Infinity;
  hands: extended.HandInput | null = null;
  face: extended.FaceInput | null = null;
  last: extended.GraphSnapshot | null = null;
  /** Hand detections attached to this subject, by side (for the hand proxies). */
  handsBySide: Partial<Record<"left" | "right", extended.HandDetection>> = {};
  private readonly makeTransport: () => RegionalTransport;
  constructor(makeTransport: () => RegionalTransport, opts: RegionalEngineOptions = {}) {
    this.makeTransport = makeTransport;
    this.o = { base: opts.base ?? (typeof location !== "undefined" ? location.origin : ""), delegate: opts.delegate ?? "CPU", grab: opts.grab ?? defaultGrab, heapMB: opts.heapMB ?? (() => { const m = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory; return m ? m.usedJSHeapSize / 1048576 : null; }) };
    this.prof = opts.profiler ?? null;
    this.scheduler = new extended.RegionalScheduler(opts.scheduler);
    this.graph = new extended.AnatomyGraph(opts.graph);
  }

  private worker(): RegionalTransport {
    if (this.transport) return this.transport;
    const t = this.makeTransport();
    t.onMessage((m) => this.onMessage(m));
    t.onFailure((msg) => {
      // The worker died: every request in flight fails, models must load again.
      for (const [id, p] of this.pending) { this.pending.delete(id); this.scheduler.result(p.kind, performance.now(), false, undefined, msg); }
      for (const k of ["mp-hand", "mp-face"] as const) if (this.scheduler.status[k].state !== "disabled") this.scheduler.loaded(k, false, `worker failed: ${msg}`);
      this.transport?.terminate(); this.transport = null;
    });
    this.transport = t;
    return t;
  }
  private apply(acts: extended.Action[]) {
    for (const a of acts) {
      if (a.kind === "load") this.worker().post({ type: "load", kind: a.model, base: this.o.base, delegate: this.o.delegate });
      else {
        this.transport?.post({ type: "unload", kind: a.model });
        if (a.model === "mp-hand") { this.hands = null; this.handsBySide = {}; } else this.face = null;
      }
    }
  }
  setMode(mode: extended.TrackingMode, now = performance.now()) {
    this.apply(this.scheduler.setMode(mode, now));
    // Results from a model the new mode does not use are dropped at once (they would expire anyway).
    if (!this.scheduler.wanted("mp-hand")) { this.hands = null; this.handsBySide = {}; }
    if (!this.scheduler.wanted("mp-face")) this.face = null;
  }
  /** Re-enable a model the scheduler disabled after failures. */
  retry(kind: RegionalKind, now = performance.now()) { this.scheduler.reset(kind); this.apply(this.scheduler.housekeeping(now, null)); }

  private onMessage(m: FromRegional) {
    const now = performance.now();
    if (m.type === "loaded") { this.loadMs[m.kind] = m.ms; this.scheduler.loaded(m.kind, true); return; }
    if (m.type === "load-error") { this.scheduler.loaded(m.kind, false, m.message); return; }
    if (m.type === "unloaded") return;
    const p = this.pending.get(m.id);
    if (!p) return; // timed out already
    this.pending.delete(m.id);
    if (m.type === "error") { this.scheduler.result(m.kind, now, false, undefined, m.message); this.prof?.count(`${m.kind}.errors`); return; }
    this.scheduler.result(m.kind, now, true, m.inferMs);
    if (this.prof) {
      this.prof.add(`${m.kind}.inferMs`, m.inferMs);
      if (p.postedAt !== undefined) this.prof.add(`${m.kind}.messageQueueMs`, Math.max(0, now - p.postedAt - m.inferMs));
      this.prof.add(`${m.kind}.ageOnArrivalMs`, now - p.t);
    }
    if (m.kind === "mp-hand") {
      const hands: extended.HandDetection[] = [];
      m.perImage.forEach((r, i) => {
        const roi = p.rois[i];
        for (const h of r.hands ?? []) {
          const img = unpack(h.image).map((q) => (roi ? extended.cropToFrame(q, roi, p.W, p.H) : q));
          hands.push({ image: img, world: h.world ? unpack(h.world) : null, handedness: h.handedness, score: h.score });
        }
      });
      if (p.rois.some((r) => r !== null)) this.handCropMisses = hands.length ? 0 : this.handCropMisses + 1;
      this.hands = { t: p.t, hands, mirrored: false };
    } else {
      const r = m.perImage[0]?.face;
      const roi = p.rois[0];
      this.face = { t: p.t, image: r ? unpack(r.image).map((q) => (roi ? extended.cropToFrame(q, roi, p.W, p.H) : q)) : null, matrix: r?.matrix ?? null };
    }
  }

  private dispatch(kind: RegionalKind, pose: PoseFrame | null, source: CanvasImageSource, W: number, H: number, now: number) {
    let rois: (extended.Roi | null)[] = [], numHands = 2;
    if (kind === "mp-hand") {
      const r = pose ? (["left", "right"] as const).map((s) => extended.handRoi(pose, s, W, H)).filter((x): x is extended.Roi => !!x) : [];
      // Crops around this person's wrists (one hand each); full frame only when no wrist is visible (hand close-up).
      // After 3 empty crop passes in a row, look at the whole frame once (close-ups, misplaced wrists), at most every
      // 2 s. numHands stays 2 throughout: changing it rebuilds the model's graph (measured cost on the dance clip).
      const tryFull = r.length && this.handCropMisses >= 3 && now - this.lastFullFrameTry > 2000;
      if (r.length && !tryFull) rois = r; else { rois = [null]; if (tryFull) this.lastFullFrameTry = now; }
      numHands = 2;
    } else rois = [pose ? extended.faceRoi(pose, W, H) : null];
    const id = this.nextId++;
    this.pending.set(id, { kind, t: now, rois, W, H });
    void Promise.all(rois.map((r) => this.o.grab(source, r ?? { x: 0, y: 0, width: W, height: H }))).then(
      (images) => {
        const pend = this.pending.get(id);
        if (pend && this.transport) { pend.postedAt = performance.now(); this.prof?.add(`${kind}.grabMs`, pend.postedAt - now); this.transport.post({ type: "infer", id, kind, images, numHands }, images); }
        else images.forEach((b) => b.close());
      },
      (err: unknown) => { this.pending.delete(id); this.scheduler.result(kind, performance.now(), false, undefined, `frame grab failed: ${String(err)}`); },
    );
  }

  /** Call once per primary frame (after the primary result). Never blocks; returns the fused snapshot. */
  onPrimaryFrame(pose: PoseFrame | null, source: CanvasImageSource | null, W: number, H: number, now = performance.now()): extended.GraphSnapshot {
    if (Number.isFinite(this.lastFrame)) { this.gaps.push(now - this.lastFrame); if (this.gaps.length > 60) this.gaps.shift(); }
    this.lastFrame = now;
    if (now - this.lastHealth > 500 && this.gaps.length >= 10) {
      const s = [...this.gaps].sort((a, b) => a - b);
      this.scheduler.primaryHealth(s[Math.floor(s.length * 0.95)]!);
      this.lastHealth = now;
    }
    if (now - this.lastHouse > 1000) { this.apply(this.scheduler.housekeeping(now, this.o.heapMB())); this.lastHouse = now; }
    // Requests that never came back are released by the scheduler's timeout; drop their bookkeeping too.
    for (const [id, p] of this.pending) if (now - p.t > 5000) this.pending.delete(id);
    if (source && W > 0 && H > 0) {
      for (const kind of ["mp-hand", "mp-face"] as const) {
        const d = this.scheduler.decide(kind, now, pose?.t ?? now, this.o.heapMB());
        if (d.dispatch) this.dispatch(kind, pose, source, W, H, now);
        else if (this.scheduler.wanted(kind)) this.prof?.count(`${kind}.skip.${d.why}`);
      }
    }
    if (pose) { this.poses.push({ t: now, pose }); while (this.poses.length && this.poses[0]!.t < now - 1500) this.poses.shift(); }
    const poseAt = (t: number) => {
      // The pose received closest to the regional frame's time (within 120 ms), else none (current pose is used).
      let best: { t: number; pose: PoseFrame } | null = null;
      for (const x of this.poses) if (!best || Math.abs(x.t - t) < Math.abs(best.t - t)) best = x;
      return best && Math.abs(best.t - t) <= 120 ? best.pose : null;
    };
    const snap = this.graph.update({ t: now, frameW: W, frameH: H, pose, hands: this.hands, face: this.face, poseAt });
    this.handsBySide = {};
    snap.hands.forEach((a, i) => { if (a.side && this.hands) this.handsBySide[a.side] = this.hands.hands[i]; });
    this.last = snap;
    if (this.prof) {
      // Age of the regional observation actually in use on this frame (only when it is available).
      if (this.hands && Object.keys(this.handsBySide).length && [...snap.points.values()].some((o) => o.available && o.source === "mp-hand")) this.prof.add("mp-hand.ageAtUseMs", now - this.hands.t);
      if (this.face && snap.counts.byModel["mp-face"] > 0) this.prof.add("mp-face.ageAtUseMs", now - this.face.t);
    }
    return snap;
  }

  models(now = performance.now()): ModelInfo[] {
    return (["mp-hand", "mp-face"] as const).map((k) => {
      const s = this.scheduler.status[k];
      return { kind: k, state: s.state, ...(s.reason ? { reason: s.reason } : {}), loadMs: this.loadMs[k] ?? null, dispatches: s.dispatches, results: s.results, failures: s.failures, timeouts: s.timeouts, skippedStale: s.skippedStale,
        inferMedMs: median(s.inferMs), intervalMs: this.scheduler.wanted(k) ? this.scheduler.interval(k) : null, lastResultAgeMs: Number.isFinite(s.lastResult) ? now - s.lastResult : null };
    });
  }
  end() { this.transport?.terminate(); this.transport = null; this.pending.clear(); this.hands = null; this.face = null; this.handsBySide = {}; for (const k of ["mp-hand", "mp-face"] as const) if (this.scheduler.status[k].state !== "disabled") this.scheduler.status[k].state = "unloaded"; }
}

export function createRegionalEngine(opts: RegionalEngineOptions = {}): RegionalEngine {
  return new RegionalEngine(() => {
    // Pre-bundled classic worker (scripts/regional-worker.mjs): MediaPipe loads its runtime with importScripts.
    const w = new Worker(`${opts.base ?? location.origin}/regional/regional.worker.js`);
    return {
      post: (m, transfer) => w.postMessage(m, transfer ?? []),
      onMessage: (cb) => { w.onmessage = (e: MessageEvent<FromRegional>) => cb(e.data); },
      onFailure: (cb) => { w.onerror = (e) => { e.preventDefault(); cb(e.message || "regional worker failed"); }; },
      terminate: () => w.terminate(),
    };
  }, opts);
}
