import type { PoseLandmarker } from "@mediapipe/tasks-vision";
import { PoseSmoother, SKELETON, type PoseFrame } from "@kynex/motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { diagCamera, diagEvent, diagFrame, diagOn, diagStart, diagTick, watchVideoFrames } from "./camera-diag.ts";
import { discardPoseWorker, poseWorker, releasePoseWorkerSoon, type PoseWorker } from "./pose-worker.ts";
import { CameraContinuity, observedPoint, resetDisplay, workerFrameFresh, type Stamp } from "./camera-continuity.ts";
import { SubjectContinuity } from "./subject-continuity.ts";
import { PoseIntegrity } from "./pose-integrity.ts";

/* ------------------------------ Pose model ------------------------------ */

const landmarkers = new Map<number, Promise<PoseLandmarker>>();
let delegate: "GPU" | "CPU" | null = null;

/**
 * Loads Google's MediaPipe pose model once. Everything is served by Kynex itself
 * (/mediapipe/wasm, /models), and camera video is analysed on the device: it is never uploaded.
 */
function loadLandmarker(numPoses: 1 | 2): Promise<PoseLandmarker> {
  const existing = landmarkers.get(numPoses);
  if (existing) return existing;
  const pending = (async () => {
    const { FilesetResolver, PoseLandmarker } = await import("@mediapipe/tasks-vision");
    const fileset = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
    const make = (delegate: "GPU" | "CPU") =>
      PoseLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: "/models/pose_landmarker_full.task", delegate },
        runningMode: "VIDEO",
        numPoses,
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
  landmarkers.set(numPoses, pending);
  pending.catch(() => { if (landmarkers.get(numPoses) === pending) landmarkers.delete(numPoses); });
  return pending;
}

let lastTs = 0;

function detect(model: PoseLandmarker, video: HTMLVideoElement, t: number): PoseFrame[] {
  const ts = Math.max(performance.now(), lastTs + 1); // MediaPipe needs strictly increasing times
  lastTs = ts;
  const frames: PoseFrame[] = [];
  const aspect = video.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : 16 / 9;
  model.detectForVideo(video, ts, (res) => {
    for (let i = 0; i < res.landmarks.length; i++) {
      const image = res.landmarks[i] ?? [];
      const world = res.worldLandmarks[i] ?? [];
      frames.push({ t, aspect,
        image: image.map((p) => ({ x: p.x, y: p.y, z: p.z, visibility: p.visibility, presence: p.presence })),
        world: world.map((p) => ({ x: p.x, y: p.y, z: p.z, visibility: p.visibility })),
      });
    }
  });
  return frames;
}

/* ------------------------------ Camera loop ----------------------------- */

export type CameraStatus = "idle" | "loading" | "running" | "error";

/** Camera -> pose model -> smoothing -> onFrame, about 30 times a second. */
/** `display`, when the engine has a DisplaySmoother, is the pose to DRAW; `frame` is the one to evaluate. `native` is the selected person's pose as the model gave it, before the integrity check and smoothing (read-only evidence for the camera-intelligence summaries; null when nobody was selected). */
export function useCamera(
  onFrame: (frame: PoseFrame | null, display?: PoseFrame | null, raw?: PoseFrame | null, native?: PoseFrame | null) => void,
  engine?: {
    PoseSmoother: typeof PoseSmoother;
    DisplaySmoother?: (new () => { apply(f: PoseFrame): PoseFrame; reset(): void }) | null;
    /** Fix 2.4: run the model once per new camera frame (requestVideoFrameCallback) instead of on every screen refresh. */
    perCameraFrame?: boolean;
    /** Fix 2.5: run the model in a Web Worker (GPU, else CPU), falling back to the main thread. */
    workerInference?: boolean;
    choice?: string;
  },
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

  useEffect(() => {
    onFrameRef.current = onFrame;
  }, [onFrame]);

  const stop = useCallback(() => {
    run.current++;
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
        const experimental = engine?.choice === "experimental";
        const numPoses = experimental ? 2 : 1;
        // The person lock keeps the patient when someone walks past behind them, and finds them again after they leave and come back.
        const subject = experimental ? new SubjectContinuity({ multiple: "continuity" }) : null;
        const integrity = experimental ? new PoseIntegrity() : null;
        let worker: PoseWorker | null = experimental && engine?.workerInference ? await poseWorker() : null;
        let model: PoseLandmarker | null = worker ? null : await loadLandmarker(numPoses);
        if (id !== run.current || !videoRef.current) return;
        const media = await navigator.mediaDevices.getUserMedia({
            // 4:3 uses the whole sensor (16:9 crops the top and bottom off), so more of the body fits (approved 3 Dec).
            video: { facingMode, aspectRatio: { ideal: 4 / 3 }, width: { ideal: 1280 }, height: { ideal: 960 }, frameRate: { ideal: 30 } },
            audio: false,
        });
        if (id !== run.current || !videoRef.current) {
          media.getTracks().forEach((t) => t.stop());
          return;
        }
        stream.current = media;
        diagEvent("stream", null);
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
        let previousDisplay: Stamp | null = null;
        let previousMeasurement: Stamp | null = null;
        let lastSubjectState: string | null = null;
        let pendingReacquired = false; // mark the next delivered frame: the tracker then needs a fresh placement
        const selectSubject = (candidates: PoseFrame[]): PoseFrame | null => {
          if (!subject) {
            const first = candidates[0];
            return first && first.image.length && first.world.length ? first : null;
          }
          const selected = subject.select(candidates);
          if (selected && subject.needsReadiness) pendingReacquired = true; // re-acquired, or recovered after a gap of a second or more
          const state = selected ? (candidates.length > 1 ? `accepted:${subject.lastDecision}` : "accepted") : candidates.length > 1 ? `withheld:${subject.lastDecision}` : candidates.length === 0 ? "missing" : "withheld";
          if (diagOn && state !== lastSubjectState) diagEvent("subject-state", state);
          lastSubjectState = state;
          return selected;
        };
        /** Smoothing -> onFrame (counting, feedback, drawing) for one model result; the same for every inference path. */
        const deliver = (raw: PoseFrame | null, t0: number, inferMs: number, capture: number | null, captureSource: Source) => {
          const ts = performance.now();
          const checked = raw && integrity ? integrity.apply(raw) : raw;
          if (experimental && checked) {
            if (resetDisplay(previousMeasurement, checked)) smoother.current.reset();
            previousMeasurement = { t: checked.t, aspect: checked.aspect };
            if (diagOn && checked !== raw) diagEvent("anatomical-outlier", checked.image.flatMap((p,i) => p.visibility === 0 && raw?.image[i]?.visibility !== 0 ? [i] : []));
          }
          const smoothed = checked ? smoother.current.apply(checked) : null;
          // Display only: do not blend coordinates from before a dropout or geometry change.
          if (experimental) {
            if (!raw || pendingReacquired || resetDisplay(previousDisplay, raw)) displaySmoother.current?.reset();
            previousDisplay = raw ? { t: raw.t, aspect: raw.aspect } : null;
          }
          const display = checked && displaySmoother.current ? displaySmoother.current.apply(checked) : null;
          const t1 = performance.now();
          if (smoothed && pendingReacquired) { (smoothed as PoseFrame & { reacquired?: boolean }).reacquired = true; pendingReacquired = false; }
          onFrameRef.current(smoothed, display, checked, raw); // evaluates `smoothed`, draws `display ?? smoothed`
          if (diagOn) {
            diagFrame({
              full: raw, start: t0, inferMs, capture, captureSource, raw: raw?.image, drawn: (display ?? smoothed)?.image, video,
              smoothMs: t1 - ts, onFrameMs: performance.now() - t1, shownCapture: meta.capture, presentedFrames: meta.presented,
            });
          }
        };
        const fail = (e: unknown) => {
          if (id !== run.current) return;
          stop();
          setError(e instanceof Error ? `Camera tracking stopped: ${e.message}` : "Camera tracking stopped. Please try again.");
          setStatus("error");
        };
        const watch = experimental ? new CameraContinuity(performance.now(), document.visibilityState === "visible") : null;
        if (watch) {
          const track = media.getVideoTracks()[0];
          const onVisibility = () => watch.visibility(performance.now(), document.visibilityState === "visible");
          const onEnded = () => fail(new Error("Camera disconnected. Use manual counting or finish the exercise."));
          const timer = window.setInterval(() => {
            if (id !== run.current) return;
            onVisibility();
            if (watch.stalled(performance.now())) fail(new Error("Camera stopped supplying frames. Use manual counting or finish the exercise."));
          }, 500);
          track?.addEventListener("ended", onEnded);
          document.addEventListener("visibilitychange", onVisibility);
          monitorCleanup.current = () => {
            clearInterval(timer);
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
            const candidates = detect(model, video, t0);
            const raw = selectSubject(candidates);
            deliver(raw, t0, performance.now() - t0, capture, captureSource);
            return true;
          } catch (e) {
            fail(e);
            return false;
          }
        };
        if ((worker || engine?.perCameraFrame) && "requestVideoFrameCallback" in video) {
          // Never pair a current video image with metadata from a previously queued callback.
          const send = (w: PoseWorker, capture: number | null, source: Source) => {
            const t0 = performance.now();
            const aspect = video.videoHeight > 0 ? video.videoWidth / video.videoHeight : 0;
            w.infer(video, t0).then(
              ({ frames, inferMs }) => {
                if (id !== run.current || worker !== w) return; // camera stopped or switched meanwhile: stale result
                try {
                  const currentAspect = video.videoHeight > 0 ? video.videoWidth / video.videoHeight : 0;
                  const fresh = workerFrameFresh(t0, performance.now(), aspect, currentAspect);
                  if (!fresh) diagEvent("worker-stale-result", null);
                  const candidates = fresh ? frames : [];
                  const raw = selectSubject(candidates);
                  deliver(raw, t0, inferMs, capture, source);
                } catch (e) {
                  fail(e);
                  return;
                }

              },
              (err: unknown) => {
                if (id !== run.current || worker !== w) return;
                // W7: carry on with the model on this thread; the session is not interrupted.
                worker = null;
                discardPoseWorker(w);
                diagEvent("worker-failed", err instanceof Error ? err.message : String(err));
                selectSubject([]);
                try { deliver(null, t0, 0, capture, source); } catch (e) { fail(e); return; }
                void loadLandmarker(numPoses).then(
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
              if (w.busy) { if (diagOn) diagEvent("stale", null); }
              else send(w, capture, source);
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
 * Whether the camera picture should fill its space (sides trimmed from view) or be shown whole.
 * It fills only when both are upright, as on a phone. A wide webcam, or a wide screen, shows the
 * whole picture, so nothing is cut off. Tracking always uses the whole picture either way.
 */
export const fillsScreen = (boxWidth: number, boxHeight: number, videoWidth: number, videoHeight: number): boolean =>
  boxHeight > boxWidth && videoHeight > videoWidth;

/**
 * Draws the body outline over the video. `focus` = the joints this exercise measures,
 * drawn thicker. The canvas covers the video element; `fill` must match the video's fit
 * (true: object-cover, false: object-contain).
 */
export function drawPose(
  canvas: HTMLCanvasElement,
  video: HTMLVideoElement,
  frame: PoseFrame | null,
  o: { mirror: boolean; focus: number[]; state: keyof typeof COLOURS; raw?: PoseFrame | null; observedOnly?: boolean; fill?: boolean },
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
  const scale = (o.fill ? Math.max : Math.min)(w / vw, h / vh);
  const dw = vw * scale;
  const dh = vh * scale;
  const ox = (w - dw) / 2;
  const oy = (h - dh) / 2;
  if (!frame) return;
  const at = (i: number) => {
    const p = frame.image[i];
    if (!p || (p.visibility ?? 1) < 0.3) return null;
    if (o.observedOnly && (!observedPoint(p) || !observedPoint(o.raw?.image[i]))) return null;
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

/* ------------------------- Where it is going wrong ----------------------- */

const WRONG_LINE = "rgba(232,52,44,0.42)";
const WRONG_GLOW = "rgba(232,52,44,0.95)";

/** Reddens the part of the body between the given joints, on a canvas already in picture coordinates. */
function paintWrong(ctx: CanvasRenderingContext2D, at: (i: number) => { x: number; y: number } | null, joints: number[], size: number) {
  const wanted = new Set(joints);
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.shadowColor = WRONG_GLOW;
  ctx.shadowBlur = size / 14;
  ctx.strokeStyle = WRONG_LINE;
  ctx.lineWidth = size / 12;
  ctx.beginPath();
  for (const [a, b] of SKELETON) {
    if (!wanted.has(a) || !wanted.has(b)) continue;
    const pa = at(a);
    const pb = at(b);
    if (!pa || !pb) continue;
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
  }
  ctx.stroke();
  ctx.shadowBlur = 0;
  for (const i of wanted) {
    const p = at(i);
    if (!p) continue;
    const r = size / 14;
    const soft = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
    soft.addColorStop(0, "rgba(232,52,44,0.45)");
    soft.addColorStop(1, "rgba(232,52,44,0)");
    ctx.fillStyle = soft;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * The patient camera's only drawing: the part of the body that is going wrong, reddish, over the whole picture
 * (object-contain). No tracking lines or dots. With no joints it just clears.
 */
export function drawHighlight(canvas: HTMLCanvasElement, video: HTMLVideoElement, frame: PoseFrame | null, o: { mirror: boolean; joints: number[] }) {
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
  if (!frame || !o.joints.length || !vw || !vh || !w || !h) return;
  const scale = Math.min(w / vw, h / vh);
  const dw = vw * scale;
  const dh = vh * scale;
  const at = (i: number) => {
    const p = frame.image[i];
    if (!p || (p.visibility ?? 1) < 0.3) return null;
    return { x: (w - dw) / 2 + (o.mirror ? 1 - p.x : p.x) * dw, y: (h - dh) / 2 + p.y * dh };
  };
  paintWrong(ctx, at, o.joints, Math.min(dw, dh));
}

/** A small square picture of the part that is going wrong, for the card. Stays on this phone. */
export function snapHighlight(video: HTMLVideoElement, frame: PoseFrame, joints: number[], mirror: boolean): string | null {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  const points = joints.map((i) => frame.image[i]).filter((p) => p && (p.visibility ?? 1) >= 0.3) as { x: number; y: number }[];
  if (!vw || !vh || !points.length) return null;
  const xs = points.map((p) => p.x * vw);
  const ys = points.map((p) => p.y * vh);
  const side = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), vh * 0.18) * 1.35;
  const left = (Math.max(...xs) + Math.min(...xs)) / 2 - side / 2;
  const top = (Math.max(...ys) + Math.min(...ys)) / 2 - side / 2;
  const out = document.createElement("canvas");
  out.width = out.height = 160;
  const ctx = out.getContext("2d");
  if (!ctx) return null;
  if (mirror) {
    ctx.translate(160, 0);
    ctx.scale(-1, 1);
  }
  const k = 160 / side;
  ctx.drawImage(video, -left * k, -top * k, vw * k, vh * k);
  paintWrong(ctx, (i) => {
    const p = frame.image[i];
    return p && (p.visibility ?? 1) >= 0.3 ? { x: (p.x * vw - left) * k, y: (p.y * vh - top) * k } : null;
  }, joints, 160 * 1.6);
  return out.toDataURL("image/jpeg", 0.8);
}
