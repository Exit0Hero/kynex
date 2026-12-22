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
  frames: { start: number; drawn: number; inferMs: number; capture: number | null; captureSource: string | null; pose: boolean; pf?: number[] | null }[];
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
