/** Experimental live camera, never called from patient exercise sessions. */
import { orchestration, type models } from "@kynex/motion-experimental";
import { createAdapters } from "./adapters.ts";
import { prepareRecordedCapture } from "./capture-readiness.ts";
import { pumpLiveFrames, type LiveFrame } from "./live-capture.ts";

export type LivePhase = "camera" | "models" | "preflight" | "running" | "stopping";
export type LiveView = "front" | "side" | "unknown";
export interface LiveOptions { exerciseId: string; view: LiveView; durationMs: number }
export interface LiveCallbacks {
  phase(phase: LivePhase): void;
  frame(frame: orchestration.OrchestratedFrame, stats: orchestration.OrchestratorStats): void;
  ready(ms: number, models: string[]): void;
  /** P0: model readiness whenever it changes (e.g. an optional model could not start or was switched off). */
  models?(status: orchestration.ModelStatus[]): void;
}
const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));
const aborted = (signal: AbortSignal) => { if (signal.aborted) throw new DOMException("Stopped", "AbortError"); };

/** An async worker may never answer. Terminate on timeout; also clean up late init completion.
 * A synchronous GPU call blocking the browser thread cannot be interrupted by this timer. */
function guardedAdapters(): models.ModelAdapter[] {
  return createAdapters().map(a => {
    let failed = false;
    const release = () => Promise.resolve().then(() => a.dispose()).catch(() => {});
    async function guarded<T>(label: string, ms: number, fn: () => Promise<T>): Promise<T> {
      if (failed) throw Error(a.descriptor.id + " is no longer available");
      let timer: ReturnType<typeof setTimeout> | undefined;
      const task = Promise.resolve().then(fn);
      // Handle a late completion after a timed-out init/inference; never let it revive the adapter.
      void task.then(() => { if (failed) void release(); }, () => {});
      try {
        return await Promise.race([task, new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            failed = true; void release(); reject(Error(a.descriptor.id + " " + label + " timed out"));
          }, ms);
        })]);
      } catch (error) { failed = true; void release(); throw error; }
      finally { if (timer !== undefined) clearTimeout(timer); }
    }
    return {
      descriptor: a.descriptor,
      init: () => guarded("initialization", 30000, () => a.init()),
      infer: input => guarded("inference", 15000, () => a.infer(input)),
      dispose: async () => { await Promise.race([release(), sleep(5000)]); },
    };
  });
}

export async function runLiveOrchestration(video: HTMLVideoElement, opts: LiveOptions, signal: AbortSignal, callbacks: LiveCallbacks): Promise<orchestration.OrchestratorStats> {
  if (!Number.isFinite(opts.durationMs) || opts.durationMs < 1000 || opts.durationMs > 60000) throw Error("Live test duration must be 1–60 seconds");
  let stream: MediaStream | null = null, recording = false, lastMediaTime = -1;
  const stopCamera = () => {
    for (const track of stream?.getTracks() ?? []) track.stop();
    if (stream && video.srcObject === stream) { video.pause(); video.srcObject = null; }
  };
  signal.addEventListener("abort", stopCamera, { once: true });
  let orch: orchestration.Orchestrator | undefined;
  const phase = (p: LivePhase) => { if (!signal.aborted) callbacks.phase(p); };
  async function capture(frameId: number, t: number): Promise<LiveFrame<ImageBitmap> | null> {
    if (signal.aborted || video.readyState < 2 || !video.videoWidth || !video.videoHeight || video.currentTime === lastMediaTime) return null;
    lastMediaTime = video.currentTime;
    const k = Math.min(1, 960 / Math.max(video.videoWidth, video.videoHeight));
    const image = k < 1 ? await createImageBitmap(video, { resizeWidth: Math.round(video.videoWidth * k), resizeHeight: Math.round(video.videoHeight * k), resizeQuality: "high" }) : await createImageBitmap(video);
    return { frameId, t, image, width: image.width, height: image.height };
  }
  try {
    aborted(signal);
    phase("camera");
    if (!navigator.mediaDevices?.getUserMedia) throw Error("Camera requires a supported browser and secure context");
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: "user", width: { ideal: 960 }, height: { ideal: 540 } } });
    aborted(signal);
    video.srcObject = stream;
    video.muted = true; video.playsInline = true;
    await video.play();
    aborted(signal);
    const start = performance.now();
    phase("models");
    const o = new orchestration.Orchestrator(guardedAdapters(), { budgetMs: 150, onFrame: f => {
      if (recording && !signal.aborted) callbacks.frame(f, { ...o.stats });
    } });
    orch = o; o.setView(opts.view);
    await o.setExercise(opts.exerciseId);
    aborted(signal);
    let lastStatus = "";
    const reportModels = () => {
      const s = o.modelStatus(), key = JSON.stringify(s);
      if (key !== lastStatus && !signal.aborted) { lastStatus = key; callbacks.models?.(s); }
    };
    reportModels();
    phase("preflight");
    let first: LiveFrame<ImageBitmap> | null = null;
    const deadline = performance.now() + 5000;
    while (!first && performance.now() < deadline) {
      aborted(signal);
      first = await capture(0, performance.now());
      if (!first) await sleep(60);
    }
    if (!first) throw Error("Camera did not provide a usable frame");
    try {
      aborted(signal);
      await prepareRecordedCapture(o, opts.exerciseId, first, image => createImageBitmap(image as ImageBitmap));
    } finally { first.image.close(); }
    aborted(signal);
    callbacks.ready(performance.now() - start, [...o.warmupMs.keys()]);
    phase("running"); recording = true;
    await pumpLiveFrames<ImageBitmap>({
      now: () => performance.now(), sleep,
      capture: (id, t) => {
        // P0: only the primary model can stop the test; optional models are switched off and reported.
        if (o.stats.primaryErrors) throw Error("The body-tracking model failed; stop and restart the test");
        reportModels();
        if (stream?.getVideoTracks().every(track => track.readyState === "ended")) throw Error("Camera disconnected");
        return capture(id, t);
      },
      submit: f => o.submit(f), release: image => image.close(),
    }, signal, opts.durationMs, 1000 / 7.5);
    stopCamera();
    phase("stopping");
    if (!signal.aborted) await o.flush();
    recording = false;
    reportModels();
    if (o.stats.primaryErrors && !signal.aborted) throw Error("The body-tracking model failed; results are incomplete");
    return { ...o.stats };
  } finally {
    recording = false; stopCamera(); signal.removeEventListener("abort", stopCamera);
    if (orch) await orch.stop();
  }
}
