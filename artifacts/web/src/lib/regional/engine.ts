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
type Grab = (source: CanvasImageSource, roi: extended.Roi, resize?: { w: number; h: number }) => Promise<ImageBitmap>;
export interface RegionalEngineOptions {
  base?: string;
  /**
   * "auto" (Phase 7): GPU first, measured; kept only if its median inference is <= 40 ms or beats a CPU probe; CPU on
   * load failure or lost GPU context. Default CPU (Phase 6 behaviour).
   */
  delegate?: "CPU" | "GPU" | "auto";
  scheduler?: extended.SchedulerOptions;
  graph?: extended.GraphOptions;
  grab?: Grab;
  heapMB?: () => number | null;
  /** Phase 7: configuration-change log (hand strategy, tracked-hand count); optional. */
  log?: (what: string, detail?: string) => void;
  /** Clock (performance.now by default); injectable for deterministic tests. */
  clock?: () => number;
  /** Long side (px) a full frame is scaled down to before the hand tracker (default 640). */
  trackMaxSide?: number;
  /** Phase 7 profiling sink (Movement Lab profiler); optional. */
  profiler?: { add(stage: string, ms: number): void; count(name: string, by?: number): void };
}
export interface ModelInfo { kind: RegionalKind; delegate: "CPU" | "GPU"; state: extended.ModelState; reason?: string; loadMs: number | null; dispatches: number; results: number; failures: number; timeouts: number; skippedStale: number; inferMedMs: number | null; intervalMs: number | null; lastResultAgeMs: number | null }

const unpack = (a: Float32Array): extended.Pt[] => { const out: extended.Pt[] = []; for (let i = 0; i < a.length; i += 3) out.push({ x: a[i]!, y: a[i + 1]!, z: a[i + 2]! }); return out; };
const median = (a: number[]) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]!; };
export const defaultGrab: Grab = (source, r, resize) => (resize ? createImageBitmap(source as ImageBitmapSource, r.x, r.y, r.width, r.height, { resizeWidth: resize.w, resizeHeight: resize.h, resizeQuality: "low" }) : createImageBitmap(source as ImageBitmapSource, r.x, r.y, r.width, r.height));

export class RegionalEngine {
  readonly scheduler: extended.RegionalScheduler;
  readonly graph: extended.AnatomyGraph;
  private transport: RegionalTransport | null = null;
  private readonly o: Required<Omit<RegionalEngineOptions, "scheduler" | "graph" | "profiler" | "log">>;
  private readonly log: (what: string, detail?: string) => void;
  private readonly prof: RegionalEngineOptions["profiler"] | null;
  private nextId = 1;
  private pending = new Map<number, { kind: RegionalKind; t: number; rois: (extended.Roi | null)[]; W: number; H: number; postedAt?: number; track?: boolean }>();
  private loadMs: Partial<Record<RegionalKind, number>> = {};
  private gaps: number[] = [];
  private lastFrame = -Infinity;
  private lastHealth = -Infinity;
  private lastHouse = -Infinity;
  /** Recent primary poses with the time they were received, so late regional results attach to the right pose. */
  private poses: { t: number; pose: PoseFrame }[] = [];
  /**
   * Phase 7 (P7.4): hand acquisition strategy. "track": full frame through the VIDEO-mode hand tracker (palm detector
   * only to acquire; 28 vs 58 ms per call on the close-up clip) for hands mode, close-ups and hands large enough for
   * the full-frame detector. "crops": crops around this person's wrists (IMAGE mode) for small hands in full-body views.
   */
  handStrategy: "track" | "crops" = "crops";
  /** Hands the tracker looks for: 2 to acquire; 1 once a single hand has been stable for 2 s (no palm search). */
  trackHands = 2;
  private oneHandSince = -Infinity;
  private noHandSince = -Infinity;
  /** Phase 7 (P7.2): delegate per model and the auto-probe state. */
  delegateOf: Record<RegionalKind, "CPU" | "GPU"> = { "mp-hand": "CPU", "mp-face": "CPU" };
  private probe: Record<RegionalKind, { gpu: number[]; cpu: number[]; settled: boolean }> = { "mp-hand": { gpu: [], cpu: [], settled: false }, "mp-face": { gpu: [], cpu: [], settled: false } };
  /** Latest primary frame context, so a returning result can dispatch the next request at once (pipelining). */
  private lastCtx: { pose: PoseFrame | null; source: CanvasImageSource; W: number; H: number } | null = null;
  hands: extended.HandInput | null = null;
  face: extended.FaceInput | null = null;
  last: extended.GraphSnapshot | null = null;
  /** Hand detections attached to this subject, by side (for the hand proxies). */
  handsBySide: Partial<Record<"left" | "right", extended.HandDetection>> = {};
  private readonly makeTransport: () => RegionalTransport;
  constructor(makeTransport: () => RegionalTransport, opts: RegionalEngineOptions = {}) {
    this.makeTransport = makeTransport;
    this.o = { base: opts.base ?? (typeof location !== "undefined" ? location.origin : ""), delegate: opts.delegate ?? "CPU", grab: opts.grab ?? defaultGrab, trackMaxSide: opts.trackMaxSide ?? 640, clock: opts.clock ?? (() => performance.now()), heapMB: opts.heapMB ?? (() => { const m = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory; return m ? m.usedJSHeapSize / 1048576 : null; }) };
    this.prof = opts.profiler ?? null;
    this.log = opts.log ?? (() => undefined);
    const d0 = opts.delegate ?? "CPU";
    this.delegateOf = { "mp-hand": d0 === "CPU" ? "CPU" : "GPU", "mp-face": d0 === "CPU" ? "CPU" : "GPU" };
    if (d0 !== "auto") for (const k of ["mp-hand", "mp-face"] as const) this.probe[k].settled = true;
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
      if (a.kind === "load") this.worker().post({ type: "load", kind: a.model, base: this.o.base, delegate: this.delegateOf[a.model] });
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
  private crashRecoveries = 0;
  /** Camera (re)start: models that failed only because the WORKER crashed are reloaded in a new worker, at most
   *  `maxCrashRecoveries` times per engine (a worker that keeps crashing stays failed with its reason; the Lab's Retry
   *  button still works). Model load failures and models disabled after repeated inference errors are not touched.
   *  Returns the models being reloaded. */
  recoverAfterWorkerCrash(now = performance.now(), maxCrashRecoveries = 3): RegionalKind[] {
    const crashed = (["mp-hand", "mp-face"] as const).filter((k) => this.scheduler.status[k].state === "failed" && /^worker failed/.test(this.scheduler.status[k].reason ?? ""));
    if (!crashed.length || this.crashRecoveries >= maxCrashRecoveries) return [];
    this.crashRecoveries++;
    for (const k of crashed) { this.log(`${k}: reload after worker crash (${this.crashRecoveries}/${maxCrashRecoveries})`); this.scheduler.reset(k); }
    this.apply(this.scheduler.housekeeping(now, null));
    return crashed;
  }

  private onMessage(m: FromRegional) {
    const now = this.o.clock();
    if (m.type === "loaded") { this.loadMs[m.kind] = m.ms; this.scheduler.loaded(m.kind, true); return; }
    if (m.type === "load-error") {
      if (this.delegateOf[m.kind] === "GPU") { this.switchDelegate(m.kind, "CPU", `GPU load failed (${m.message}): CPU fallback`); this.probe[m.kind].settled = true; return; }
      this.scheduler.loaded(m.kind, false, m.message); return;
    }
    if (m.type === "unloaded") return;
    const p = this.pending.get(m.id);
    if (!p) return; // timed out already
    this.pending.delete(m.id);
    if (m.type === "error") {
      if (this.delegateOf[m.kind] === "GPU" && /context|webgl|gpu|lost/i.test(m.message)) { this.switchDelegate(m.kind, "CPU", `GPU error (${m.message}): CPU fallback`); this.probe[m.kind].settled = true; this.prof?.count(`${m.kind}.gpuFallback`); return; }
      this.scheduler.result(m.kind, now, false, undefined, m.message); this.prof?.count(`${m.kind}.errors`); return;
    }
    this.autoDelegate(m.kind, m.inferMs);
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
      this.hands = { t: p.t, hands, mirrored: false };
      if (p.track) this.adaptTrackedHands(hands.length, now);
    } else {
      const r = m.perImage[0]?.face;
      const roi = p.rois[0];
      this.face = { t: p.t, image: r ? unpack(r.image).map((q) => (roi ? extended.cropToFrame(q, roi, p.W, p.H) : q)) : null, matrix: r?.matrix ?? null };
    }
    this.pump(m.kind, now);
  }

  /** Which hand strategy fits this frame (see handStrategy). Exported behaviour is unit-tested. */
  chooseHandStrategy(pose: PoseFrame | null, W: number, H: number): "track" | "crops" | "skip" {
    const fore = (w: number, e: number) => { const a = pose?.image[w], b = pose?.image[e]; return a && b && (a.visibility ?? 1) >= 0.5 && (b.visibility ?? 1) >= 0.5 ? Math.hypot((a.x - b.x) * W, (a.y - b.y) * H) : 0; };
    const f = Math.max(fore(15, 13), fore(16, 14));
    // Phase 7: a hand the pose says is below the graph's size rule (~0.9 forearm < 0.8 x 40 px) would be suppressed
    // anyway: skip the inference instead of spending the CPU (the dance clip: 70% of core fps before this rule).
    // Only a CREDIBLE body predicts size: in close-ups the pose model reports small spurious bodies (same test as the
    // graph's reach check: both shoulders clear and >= 8% of the frame height apart).
    const ls = pose?.image[11], rs = pose?.image[12];
    const credible = !!ls && !!rs && (ls.visibility ?? 1) >= 0.8 && (rs.visibility ?? 1) >= 0.8 && Math.hypot((ls.x - rs.x) * W, (ls.y - rs.y) * H) >= 0.08 * H;
    if (credible && f && 0.9 * f < 32) return "skip";
    if (this.scheduler.mode === "hands") return "track";
    if (!f) return "track"; // no forearm visible: no crop anchor, a close-up is likely
    // A hand is ~0.9 forearm lengths; the full-frame palm detector needs it at >= ~12% of the frame's long side.
    return (0.9 * f) / Math.max(W, H) >= 0.12 ? "track" : "crops";
  }
  private adaptTrackedHands(n: number, now: number) {
    if (n === 1) { if (this.oneHandSince === -Infinity) this.oneHandSince = now; } else this.oneHandSince = -Infinity;
    if (n === 0) { if (this.noHandSince === -Infinity) this.noHandSince = now; } else this.noHandSince = -Infinity;
    const pose = this.lastCtx?.pose;
    const bothWrists = !!pose && [15, 16].every((i) => (pose.image[i]?.visibility ?? 0) >= 0.8 && pose.image[i]!.x > 0 && pose.image[i]!.x < 1 && pose.image[i]!.y > 0 && pose.image[i]!.y < 1);
    if (this.trackHands === 2 && n === 1 && now - this.oneHandSince >= 2000 && !bothWrists) { this.trackHands = 1; this.log("hand tracker", "1 hand (one hand stable for 2 s; palm search off)"); }
    else if (this.trackHands === 1 && ((n === 0 && now - this.noHandSince >= 500) || bothWrists)) { this.trackHands = 2; this.log("hand tracker", bothWrists ? "2 hands (both wrists in view)" : "2 hands (hand lost: searching)"); }
  }
  private dispatch(kind: RegionalKind, pose: PoseFrame | null, source: CanvasImageSource, W: number, H: number, now: number) {
    let rois: (extended.Roi | null)[] = [], numHands = 2, track = false;
    let resize: { w: number; h: number } | undefined;
    if (kind === "mp-hand") {
      const strat = this.chooseHandStrategy(pose, W, H) as "track" | "crops";
      if (strat !== this.handStrategy) { this.handStrategy = strat; this.log("hand strategy", strat === "track" ? "full-frame tracker" : "crops around the wrists"); }
      if (strat === "track") {
        rois = [null]; track = true; numHands = this.trackHands;
        const sc = Math.min(1, this.o.trackMaxSide / Math.max(W, H));
        if (sc < 1) resize = { w: Math.round(W * sc), h: Math.round(H * sc) };
      } else {
        // Crops around this person's wrists; numHands stays 2 (changing it rebuilds the IMAGE graph).
        const r = pose ? (["left", "right"] as const).map((s) => extended.handRoi(pose, s, W, H)).filter((x): x is extended.Roi => !!x) : [];
        rois = r.length ? r : [null];
      }
    } else rois = [pose ? extended.faceRoi(pose, W, H) : null];
    const id = this.nextId++;
    this.pending.set(id, { kind, t: now, rois, W, H, track });
    void Promise.all(rois.map((r) => this.o.grab(source, r ?? { x: 0, y: 0, width: W, height: H }, r ? undefined : resize))).then(
      (images) => {
        const pend = this.pending.get(id);
        if (pend && this.transport) { pend.postedAt = this.o.clock(); this.prof?.add(`${kind}.grabMs`, pend.postedAt - now); this.transport.post({ type: "infer", id, kind, images, numHands, ...(track ? { track: true, ts: Math.round(now) } : {}) }, images); }
        else images.forEach((b) => b.close());
      },
      (err: unknown) => { this.pending.delete(id); this.scheduler.result(kind, this.o.clock(), false, undefined, `frame grab failed: ${String(err)}`); },
    );
  }
  /** Regional result predicted too small to use (size rules) from this frame's pose: skip, count, log once per change. */
  sizeSkip: Record<RegionalKind, boolean> = { "mp-hand": false, "mp-face": false };
  private tooSmall(kind: RegionalKind, pose: PoseFrame | null, W: number, H: number, _now: number): boolean {
    if (!this.scheduler.wanted(kind)) return false;
    let skip = false;
    if (kind === "mp-hand") skip = this.chooseHandStrategy(pose, W, H) === "skip";
    else {
      // Pose OUTER eye corners (3, 6): the same geometry as the face model's 14 px rule (face mesh 263 / 33). The eye
      // centres sit ~1.4x closer and wrongly skipped faces that pass the rule (dance clip, first comparison run).
      const a = pose?.image[3], b = pose?.image[6];
      const ls = pose?.image[11], rs = pose?.image[12];
      const credible = !!ls && !!rs && (ls.visibility ?? 1) >= 0.8 && (rs.visibility ?? 1) >= 0.8 && Math.hypot((ls.x - rs.x) * W, (ls.y - rs.y) * H) >= 0.08 * H;
      skip = credible && !!a && !!b && (a.visibility ?? 1) >= 0.5 && (b.visibility ?? 1) >= 0.5 && Math.hypot((a.x - b.x) * W, (a.y - b.y) * H) < 0.8 * 14;
    }
    if (skip !== this.sizeSkip[kind]) { this.sizeSkip[kind] = skip; this.log("regional size", `${kind}: ${skip ? "too small in this view: inference paused" : "large enough: inference resumed"}`); }
    if (skip) this.prof?.count(`${kind}.skip.tooSmall`);
    return skip;
  }
  /** Reload a model on another delegate (keeps the scheduler state "loading" until the worker answers). */
  private switchDelegate(kind: RegionalKind, to: "CPU" | "GPU", why: string) {
    this.delegateOf[kind] = to;
    this.log("delegate", `${kind}: ${why}`);
    for (const [id, p] of this.pending) if (p.kind === kind) this.pending.delete(id);
    const st = this.scheduler.status[kind];
    st.inFlight = false; st.state = "loading";
    this.transport?.post({ type: "unload", kind });
    this.worker().post({ type: "load", kind, base: this.o.base, delegate: to });
  }
  /** Auto delegate: measure 12 GPU inferences; keep GPU if median <= 40 ms, else measure CPU and keep the faster. */
  private autoDelegate(kind: RegionalKind, inferMs: number) {
    const pr = this.probe[kind];
    if (pr.settled) return;
    const d = this.delegateOf[kind];
    (d === "GPU" ? pr.gpu : pr.cpu).push(inferMs);
    const med = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1]!;
    if (d === "GPU" && pr.gpu.length >= 12) {
      if (med(pr.gpu) <= 40) { pr.settled = true; this.log("delegate", `${kind}: GPU kept (median ${Math.round(med(pr.gpu))} ms)`); }
      else this.switchDelegate(kind, "CPU", `GPU median ${Math.round(med(pr.gpu))} ms: measuring CPU`);
    } else if (d === "CPU" && pr.cpu.length >= 12) {
      pr.settled = true;
      if (pr.gpu.length && med(pr.gpu) < med(pr.cpu)) this.switchDelegate(kind, "GPU", `GPU ${Math.round(med(pr.gpu))} ms beats CPU ${Math.round(med(pr.cpu))} ms`);
      else this.log("delegate", `${kind}: CPU kept (CPU ${Math.round(med(pr.cpu))} ms${pr.gpu.length ? ` vs GPU ${Math.round(med(pr.gpu))} ms` : ""})`);
    }
  }
  /** Pipelining: when a result returns, send the next request right away if the scheduler allows (latest frame). */
  private pump(kind: RegionalKind, now: number) {
    const c = this.lastCtx;
    if (!c || this.tooSmall(kind, c.pose, c.W, c.H, now)) return;
    const d = this.scheduler.decide(kind, now, this.frameTimeFor(kind, c.pose, now), this.o.heapMB());
    if (d.dispatch) { this.prof?.count(`${kind}.pipelined`); this.dispatch(kind, c.pose, c.source, c.W, c.H, now); return; }
    // Too early: dispatch exactly when the minimum interval allows, instead of waiting for the next camera frame.
    if (d.why === "interval" && !this.pumpTimer[kind]) {
      const wait = Math.max(1, this.scheduler.status[kind].lastDispatch + this.scheduler.interval(kind) - now);
      const t = setTimeout(() => { this.pumpTimer[kind] = null; this.pump(kind, this.o.clock()); }, wait);
      (t as { unref?: () => void }).unref?.(); // never keeps a Node test process alive
      this.pumpTimer[kind] = t;
    }
  }
  private pumpTimer: Record<RegionalKind, ReturnType<typeof setTimeout> | null> = { "mp-hand": null, "mp-face": null };
  /** Freshness reference: the pose's time when a crop is positioned from it; "now" for full-frame tracking. */
  private frameTimeFor(kind: RegionalKind, pose: PoseFrame | null, now: number) { return kind === "mp-hand" && this.handStrategy === "track" ? now : pose?.t ?? now; }

  /** Call once per primary frame (after the primary result). Never blocks; returns the fused snapshot. */
  onPrimaryFrame(pose: PoseFrame | null, source: CanvasImageSource | null, W: number, H: number, now = performance.now(), primaryInferMs?: number): extended.GraphSnapshot {
    if (primaryInferMs !== undefined) this.scheduler.primaryInference(primaryInferMs);
    if (source && W > 0 && H > 0) this.lastCtx = { pose, source, W, H };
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
        if (this.tooSmall(kind, pose, W, H, now)) continue;
        const d = this.scheduler.decide(kind, now, this.frameTimeFor(kind, pose, now), this.o.heapMB());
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
      return { kind: k, delegate: this.delegateOf[k], state: s.state, ...(s.reason ? { reason: s.reason } : {}), loadMs: this.loadMs[k] ?? null, dispatches: s.dispatches, results: s.results, failures: s.failures, timeouts: s.timeouts, skippedStale: s.skippedStale,
        inferMedMs: median(s.inferMs), intervalMs: this.scheduler.wanted(k) ? this.scheduler.interval(k) : null, lastResultAgeMs: Number.isFinite(s.lastResult) ? now - s.lastResult : null };
    });
  }
  end() { for (const k of ["mp-hand", "mp-face"] as const) { const t = this.pumpTimer[k]; if (t) clearTimeout(t); this.pumpTimer[k] = null; } this.lastCtx = null; this.transport?.terminate(); this.transport = null; this.pending.clear(); this.hands = null; this.face = null; this.handsBySide = {}; for (const k of ["mp-hand", "mp-face"] as const) if (this.scheduler.status[k].state !== "disabled") this.scheduler.status[k].state = "unloaded"; }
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
