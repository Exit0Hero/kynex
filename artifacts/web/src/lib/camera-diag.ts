/**
 * Phase 2 measurement (CAMERA_ROADMAP.md, M1-M5). Off unless localStorage["kynex-camera-diag"] === "1" (test use only).
 * Records each processed camera frame in memory; nothing is shown on screen or sent anywhere. Read it from the page
 * (DevTools): window.__kynexDiag.runs. Each camera start begins a new run.
 */
const KEYS = [0, 11, 12, 15, 16, 23, 24, 25, 26, 27, 28] as const; // nose, shoulders, wrists, hips, knees, ankles

export interface DiagFrame {
  /** performance.now() when processing started, after drawing finished. */
  start: number;
  drawn: number;
  inferMs: number;
  /** Camera capture time of this frame (performance.now() clock), and which metadata field it came from. */
  capture: number | null;
  captureSource: "captureTime" | "receiveTime" | null;
  pose: boolean;
  /** [x, y] per KEYS landmark, normalised image coordinates: raw model output and the smoothed (drawn) values. */
  raw: number[] | null;
  drawnPts: number[] | null;
}

interface DiagRun {
  engine: string;
  startedAt: number;
  running: number | null;
  ua: string;
  videoSize: [number, number] | null;
  frames: DiagFrame[];
  events: { t: number; kind: string; value: unknown }[];
}

const MAX_FRAMES = 20000;

export const diagOn = (() => {
  try {
    return localStorage.getItem("kynex-camera-diag") === "1";
  } catch {
    return false;
  }
})();

type W = Window & { __kynexDiag?: { runs: DiagRun[] } };
const store = (): { runs: DiagRun[] } => ((window as W).__kynexDiag ??= { runs: [] });
const current = () => store().runs.at(-1);

export function diagStart(engine: string) {
  if (!diagOn) return;
  store().runs.push({ engine, startedAt: performance.now(), running: null, ua: navigator.userAgent, videoSize: null, frames: [], events: [] });
}

export function diagEvent(kind: string, value: unknown) {
  if (!diagOn) return;
  const r = current();
  if (!r) return;
  if (kind === "running") r.running = performance.now();
  r.events.push({ t: performance.now(), kind, value });
}

/** Latest camera frame metadata, kept up to date with requestVideoFrameCallback where the browser has it. */
export function watchVideoFrames(video: HTMLVideoElement, alive: () => boolean) {
  const meta = { mediaTime: -1, capture: null as number | null, source: null as DiagFrame["captureSource"] };
  if (!diagOn || !("requestVideoFrameCallback" in video)) return meta;
  const cb = (_now: number, m: VideoFrameCallbackMetadata) => {
    meta.mediaTime = m.mediaTime;
    if (typeof m.captureTime === "number") {
      meta.capture = m.captureTime;
      meta.source = "captureTime";
    } else if (typeof m.receiveTime === "number") {
      meta.capture = m.receiveTime;
      meta.source = "receiveTime";
    } else {
      meta.capture = null;
      meta.source = null;
    }
    if (alive()) video.requestVideoFrameCallback(cb);
  };
  video.requestVideoFrameCallback(cb);
  return meta;
}

const pick = (pts: { x: number; y: number }[] | undefined) => (pts ? KEYS.flatMap((k) => [pts[k]?.x ?? NaN, pts[k]?.y ?? NaN]) : null);

export function diagFrame(f: {
  start: number;
  inferMs: number;
  capture: number | null;
  captureSource: DiagFrame["captureSource"];
  raw?: { x: number; y: number }[];
  drawn?: { x: number; y: number }[];
  video: HTMLVideoElement;
}) {
  if (!diagOn) return;
  const r = current();
  if (!r || r.frames.length >= MAX_FRAMES) return;
  r.videoSize ??= [f.video.videoWidth, f.video.videoHeight];
  r.frames.push({
    start: f.start,
    drawn: performance.now(),
    inferMs: f.inferMs,
    capture: f.capture,
    captureSource: f.captureSource,
    pose: !!f.raw,
    raw: pick(f.raw),
    drawnPts: pick(f.drawn),
  });
}
