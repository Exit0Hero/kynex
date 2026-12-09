/**
 * DEVELOPMENT-ONLY live harness (Vite dev server only; not in the production build). Mounts the app's real useCamera
 * pipeline (camera -> MediaPipe worker -> guards -> secondary verification -> smoothing) on whatever camera the browser
 * provides; for automated runs, headless Chrome's fake camera plays a development video (bench/live/run.mjs).
 * ?sw=<switch overrides JSON>&ms=<run length>&exercise=<id>. Results: window.__harness.
 */
import { createRoot } from "react-dom/client";
import { useEffect, useRef } from "react";
import * as experimental from "@kynex/motion-experimental";
import { useCamera } from "../src/lib/pose.ts";
import { resolveSwitches, savedOverrides } from "../src/lib/camera-switches.ts";

const q = new URLSearchParams(location.search);
const ms = Number(q.get("ms") ?? 30000);
const def = experimental.getExercise(q.get("exercise") ?? "squat")!;
const focus = [...new Set(def.required("left").concat(def.required("right")))];
const switches = resolveSwitches("experimental", savedOverrides());
type H = { done?: boolean; frames: number; withPose: number; diag?: unknown; switches: unknown; error?: string | null };
const h: H = { frames: 0, withPose: 0, switches };
(window as unknown as { __harness: H }).__harness = h;

function App() {
  const engine = useRef({ PoseSmoother: experimental.PoseSmoother, DisplaySmoother: switches.displaySmoothing ? experimental.DisplaySmoother : null, choice: "experimental", switches, perCameraFrame: switches.cameraFrameScheduling, workerInference: switches.workerInference }).current;
  const cam = useCamera((f) => { h.frames++; if (f) h.withPose++; }, engine as never, [], focus);
  h.error = cam.error; // latest render's value (the timer below sees a stale closure)
  // Remote control for long-session runs (bench/live/long.mjs): start / stop / status.
  (window as unknown as { __harnessCtl: unknown }).__harnessCtl = { start: () => cam.start("user"), stop: () => cam.stop(), status: cam.status, error: cam.error };
  useEffect(() => {
    void cam.start("user");
    if (ms <= 0) return; // long-session mode: the driver controls the camera
    const t = setTimeout(() => {
      cam.stop();
      setTimeout(() => { h.diag = (window as unknown as { __kynexDiag?: unknown }).__kynexDiag; h.done = true; }, 300);
    }, ms);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <video ref={cam.videoRef} muted playsInline style={{ width: 320 }} />;
}
createRoot(document.getElementById("root")!).render(<App />);
