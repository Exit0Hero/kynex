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
  /** Canvas work actually submitted. Unknown on older exports and consumers without an overlay. */
  overlayPainted?: boolean;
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
  /** Frame clock (frame-clock.ts): the time the frame carries, its source, and the expected display time. */
  t?: number;
  clock?: string;
  presentation?: number | null;
}

interface DiagRun {
  engine: string;
  /** Per-change camera switches for this run (camera-switches.ts), or null where the caller gave none. */
  switches: Record<string, boolean> | null;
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
  /**
   * Phone motion sensor, at most ~30 a second (28 Dec 2026, camera-movement rejection research):
   * [now, gravity+acceleration x, y, z (m/s²), acceleration without gravity x, y, z, rotation rate alpha, beta, gamma
   * (deg/s)], null where the phone gives none. Absent where the browser sends no motion events (iPhone without the
   * motion permission, laptops). Recorded only with diagnostics on; used offline to tell a moved phone from body motion.
   */
  motion?: (number | null)[][];
}

const MAX_FRAMES = 20000;

// A saved switch expresses opt-in, never permission. Start closed until /me resolves.
export let diagOn = false;
let owner: string | null = null;
let epoch = 0;

type W = Window & { __kynexDiag?: { runs: DiagRun[] } };
const store = (): { runs: DiagRun[] } => ((window as W).__kynexDiag ??= { runs: [] });
const current = () => store().runs.at(-1);

/** Drop local landmark history on sign-out, account switch or lost eligibility. */
export function bindDiagnostics(account: { id: string; role: string; testAccount: boolean } | null): void {
  const allowed = account?.role === "patient" && account.testAccount === true ? account.id : null;
  let enabled = false;
  try { enabled = !!allowed && localStorage.getItem(DIAG_KEY) === "1"; } catch { /* off */ }
  if (owner === allowed && enabled === diagOn) return;
  epoch++;
  longTaskObserver?.disconnect();
  longTaskObserver = null;
  stopMotion();
  pendingTrk = null;
  if (typeof window !== "undefined") delete (window as W).__kynexDiag;
  owner = allowed;
  diagOn = enabled;
}

export function diagStart(engine: string, switches?: object | null) {
  if (!diagOn) return;
  const run: DiagRun = { engine, switches: switches ? { ...(switches as Record<string, boolean>) } : null, startedAt: performance.now(), running: null, ua: navigator.userAgent, videoSize: null, frames: [], events: [], videoFrames: [], ticks: [], longTasks: [] };
  store().runs.push(run);
  watchMotion();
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

const MOTION_GAP_MS = 30;
let motionListener: ((e: DeviceMotionEvent) => void) | null = null;
const r2 = (v: number | null | undefined) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v * 100) / 100 : null);

/** Starts recording the phone motion sensor into the current run (once per page; diagnostics only). */
function watchMotion() {
  if (motionListener || typeof window === "undefined" || typeof window.addEventListener !== "function" || !("DeviceMotionEvent" in window)) return;
  let last = -Infinity;
  motionListener = (e: DeviceMotionEvent) => {
    if (!diagOn) return;
    const r = current();
    if (!r) return;
    const now = performance.now();
    if (now - last < MOTION_GAP_MS) return;
    last = now;
    const g = e.accelerationIncludingGravity, a = e.acceleration, w = e.rotationRate;
    const row = [Math.round(now * 10) / 10, r2(g?.x), r2(g?.y), r2(g?.z), r2(a?.x), r2(a?.y), r2(a?.z), r2(w?.alpha), r2(w?.beta), r2(w?.gamma)];
    if (row.slice(1).every((v) => v === null)) return;
    const m = (r.motion ??= []);
    if (m.length < MAX_FRAMES * 2) m.push(row);
  };
  window.addEventListener("devicemotion", motionListener);
}

function stopMotion() {
  if (motionListener && typeof window !== "undefined" && typeof window.removeEventListener === "function") window.removeEventListener("devicemotion", motionListener);
  motionListener = null;
}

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
  const started = epoch;
  const cb = (_now: number, m: VideoFrameCallbackMetadata) => {
    if (started !== epoch || !alive()) return;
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
    const r = current();
    if (r && r.videoFrames.length < MAX_FRAMES * 2) r.videoFrames.push([_now, meta.source === "captureTime" ? meta.capture : null, m.presentedFrames]);
    video.requestVideoFrameCallback(cb);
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
  overlayPainted?: boolean;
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
  stamp?: { t: number; source: string; presentation: number | null };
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
    overlayPainted: f.overlayPainted,
    raw: pick(f.raw),
    drawnPts: pick(f.drawn),
    pf: packFrame(f.full),
    trk: pendingTrk,
    presence: f.raw ? KEYS.map((k) => (typeof f.raw![k]?.presence === "number" ? Math.round(f.raw![k]!.presence! * 100) / 100 : null)) : null,
    smoothMs: f.smoothMs,
    onFrameMs: f.onFrameMs,
    shownCapture: f.shownCapture,
    presentedFrames: f.presentedFrames,
    ...(f.stamp ? { t: f.stamp.t, clock: f.stamp.source, presentation: f.stamp.presentation } : {}),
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
  const started = epoch;
  let canvas: HTMLCanvasElement | null = null;
  let n = 0;
  const timer = setInterval(() => {
    if (started !== epoch || !alive() || track.readyState === "ended") return clearInterval(timer);
    n++;
    if (n % 5 === 0) diagEvent("camera", settings());
    try {
      canvas ??= Object.assign(document.createElement("canvas"), { width: 32, height: 24 });
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx || video.readyState < 2) return;
      ctx.drawImage(video, 0, 0, 32, 24);
      const px = ctx.getImageData(0, 0, 32, 24).data;
      let sum = 0;
      for (let i = 0; i < px.length; i += 4) sum += 0.299 * px[i]! + 0.587 * px[i + 1]! + 0.114 * px[i + 2]!;
      diagEvent("luma", Math.round((sum / (px.length / 4)) * 10) / 10);
    } catch {
      /* the picture can't be read (e.g. not ready): skip this second */
    }
  }, 1000);
}

/**
 * Opt-in patient-camera diagnostics (owner request, 24 Dec 2026): a test account turns this on from a link
 * (`?camdiag=1`, off with `?camdiag=0`), then saves the runs as a file on the phone. Nothing is uploaded; the file holds
 * pose points (no picture) and stays on the device until the tester shares it.
 */
export const DIAG_KEY = "kynex-camera-diag";
export function setDiag(on: boolean): void {
  if (!on) bindDiagnostics(null);
  try { if (on) localStorage.setItem(DIAG_KEY, "1"); else localStorage.removeItem(DIAG_KEY); } catch { /* storage refused */ }
}
export const diagRunCount = (): number => (diagOn ? store().runs.length : 0);

/** Download every run of this page as gzip JSON (bench/src/diag.ts reads each run). */
export async function diagDownload(label: string): Promise<boolean> {
  if (!diagOn || !store().runs.length) return false;
  const started = epoch;
  const body = JSON.stringify({ format: "kynex-camera-diag-runs/1", exportedAt: new Date().toISOString(), appBuild: typeof __KYNEX_APP_BUILD__ === "string" ? __KYNEX_APP_BUILD__ : "unknown", label, runs: store().runs });
  let blob = new Blob([body], { type: "application/json" });
  let ext = "json";
  try {
    if (typeof CompressionStream !== "undefined") {
      blob = await new Response(blob.stream().pipeThrough(new CompressionStream("gzip"))).blob();
      ext = "json.gz";
    }
  } catch { /* keep plain JSON */ }
  if (started !== epoch) return false;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `kynex-camera-diag-${label.replace(/[^a-z0-9-]/gi, "-")}-${new Date().toISOString().replace(/[:.]/g, "-")}.${ext}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  return true;
}
