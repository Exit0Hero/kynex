/**
 * Reads one camera diagnostics run (artifacts/web/src/lib/camera-diag.ts; on a test device with
 * localStorage "kynex-camera-diag" = "1", export it from DevTools with
 * `copy(JSON.stringify(window.__kynexDiag.runs.at(-1)))`). Gives latency and availability figures measured in the
 * browser, and the raw model frames for offline replay. Browser timings are proxies: they do not include the camera's own
 * exposure and read-out delay, so they are not physical end-to-end latency.
 */
import { unpackDiagFrame } from "../../lib/motion-experimental/src/replay.ts";
import type { PoseFrame } from "../../lib/motion-experimental/src/types.ts";
import { median, p95 } from "./stats.ts";

export interface DiagRunJson {
  engine: string;
  switches?: Record<string, boolean> | null;
  ua: string;
  videoSize: [number, number] | null;
  videoFrames?: [number, number | null, number][];
  frames: { overlayPainted?: boolean; onFrameMs?: number; start: number; drawn: number; inferMs: number; capture: number | null; captureSource: string | null; pose: boolean; pf?: number[] | null }[];
  events: { t: number; kind: string; value: unknown }[];
  longTasks?: [number, number][];
}

export interface DiagSummary {
  engine: string;
  switches: Record<string, boolean> | null;
  ua: string;
  resolution: string;
  backend: string;
  durationS: number;
  processedFps: number;
  poseFps: number;
  inferMs: { median: number; p95: number };
  processingMs: { median: number; p95: number };
  captureToRenderMs: { median: number; p95: number; n: number; source: string } | null;
  interruptions: { count: number; totalS: number };
  longTasksOver50ms: number;
}

const GAP_MS = 500;

export function summariseDiag(run: DiagRunJson): DiagSummary {
  const fr = run.frames;
  const dur = fr.length > 1 ? (fr.at(-1)!.drawn - fr[0]!.start) / 1000 : 0;
  const withPose = fr.filter((f) => f.pose);
  // Browser receiveTime is a different clock event. Pooling it with captureTime
  // makes the camera look faster on devices that omit sensor timestamps.
  const cap = fr.filter((f) => f.captureSource === "captureTime" && typeof f.capture === "number" &&
    Number.isFinite(f.capture) && f.capture >= 0 && f.capture <= f.start && Number.isFinite(f.drawn) && f.drawn >= f.start);
  let count = 0, total = 0;
  for (let i = 1; i < withPose.length; i++) {
    const g = withPose[i]!.start - withPose[i - 1]!.start;
    if (g > GAP_MS) { count++; total += g / 1000; }
  }
  const backend = run.events.filter((e) => e.kind === "delegate").map((e) => String(e.value)).at(-1) ?? "unknown";
  return {
    engine: run.engine,
    switches: run.switches ?? null,
    ua: run.ua,
    resolution: run.videoSize ? `${run.videoSize[0]}x${run.videoSize[1]}` : "unknown",
    backend,
    durationS: dur,
    processedFps: dur ? fr.length / dur : 0,
    poseFps: dur ? withPose.length / dur : 0,
    inferMs: { median: median(fr.map((f) => f.inferMs)), p95: p95(fr.map((f) => f.inferMs)) },
    processingMs: { median: median(fr.map((f) => f.drawn - f.start)), p95: p95(fr.map((f) => f.drawn - f.start)) },
    captureToRenderMs: cap.length
      ? { median: median(cap.map((f) => f.drawn - f.capture!)), p95: p95(cap.map((f) => f.drawn - f.capture!)), n: cap.length, source: [...new Set(cap.map((f) => f.captureSource))].join("+") }
      : null,
    interruptions: { count, totalS: total },
    longTasksOver50ms: run.longTasks?.length ?? 0,
  };
}

/** Model frames in order (null = no pose), for runPipeline(..., { placement: true }). Needs MR5 `pf` frames. */
export function diagFrames(run: DiagRunJson): (PoseFrame | null)[] {
  return run.frames.map((f) => (f.pf ? unpackDiagFrame(f.pf) : null));
}

/**
 * Camera presentation, model work, accepted patients and canvas updates have different rates.
 * A received frame or a withheld overlay is never evidence of a visible capture-to-canvas latency.
 * The screen compositor, exposure and readout are outside this measurement.
 */
export function phoneTiming(run: DiagRunJson) {
  const fr = run.frames;
  const first = fr.at(0)?.start, last = fr.at(-1)?.drawn;
  if (first == null || last == null || !Number.isFinite(last - first) || last <= first || fr.length < 2) return null;
  const seconds = (last - first) / 1000;
  const measured = fr.filter(f => Number.isFinite(f.inferMs) && f.inferMs > 0);
  const painted = measured.filter(f => f.overlayPainted === true);
  const paintKnown = measured.length > 0 && measured.every(f => typeof f.overlayPainted === "boolean");
  const video = (run.videoFrames ?? []).filter(v => v[0] >= first && v[0] <= last);
  const frameSpan = video.length > 1 ? video.at(-1)![2] - video[0]![2] : 0;
  const videoSpan = video.length > 1 ? video.at(-1)![0] - video[0]![0] : 0;
  const stats = (values: number[]) => {
    const xs = values.filter(x => Number.isFinite(x) && x >= 0);
    return xs.length ? { n: xs.length, median: median(xs), p95: p95(xs) } : null;
  };
  const delays = (frames: typeof fr) => stats(frames.flatMap(f =>
    f.captureSource === "captureTime" && f.capture !== null && f.capture >= 0 &&
    f.capture <= f.start && f.start <= f.drawn ? [f.drawn - f.capture] : []));
  return {
    seconds,
    videoPresentedFps: frameSpan > 0 && videoSpan > 0 ? 1000 * frameSpan / videoSpan : null,
    modelCompletionsFps: measured.length / seconds,
    acceptedPoseFps: measured.filter(f => f.pose).length / seconds,
    skeletonPaintFps: paintKnown ? painted.length / seconds : null,
    completions: measured.length,
    paintings: paintKnown ? painted.length : null,
    captureToCallbackEndMs: delays(measured),
    paintedCaptureToCallbackEndMs: paintKnown ? delays(painted) : null,
    inferenceMs: stats(measured.map(f => f.inferMs)),
    onFrameMs: stats(measured.map(f => f.onFrameMs ?? NaN)),
    backendChanges: run.events.filter(e => e.kind === "delegate").map(e => e.value),
    failedWorkers: run.events.filter(e => e.kind === "worker-failed").length,
    asyncQuality: run.switches?.asyncQuality ?? null,
    legIdentity: run.switches?.displayLegIdentity ?? null,
  };
}
