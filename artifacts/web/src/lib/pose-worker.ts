import type { PoseFrame, Point3 } from "@kynex/motion";
import type { FromWorker, ToWorker } from "./pose.worker.ts";

/**
 * Fix 2.5: main-thread side of the pose worker. One shared worker (the model loads once per page). At most one frame is
 * in flight: while `busy`, the caller keeps only the newest camera frame (one slot) and sends it when free; nothing else queues and no frame is analysed twice.
 * Start-up order: GPU worker, then CPU worker, then null (the caller keeps the main-thread model).
 * Off by default (owner's decision, 7 Dec 2026: the worker did not pass W4-W6 on the phone; CAMERA_ROADMAP.md). Test
 * switch (test accounts' devices only, never needed by patients): localStorage "kynex-pose-worker" =
 * "on" | "fail-init" | "fail-after:<frames>"; anything else (or nothing) keeps the model on the main thread.
 */
export type WorkerBackend = "worker-gpu" | "worker-cpu";

const FIRST_FRAME_TIMEOUT_MS = 15000; // the first run compiles GPU programs
const FRAME_TIMEOUT_MS = 2000; // W7: fall back within 2 s
const INIT_TIMEOUT_MS = 20000;

function testSwitch(): string {
  try {
    return localStorage.getItem("kynex-pose-worker") ?? "";
  } catch {
    return "";
  }
}

const unpack = (a: Float32Array): Point3[] => {
  const pts: (Point3 & { presence?: number })[] = [];
  for (let i = 0; i < a.length; i += 5) {
    const presence = a[i + 4]!;
    pts.push({ x: a[i]!, y: a[i + 1]!, z: a[i + 2]!, visibility: a[i + 3]!, ...(presence >= 0 ? { presence } : {}) });
  }
  return pts;
};

export class PoseWorker {
  busy = false;
  private seq = 0;
  private lastTs = 0;
  private frames = 0;
  private waiting: { id: number; resolve: (m: FromWorker) => void; reject: (e: Error) => void; timer: number } | null = null;
  private dead: Error | null = null;

  constructor(
    private readonly worker: Worker,
    readonly backend: WorkerBackend,
  ) {
    worker.onmessage = (e: MessageEvent<FromWorker>) => {
      const m = e.data;
      const w = this.waiting;
      if (!w || !("id" in m) || m.id !== w.id) return; // a reply for a frame that was already given up on
      clearTimeout(w.timer);
      this.waiting = null;
      if (m.type === "frame-error") w.reject(new Error(m.message));
      else w.resolve(m);
    };
    worker.onerror = (e) => this.fail(new Error(e.message || "pose worker crashed"));
  }

  private fail(err: Error) {
    this.dead ??= err;
    const w = this.waiting;
    this.waiting = null;
    if (w) {
      clearTimeout(w.timer);
      w.reject(err);
    }
  }

  /** Analyses the frame the video shows now. `t` is the frame time used for smoothing (performance.now() clock). */
  async infer(video: HTMLVideoElement, t: number): Promise<{ frames: PoseFrame[]; inferMs: number }> {
    if (this.dead) throw this.dead;
    if (this.busy) throw new Error("pose worker already busy");
    const aspect = video.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : 0;
    const image = typeof VideoFrame !== "undefined" ? new VideoFrame(video, { timestamp: Math.round(t * 1000) }) : await createImageBitmap(video);
    return this.inferImage(image, t, aspect, () => (video.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : 0));
  }

  /**
   * Phase 7 v2: analyses an image grabbed earlier (the pending slot keeps the newest grabbed frame while the worker is busy).
   * Takes ownership of `image`: it is transferred to the worker or closed here. `t` is that frame's own time.
   */
  async inferImage(image: VideoFrame | ImageBitmap, t: number, aspect: number, currentAspectOf: () => number): Promise<{ frames: PoseFrame[]; inferMs: number }> {
    if (this.dead) { image.close(); throw this.dead; }
    if (this.busy) { image.close(); throw new Error("pose worker already busy"); }
    this.busy = true;
    try {
      const id = ++this.seq;
      const ts = Math.max(t, this.lastTs + 1); // MediaPipe needs strictly increasing times
      this.lastTs = ts;
      const timeout = this.frames++ === 0 ? FIRST_FRAME_TIMEOUT_MS : FRAME_TIMEOUT_MS;
      const reply = await new Promise<FromWorker>((resolve, reject) => {
        const timer = window.setTimeout(() => this.fail(new Error("pose worker did not answer in time")), timeout);
        this.waiting = { id, resolve, reject, timer };
        try {
          this.worker.postMessage({ type: "frame", id, image, ts } satisfies ToWorker, [image]);
        } catch (err) {
          image.close(); // not transferred: free it here
          clearTimeout(timer);
          this.waiting = null;
          reject(err instanceof Error ? err : new Error(String(err)));
        }
      });
      if (reply.type !== "result") throw new Error("unexpected pose worker reply");
      const currentAspect = currentAspectOf();
      const frames = aspect > 0 && currentAspect > 0 && Math.abs(currentAspect - aspect) <= .01 ? reply.poses.map(p => ({ t, aspect, image: unpack(p.image), world: unpack(p.world) })) : [];
      return { frames, inferMs: reply.inferMs };
    } finally {
      this.busy = false;
    }
  }

  terminate() {
    this.fail(new Error("pose worker stopped"));
    this.worker.terminate();
  }
}

async function startWorker(delegate: "GPU" | "CPU", sw: string, numPoses: 1 | 2): Promise<PoseWorker | null> {
  const worker = new Worker(new URL("./pose.worker.ts", import.meta.url));
  const failAfter = sw.startsWith("fail-after:") ? Number(sw.slice(11)) || 0 : null;
  const ok = await new Promise<boolean>((resolve) => {
    const timer = setTimeout(() => resolve(false), INIT_TIMEOUT_MS);
    worker.onmessage = (e: MessageEvent<FromWorker>) => {
      clearTimeout(timer);
      resolve(e.data.type === "ready");
    };
    worker.onerror = () => {
      clearTimeout(timer);
      resolve(false);
    };
    worker.postMessage({ type: "init", base: location.origin, delegate, numPoses, failInit: sw === "fail-init", failAfter } satisfies ToWorker);
  });
  if (ok) return new PoseWorker(worker, delegate === "GPU" ? "worker-gpu" : "worker-cpu");
  worker.terminate();
  return null;
}

let shared: Promise<PoseWorker | null> | null = null;
/** How many people the shared worker's model was started for (camera-switches.ts, twoPersonDetection). */
let sharedPoses: 1 | 2 | null = null;
let releaseTimer: number | null = null;

/** The shared pose worker, or null where workers can't run the model (the caller then uses the main thread). */
export function poseWorker(numPoses: 1 | 2 = 2): Promise<PoseWorker | null> {
  if (releaseTimer !== null) clearTimeout(releaseTimer);
  releaseTimer = null;
  const sw = testSwitch();
  const wanted = sw === "on" || sw.startsWith("fail-");
  if (!wanted || typeof Worker === "undefined" || !("requestVideoFrameCallback" in HTMLVideoElement.prototype)) return Promise.resolve(null);
  if (shared && sharedPoses !== numPoses) {
    // A different person count needs a differently configured model: replace the worker, never reuse it.
    const old = shared;
    shared = null;
    void old.then((w) => w?.terminate());
  }
  sharedPoses = numPoses;
  shared ??= (async () => {
    if (typeof OffscreenCanvas !== "undefined") {
      const gpu = await startWorker("GPU", sw, numPoses).catch(() => null);
      if (gpu) return gpu;
    }
    return startWorker("CPU", sw, numPoses).catch(() => null);
  })();
  const p = shared;
  void p.then((w) => {
    if (!w && shared === p) shared = null; // try again next time
  });
  return p;
}

/** After a failure: drop this worker so the next start makes a new one. */
export function discardPoseWorker(w: PoseWorker) {
  w.terminate();
  void shared?.then((cur) => {
    if (cur === w) shared = null;
  });
}

/** When no camera has used the worker for a while, free it (GPU memory). */
export function releasePoseWorkerSoon(ms = 30000) {
  if (releaseTimer !== null) clearTimeout(releaseTimer);
  releaseTimer = window.setTimeout(() => {
    releaseTimer = null;
    const p = shared;
    shared = null;
    void p?.then((w) => w?.terminate());
  }, ms);
}
