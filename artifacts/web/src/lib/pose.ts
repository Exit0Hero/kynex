import type { PoseLandmarker } from "@mediapipe/tasks-vision";
import { PoseSmoother, PoseSubjectGuard, SKELETON, type PlacementBox, type PoseFrame } from "@kynex/motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { perfCapture640, perfSwitches } from "./perf.ts";
import { diagCamera, diagEvent, diagFrame, diagOn, diagStart, diagTick, watchVideoFrames } from "./camera-diag.ts";
import { discardPoseWorker, poseWorker, releasePoseWorkerSoon, type PoseWorker } from "./pose-worker.ts";
import { drawAnatomyOverlay } from "./anatomy-overlay.ts";
import { RegionalLive, drawRegional, regionalConsensus, regionalMovementEvidence, regionalAnatomy, regionalCycle } from "./regional-live.ts";
import { CameraFrameWatch, resetDisplayBetween, canDrawExperimentalPoint, type DisplayStamp } from "./camera-health.ts";
import { drawCoachJoints } from "./coach-overlay.ts";
import { measurementFrame } from "./measurement-frame.ts";

/* ------------------------------ Pose model ------------------------------ */

let landmarker: Promise<PoseLandmarker> | null = null;
let delegate: "GPU" | "CPU" | null = null;

/**
 * Loads Google's MediaPipe pose model once. Everything is served by Kynex itself
 * (/mediapipe/wasm, /models), and camera video is analysed on the device: it is never uploaded.
 */
function loadLandmarker(): Promise<PoseLandmarker> {
  landmarker ??= (async () => {
    const { FilesetResolver, PoseLandmarker } = await import("@mediapipe/tasks-vision");
    const fileset = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
    const make = (delegate: "GPU" | "CPU") =>
      PoseLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: "/models/pose_landmarker_full.task", delegate },
        runningMode: "VIDEO",
        numPoses: 2,
        minPoseDetectionConfidence: 0.5,
        minPosePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
    try {
      const m = await make("GPU");
      delegate = "GPU";
      return m;
    } catch {
      delegate = "CPU";
      return await make("CPU"); // older phones without usable graphics acceleration
    }
  })();
  const pending = landmarker;
  pending.catch(() => { if (landmarker === pending) landmarker = null; });
  return pending;
}

let lastTs = 0;

function detect(model: PoseLandmarker, video: HTMLVideoElement, t: number, subject: PoseSubjectGuard, source?: HTMLCanvasElement): PoseFrame | null {
  const ts = Math.max(performance.now(), lastTs + 1); // MediaPipe needs strictly increasing times
  lastTs = ts;
  let frame: PoseFrame | null = null;
  const aspect = video.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : 16 / 9;
  model.detectForVideo(source ?? video, ts, (res) => {
    const candidates: PoseFrame[] = [];
    for (let i = 0; i < res.landmarks.length; i++) {
      const image = res.landmarks[i], world = res.worldLandmarks[i];
      if (!image || !world) continue;
      candidates.push({
        t, aspect,
        image: image.map((p) => ({ x: p.x, y: p.y, z: p.z, visibility: p.visibility, presence: p.presence })),
        world: world.map((p) => ({ x: p.x, y: p.y, z: p.z, visibility: p.visibility })),
      });
    }
    frame = subject.select(candidates);
  });
  return frame;
}

/* ------------------------------ Camera loop ----------------------------- */

export type CameraStatus = "idle" | "loading" | "running" | "error";

/** Camera -> pose model -> smoothing -> onFrame, about 30 times a second. */
/** `display`, when the engine has a DisplaySmoother, is the pose to DRAW; `frame` is the one to evaluate. */
export function useCamera(
  onFrame: (frame: PoseFrame | null, display?: PoseFrame | null, raw?: PoseFrame | null) => void,
  engine?: {
    PoseSmoother: typeof PoseSmoother;
    DisplaySmoother?: (new () => { apply(f: PoseFrame): PoseFrame; reset(): void }) | null;
    /** Fix 2.4: run the model once per new camera frame (requestVideoFrameCallback) instead of on every screen refresh. */
    perCameraFrame?: boolean;
    /** Fix 2.5: run the model in a Web Worker (GPU, else CPU), falling back to the main thread. */
    workerInference?: boolean;
    choice?: string;
  },
  regionalExercise: string | null = null,
) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [status, setStatus] = useState<CameraStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const onFrameRef = useRef(onFrame);
  const stream = useRef<MediaStream | null>(null);
  const raf = useRef<number | null>(null);
  const vfc = useRef<{ video: HTMLVideoElement; handle: number } | null>(null);
  const smoother = useRef(new (engine?.PoseSmoother ?? PoseSmoother)());
  const displaySmoother = useRef(engine?.DisplaySmoother ? new engine.DisplaySmoother() : null);
  /** Each start gets a number; a start that has been overtaken (stopped, or started again) quietly gives up. */
  const run = useRef(0);
  const monitorCleanup = useRef<(() => void) | null>(null);
  const regional = useRef<RegionalLive | null>(null);
  const regionExercise = useRef(regionalExercise);
  useEffect(() => { regionExercise.current = regionalExercise; regional.current?.stop(videoRef.current); regional.current = null; }, [regionalExercise]);

  useEffect(() => {
    onFrameRef.current = onFrame;
  }, [onFrame]);

  const stop = useCallback(() => {
    run.current++;
    regional.current?.stop(videoRef.current);
    regional.current = null;
    monitorCleanup.current?.();
    monitorCleanup.current = null;
    if (raf.current !== null) cancelAnimationFrame(raf.current);
    raf.current = null;
    if (vfc.current) vfc.current.video.cancelVideoFrameCallback(vfc.current.handle);
    vfc.current = null;
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    releasePoseWorkerSoon();
    setStatus("idle");
  }, []);

  useEffect(() => stop, [stop]);

  const start = useCallback(
    async (facingMode: "user" | "environment") => {
      stop();
      const id = run.current;
      diagStart(engine?.choice ?? "original");
      setError(null);
      setStatus("loading");
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error("This browser can't use the camera. Open Kynex in Chrome, Edge or Safari.");
        }
        // Resolve the model before opening the camera: a failed module or model download
        // must not leave a permission request or an unowned camera stream running.
        // Fix 2.5 (experimental): the model runs in a worker where the device allows it; otherwise on this thread.
        let worker: PoseWorker | null = engine?.workerInference ? await poseWorker() : null;
        let model: PoseLandmarker | null = worker ? null : await loadLandmarker();
        if (id !== run.current || !videoRef.current) return;
        const media = await navigator.mediaDevices.getUserMedia({
            // 4:3 uses the whole sensor (16:9 crops the top and bottom off), so more of the body fits (approved 3 Dec).
            video: { facingMode, aspectRatio: { ideal: 4 / 3 }, width: { ideal: perfCapture640 ? 640 : 1280 }, height: { ideal: perfCapture640 ? 480 : 960 }, frameRate: { ideal: 30 } },
            audio: false,
        });
        if (id !== run.current || !videoRef.current) {
          media.getTracks().forEach((t) => t.stop());
          return;
        }
        stream.current = media;
        diagEvent("stream", null);
        diagEvent("perf-switches", perfSwitches());
        await widestZoom(media);
        if (id !== run.current) return;
        if (!videoRef.current) { stop(); return; }
        const video = videoRef.current;
        video.srcObject = media;
        video.muted = true;
        video.playsInline = true;
        await video.play();
        if (id !== run.current) return;
        smoother.current.reset();
        displaySmoother.current?.reset();
        setStatus("running");
        diagEvent("running", null);
        diagEvent("delegate", worker ? worker.backend : delegate);
        diagCamera(media.getVideoTracks()[0], video, () => id === run.current);
        const meta = watchVideoFrames(video, () => id === run.current);
        type Source = "captureTime" | "receiveTime" | null;
        const experimental = engine?.choice === "experimental";
        let previousDisplay: DisplayStamp | null = null;
        const subject = new PoseSubjectGuard();
        /** Smoothing -> onFrame (counting, feedback, drawing) for one model result; the same for every inference path. */
        const deliver = (raw: PoseFrame | null, t0: number, inferMs: number, capture: number | null, captureSource: Source) => {
          const ts = performance.now();
          const base = raw ? smoother.current.apply(raw) : null;
          const consensus=experimental&&raw?regionalConsensus(video,raw.t):null;
          const smoothed=experimental&&raw&&base?measurementFrame(raw,base,consensus):base;
          // Preserve the evaluation filter. Reset only the drawn pose after a genuine time/geometry discontinuity.
          if (experimental && !raw) { displaySmoother.current?.reset(); previousDisplay = null; }
          if (experimental && raw && displaySmoother.current) {
            if (resetDisplayBetween(previousDisplay, raw)) displaySmoother.current.reset();
            previousDisplay = { t: raw.t, aspect: raw.aspect };
          }
          const display = raw && displaySmoother.current ? displaySmoother.current.apply(raw) : null;
          const t1 = performance.now();
          onFrameRef.current(smoothed, display, raw); // evaluates `smoothed`, draws `display ?? smoothed`
          if(experimental) regional.current?.observePrimary(t0,performance.now()-t0);
          if (diagOn) {
            diagFrame({
              full: raw, start: t0, inferMs, capture, captureSource, raw: raw?.image, drawn: (display ?? smoothed)?.image, video,
              smoothMs: t1 - ts, onFrameMs: performance.now() - t1, shownCapture: meta.capture, presentedFrames: meta.presented,
              consensus: experimental && raw ? regionalConsensus(video, raw.t) : null,
              movementEvidence: experimental && raw ? regionalMovementEvidence(video, raw.t) : null,
              cycle: experimental && raw ? regionalCycle(video, raw.t) : null,
            });
          }
        };
        const fail = (e: unknown) => {
          if (id !== run.current) return;
          stop();
          setError(e instanceof Error ? `Camera tracking stopped: ${e.message}` : "Camera tracking stopped. Please try again.");
          setStatus("error");
        };
        // Detect a dead stream separately from an empty pose; do not auto-restart and lose a patient's progress.
        const watch = experimental ? new CameraFrameWatch(performance.now(), document.visibilityState === "visible") : null;
        if (watch) {
          const track = media.getVideoTracks()[0];
          const onVisibility = () => watch.visibility(performance.now(), document.visibilityState === "visible");
          const onEnded = () => fail(new Error("Camera disconnected. Use the manual option or finish this session."));
          const timer = window.setInterval(() => {
            if (id !== run.current) return;
            onVisibility();
            if (watch.stalled(performance.now())) fail(new Error("Camera stopped supplying frames. Use the manual option or finish this session."));
          }, 500);
          track?.addEventListener("ended", onEnded);
          document.addEventListener("visibilitychange", onVisibility);
          monitorCleanup.current = () => {
            window.clearInterval(timer);
            track?.removeEventListener("ended", onEnded);
            document.removeEventListener("visibilitychange", onVisibility);
          };
          if (!track || track.readyState === "ended") { onEnded(); return; }
        }
        /** Model on this thread -> deliver. False if tracking had to stop. */
        const process = (capture: number | null, captureSource: Source): boolean => {
          try {
            if (!model) return true; // still loading after a worker failure: skip this frame
            const t0 = performance.now();
            const activeRegion = experimental ? regionExercise.current : null;
            let source: HTMLCanvasElement | null = null;
            if (activeRegion) {
              try { regional.current ??= new RegionalLive(activeRegion.startsWith("neck-") || activeRegion === "chin-tuck" || activeRegion === "shoulder-shrug", activeRegion); source = regional.current.capture(video, t0); }
              catch { regional.current?.stop(video); regional.current = null; }
            }
            const raw = detect(model, video, t0, subject, source ?? undefined);
            const inferMs = performance.now() - t0;
            if (activeRegion && regional.current) {
              try { regional.current.publish(video, raw, activeRegion, source); }
              catch { regional.current.stop(video); regional.current = null; }
            }
            deliver(raw, t0, inferMs, capture, captureSource);
            return true;
          } catch (e) {
            fail(e);
            return false;
          }
        };
        if ((worker || engine?.perCameraFrame) && "requestVideoFrameCallback" in video) {
          // Never send a live video image using an older queued frame's metadata. Wait for the next actual callback.
          // Worker remains opt-in; the main-thread path is unchanged.
          const send = (w: PoseWorker, capture: number | null, source: Source) => {
            const t0 = performance.now();
            const activeRegion = experimental ? regionExercise.current : null;
            let frozen: HTMLCanvasElement | null = null;
            let specialist: RegionalLive | null = null;
            if (activeRegion) {
              try { regional.current ??= new RegionalLive(activeRegion.startsWith("neck-") || activeRegion === "chin-tuck" || activeRegion === "shoulder-shrug", activeRegion); specialist = regional.current; frozen = specialist.capture(video, t0); }
              catch { regional.current?.stop(video); regional.current = null; specialist = null; }
            }
            w.infer(video, t0, frozen ?? undefined).then(
              ({ candidates, inferMs }) => {
                if (id !== run.current || worker !== w) return; // camera stopped or switched meanwhile: stale result
                try {
                  const raw = subject.select(candidates);
                  if (activeRegion && specialist && specialist === regional.current) {
                    try { specialist.publish(video, raw, activeRegion, frozen); }
                    catch { specialist.stop(video); regional.current = null; }
                  }
                  deliver(raw, t0, inferMs, capture, source);
                } catch (e) {
                  fail(e);
                  return;
                }
              },
              (err: unknown) => {
                if (worker !== w) return;
                // W7: carry on with the model on this thread; the session is not interrupted.
                worker = null;
                discardPoseWorker(w);
                if (id !== run.current) return;
                diagEvent("worker-failed", err instanceof Error ? err.message : String(err));
                try { if (activeRegion && specialist && specialist === regional.current) specialist.publish(video, null, activeRegion, null); deliver(null, t0, 0, capture, source); } catch (e) { fail(e); return; }
                void loadLandmarker().then(
                  (mdl) => {
                    if (id !== run.current) return;
                    model = mdl;
                    diagEvent("delegate", delegate);
                  },
                  (e2: unknown) => {
                    if (id === run.current) fail(e2);
                  },
                );
              },
            );
          };
          const onVideoFrame = (_now: number, m: VideoFrameCallbackMetadata) => {
            if (id !== run.current) return;
            watch?.frame(performance.now());
            if (diagOn) diagTick(performance.now());
            const capture = typeof m.captureTime === "number" ? m.captureTime : typeof m.receiveTime === "number" ? m.receiveTime : null;
            const source = typeof m.captureTime === "number" ? "captureTime" : typeof m.receiveTime === "number" ? "receiveTime" : null;
            const w = worker;
            if (w) {
              if (w.busy) {
                if (diagOn) diagEvent("stale", null);
              } else send(w, capture, source);
            } else if (!process(capture, source)) return;
            if (id !== run.current) return;
            vfc.current = { video, handle: video.requestVideoFrameCallback(onVideoFrame) };
          };
          vfc.current = { video, handle: video.requestVideoFrameCallback(onVideoFrame) };
          diagEvent("scheduling", "camera-frame");
        } else {
          // Browsers without requestVideoFrameCallback (and the original engine): check every screen refresh.
          let lastVideoTime = -1;
          const tick = () => {
            if (id !== run.current) return;
            if (diagOn) diagTick(performance.now());
            if (video.readyState >= 2 && video.currentTime !== lastVideoTime) {
              lastVideoTime = video.currentTime;
              watch?.frame(performance.now());
              if (!process(meta.capture, meta.source)) return;
            }
            if (id === run.current) raf.current = requestAnimationFrame(tick);
          };
          raf.current = requestAnimationFrame(tick);
          diagEvent("scheduling", "screen-refresh");
        }
      } catch (e) {
        if (id !== run.current) return; // overtaken by a newer start or a stop: not an error
        stop();
        setError(
          e instanceof DOMException && e.name === "NotAllowedError"
            ? "Camera permission was refused. Allow the camera for this site in the browser settings, then try again."
            : e instanceof Error
              ? e.message
              : "Couldn't start the camera.",
        );
        setStatus("error");
      }
    },
    [stop],
  );

  return { videoRef, status, error, start, stop };
}

/* ------------------------------- Drawing -------------------------------- */

const COLOURS = {
  good: "rgba(47,158,115,0.95)",
  fault: "rgba(242,129,46,0.95)",
  idle: "rgba(255,255,255,0.85)",
};

/**
 * Draws the body outline over the video. `focus` = the joints this exercise measures,
 * drawn thicker. The canvas covers the video box; the video uses object-contain.
 */
export function drawPose(
  canvas: HTMLCanvasElement,
  video: HTMLVideoElement,
  frame: PoseFrame | null,
  o: { mirror: boolean; focus: number[]; state: keyof typeof COLOURS; anatomyDiagnostic?: boolean; experimentalPoints?: boolean; coachStyle?: boolean; raw?: PoseFrame | null; box?: { rect: PlacementBox; state: "wait" | "in" | "out" } },
) {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.round(rect.width * dpr);
  const h = Math.round(rect.height * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, w, h);
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh || !w || !h) return;
  const scale = Math.min(w / vw, h / vh);
  const dw = vw * scale;
  const dh = vh * scale;
  const ox = (w - dw) / 2;
  const oy = (h - dh) / 2;
  // The box the whole body must be inside: dashed white while waiting, green when in place, red when out.
  if (o.box) {
    const b = o.box.rect;
    const x0 = ox + (o.mirror ? 1 - b.x1 : b.x0) * dw;
    const y0 = oy + b.y0 * dh;
    const bw = (b.x1 - b.x0) * dw;
    const bh = (b.y1 - b.y0) * dh;
    ctx.save();
    ctx.lineWidth = o.coachStyle ? Math.max(1.5, dw / 300) : Math.max(4, dw / 110);
    ctx.strokeStyle = o.box.state === "in" ? (o.coachStyle ? "rgba(61,220,132,0.45)" : "rgba(61,220,132,0.95)") : o.box.state === "out" ? "rgba(255,174,76,0.95)" : "rgba(255,255,255,0.8)";
    if (o.box.state === "wait") ctx.setLineDash([ctx.lineWidth * 3, ctx.lineWidth * 2]);
    ctx.beginPath();
    ctx.roundRect(x0, y0, bw, bh, Math.max(12, dw / 30));
    ctx.stroke();
    ctx.restore();
  }
  if (!frame) return;
  if (o.anatomyDiagnostic) {
    try { if(drawRegional(ctx, video, w, h, vw, vh, o.mirror))return; } catch { /* research overlay must not interrupt a session */ }
    drawAnatomyOverlay(ctx, frame, w, h, vw, vh, o.mirror);
    return;
  }
  if (o.coachStyle) {
    ctx.save();
    try {
      ctx.beginPath();ctx.rect(ox,oy,dw,dh);ctx.clip();
      drawCoachJoints(ctx,frame.image,o.raw?.image ?? [],p=>({x:ox+(o.mirror?1-p.x:p.x)*dw,y:oy+p.y*dh}),dw,o.state,o.focus,null,o.raw ? regionalAnatomy(video,o.raw.t) : null);
    } finally {ctx.restore();}
    return;
  }
  const at = (i: number) => {
    const p = frame.image[i];
    if (!p || (p.visibility ?? 1) < 0.3 || (o.experimentalPoints && !canDrawExperimentalPoint(p))) return null;
    return { x: ox + (o.mirror ? 1 - p.x : p.x) * dw, y: oy + p.y * dh };
  };
  const focus = new Set(o.focus);
  ctx.lineCap = "round";
  for (const [a, b] of SKELETON) {
    const pa = at(a);
    const pb = at(b);
    if (!pa || !pb) continue;
    const strong = focus.has(a) && focus.has(b);
    ctx.strokeStyle = strong ? COLOURS[o.state] : "rgba(255,255,255,0.5)";
    ctx.lineWidth = strong ? Math.max(4, dw / 160) : Math.max(2, dw / 320);
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.stroke();
  }
  for (let i = 11; i < frame.image.length; i++) {
    const p = at(i);
    if (!p) continue;
    const strong = focus.has(i);
    ctx.fillStyle = strong ? COLOURS[o.state] : "rgba(255,255,255,0.9)";
    ctx.beginPath();
    ctx.arc(p.x, p.y, strong ? Math.max(5, dw / 130) : Math.max(3, dw / 260), 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Zoom the camera all the way out where the phone allows it (widest view); ignored elsewhere. */
async function widestZoom(media: MediaStream): Promise<void> {
  const track = media.getVideoTracks()[0];
  const caps = track?.getCapabilities?.() as (MediaTrackCapabilities & { zoom?: { min: number; max: number } }) | undefined;
  if (!track || !caps?.zoom || typeof caps.zoom.min !== "number") return;
  try {
    await track.applyConstraints({ advanced: [{ zoom: caps.zoom.min } as MediaTrackConstraintSet] });
  } catch {
    // Some phones refuse; the default view is fine.
  }
}
