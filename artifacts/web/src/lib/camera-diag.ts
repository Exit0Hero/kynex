/**
 * Phase 2 measurement (CAMERA_ROADMAP.md, M1-M5). Off unless localStorage["kynex-camera-diag"] === "1" (test use only).
 * Records each processed camera frame in memory; nothing is shown on screen or sent anywhere. Read it from the page
 * (DevTools): window.__kynexDiag.runs. Each camera start begins a new run.
 */
import { perfLightAsync, smallPicture } from "./perf.ts";
import type { Consensus } from "./multi-model.ts";
import type { MovementEvidence } from "./movement-evidence.ts";
import type { CycleSnapshot } from "./motion-cycle.ts";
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
  /**
   * MR5 (Phase 3): the whole raw model output, so the session can be replayed through smoother and tracker:
   * [t, aspect, then 33 x (x, y, z, visibility, presence or -1) image, then 33 x (x, y, z, visibility) world], 4 decimals.
   */
  pf?: number[] | null;
  /** MR5: the tracker after this frame: [status, progress of the first side (null if none), reps recorded so far]. */
  trk?: [string, number | null, number] | null;
  /** Fix 2.2: model presence per KEYS landmark (null where the model gives none). */
  presence?: (number | null)[] | null;
  /** Stage timings (ms): pose smoothing (both smoothers), then counting + feedback + drawing (onFrame). */
  smoothMs?: number;
  onFrameMs?: number;
  /** Capture time of the newest camera frame the video element had presented when drawing finished. */
  shownCapture?: number | null;
  presentedFrames?: number | null;
  /** Optional research observations; no images. */
  consensus?: Consensus | null;
  movementEvidence?: MovementEvidence | null;
  cycle?: CycleSnapshot | null;
}

interface DiagRun {
  engine: string;
  startedAt: number;
  running: number | null;
  ua: string;
  videoSize: [number, number] | null;
  frames: DiagFrame[];
  events: { t: number; kind: string; value: unknown }[];
  /** Every camera frame the video element presented (requestVideoFrameCallback): [now, captureTime, presentedFrames]. */
  videoFrames: [number, number | null, number][];
  /** Every animation-frame tick of the camera loop (render opportunities). */
  ticks: number[];
  /** Main-thread tasks over 50 ms: [start, duration]. */
  longTasks: [number, number][];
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
  const run: DiagRun = { engine, startedAt: performance.now(), running: null, ua: navigator.userAgent, videoSize: null, frames: [], events: [], videoFrames: [], ticks: [], longTasks: [] };
  store().runs.push(run);
  try {
    longTaskObserver?.disconnect();
    longTaskObserver = new PerformanceObserver((list) => {
      for (const e of list.getEntries()) if (run.longTasks.length < MAX_FRAMES) run.longTasks.push([e.startTime, e.duration]);
    });
    longTaskObserver.observe({ type: "longtask", buffered: false });
  } catch {
    /* long-task timing not available in this browser */
  }
}

let longTaskObserver: PerformanceObserver | null = null;

export function diagTick(t: number) {
  if (!diagOn) return;
  const r = current();
  if (r && r.ticks.length < MAX_FRAMES * 3) r.ticks.push(t);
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
  const meta = { mediaTime: -1, capture: null as number | null, source: null as DiagFrame["captureSource"], presented: null as number | null };
  if (!diagOn || !("requestVideoFrameCallback" in video)) return meta;
  const owner = current();
  const cb = (_now: number, m: VideoFrameCallbackMetadata) => {
    if (!alive()) return;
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
    meta.presented = m.presentedFrames;
    const r = owner;
    if (r && r.videoFrames.length < MAX_FRAMES * 2) r.videoFrames.push([_now, meta.capture, m.presentedFrames]);
    if (alive()) video.requestVideoFrameCallback(cb);
  };
  video.requestVideoFrameCallback(cb);
  return meta;
}

const pick = (pts: { x: number; y: number }[] | undefined) => (pts ? KEYS.flatMap((k) => [pts[k]?.x ?? NaN, pts[k]?.y ?? NaN]) : null);

let pendingTrk: DiagFrame["trk"] = null;
/** MR5: the tracker's state for the frame being processed (attached to that frame by diagFrame). */
export function diagTrack(status: string, progress: number | null, reps: number) {
  if (diagOn) pendingTrk = [status, progress === null ? null : Math.round(progress * 1000) / 1000, reps];
}

const r4 = (v: number | undefined) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v * 10000) / 10000 : 0);
function packFrame(p: FullFrame | null | undefined): number[] | null {
  if (!p) return null;
  const out = [r4(p.t), r4(p.aspect)];
  for (const q of p.image) out.push(r4(q.x), r4(q.y), r4(q.z), r4(q.visibility), typeof q.presence === "number" ? r4(q.presence) : -1);
  for (const q of p.world) out.push(r4(q.x), r4(q.y), r4(q.z), r4(q.visibility));
  return out;
}
type FullPoint = { x: number; y: number; z: number; visibility?: number; presence?: number };
type FullFrame = { t: number; aspect?: number; image: FullPoint[]; world: FullPoint[] };

export function diagFrame(f: {
  /** MR5: the raw model output (before smoothing). */
  full?: FullFrame | null;
  start: number;
  inferMs: number;
  capture: number | null;
  captureSource: DiagFrame["captureSource"];
  raw?: { x: number; y: number; presence?: number }[];
  drawn?: { x: number; y: number }[];
  video: HTMLVideoElement;
  smoothMs?: number;
  onFrameMs?: number;
  shownCapture?: number | null;
  presentedFrames?: number | null;
  consensus?: Consensus | null;
  movementEvidence?: MovementEvidence | null;
  cycle?: CycleSnapshot | null;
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
    pf: packFrame(f.full),
    trk: pendingTrk,
    presence: f.raw ? KEYS.map((k) => (typeof f.raw![k]?.presence === "number" ? Math.round(f.raw![k]!.presence! * 100) / 100 : null)) : null,
    smoothMs: f.smoothMs,
    onFrameMs: f.onFrameMs,
    shownCapture: f.shownCapture,
    presentedFrames: f.presentedFrames,
    consensus: f.consensus,
    movementEvidence: f.movementEvidence,
    cycle: f.cycle,
  });
  pendingTrk = null;
}

/** Camera settings worth comparing between sessions; device and group ids are deliberately left out. */
const SETTING_KEYS = ["width", "height", "frameRate", "aspectRatio", "facingMode", "resizeMode", "zoom", "exposureMode", "exposureTime", "exposureCompensation", "iso", "whiteBalanceMode", "colorTemperature", "focusMode", "brightness", "contrast"] as const;

/**
 * Final sprint, Section 3 (diagnostics only): the camera track's actual settings at start and every 5 s ("camera" events;
 * phones lower the frame rate and lengthen exposure in dim light), and the picture's mean brightness once a second from a
 * 32 x 24 copy ("luma" events, 0-255). Lets session-to-session landmark noise be compared with frame rate and lighting.
 * Nothing runs unless diagnostics are on.
 */
export function diagCamera(track: MediaStreamTrack | undefined, video: HTMLVideoElement, alive: () => boolean): void {
  if (!diagOn || !track) return;
  const settings = () => {
    const s = (track.getSettings?.() ?? {}) as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const k of SETTING_KEYS) if (s[k] !== undefined) out[k] = s[k];
    return out;
  };
  diagEvent("camera", settings());
  try {
    const c = (track.getCapabilities?.() ?? {}) as Record<string, unknown>;
    const caps: Record<string, unknown> = {};
    for (const k of SETTING_KEYS) if (c[k] !== undefined && k !== "facingMode") caps[k] = c[k];
    diagEvent("camera-caps", caps);
  } catch { /* unsupported browser */ }
  let canvas: HTMLCanvasElement | null = null;
  let n = 0;
  const timer = setInterval(() => {
    if (!alive() || track.readyState === "ended") return clearInterval(timer);
    n++;
    if (n % 5 === 0) diagEvent("camera", settings());
    const luma = (px: Uint8ClampedArray) => {
      let sum = 0;
      for (let i = 0; i < px.length; i += 4) sum += 0.299 * px[i]! + 0.587 * px[i + 1]! + 0.114 * px[i + 2]!;
      diagEvent("luma", Math.round((sum / (px.length / 4)) * 10) / 10);
    };
    try {
      canvas ??= Object.assign(document.createElement("canvas"), { width: 32, height: 24 });
      if (perfLightAsync) { void smallPicture(video, canvas).then(px => { if (px && alive() && track.readyState !== "ended") luma(px); }); return; }
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx || video.readyState < 2) return;
      ctx.drawImage(video, 0, 0, 32, 24);
      luma(ctx.getImageData(0, 0, 32, 24).data);
    } catch {
      /* the picture can't be read (e.g. not ready): skip this second */
    }
  }, 1000);
}
