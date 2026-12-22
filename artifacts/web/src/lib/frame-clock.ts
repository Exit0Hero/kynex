/**
 * Frame clock (camera switch "captureTimestamps"). Decides the time each pose frame is stamped with, which every
 * downstream consumer uses: the smoothers' dt, PoseIntegrity and SubjectContinuity gap checks, the tracker's rep and hold
 * timing and gap rules, the form-fix replay window, the movement track and the saved rep start/end times.
 *
 * Four clocks are kept apart (all milliseconds):
 * - capture:        when the camera captured the frame (requestVideoFrameCallback captureTime, performance.now() timebase;
 *                   or receiveTime, when the frame reached the browser). Not every browser or camera gives either.
 * - media:          the frame's position on the video's media timeline (rVFC mediaTime, or video.currentTime), seconds
 *                   on its own timebase: mapped onto performance.now() with a running offset before use.
 * - presentation:   when the frame was (or will be) shown (rVFC expectedDisplayTime). Recorded only.
 * - inference:      start and end of the pose model run (performance.now()). The clock used before this change.
 *
 * Rules:
 * - Switch off: t = inference start, exactly as before.
 * - Switch on: the session locks to the best clock its FIRST frame offers (captureTime > receiveTime > media), so one
 *   session never mixes clocks with different offsets. A later frame missing that clock is stamped
 *   inference start - (running latency of the locked clock), and marked "estimated".
 * - A capture or receive time later than inference start, or more than MAX_AGE_MS before it, is implausible and treated
 *   as missing.
 * - Stamps are strictly increasing (MediaPipe requires it; the tracker and replay buffer assume it): never below the
 *   previous stamp + MIN_STEP_MS.
 */
export type ClockSource = "captureTime" | "receiveTime" | "mediaTime" | "inferenceStart" | "estimated";

export interface FrameMeta {
  captureTime?: number;
  receiveTime?: number;
  /** Seconds, media timeline. */
  mediaTime?: number;
  expectedDisplayTime?: number;
  presentedFrames?: number;
}

export interface FrameStamp {
  /** The time the pose frame carries. */
  t: number;
  source: ClockSource;
  capture: number | null;
  presentation: number | null;
  inferenceStart: number;
  presentedFrames?: number;
}

export const MAX_AGE_MS = 1000;
export const MIN_STEP_MS = 0.5;
/** Weight of each new latency sample in the running estimate used for missing stamps. */
const LATENCY_EMA = 0.1;

type Locked = "captureTime" | "receiveTime" | "mediaTime";

export class FrameClock {
  private readonly enabled: boolean;
  private locked: Locked | null = null;
  /** The clock is chosen once, on the session's first frame; null afterwards means "inference start" for good. */
  private decided = false;
  private last = -Infinity;
  /** perf-clock minus media-clock (ms), the smallest seen (least delayed path). */
  private mediaOffset: number | null = null;
  private lastMedia = -Infinity;
  /** Running inference start minus locked-clock stamp. */
  private latency: number | null = null;

  constructor(enabled: boolean) {
    this.enabled = enabled;
  }

  get source(): Locked | "inferenceStart" | null {
    return this.enabled ? this.locked : "inferenceStart";
  }

  private plausible(v: number | undefined, inferenceStart: number): v is number {
    return typeof v === "number" && Number.isFinite(v) && v <= inferenceStart + 1 && inferenceStart - v <= MAX_AGE_MS;
  }

  private fromMedia(m: number | undefined, inferenceStart: number, commit: boolean): number | null {
    if (typeof m !== "number" || !Number.isFinite(m) || m * 1000 <= this.lastMedia) return null;
    if (!commit) return m * 1000;
    this.lastMedia = m * 1000;
    const off = inferenceStart - m * 1000;
    this.mediaOffset = this.mediaOffset === null ? off : Math.min(this.mediaOffset, off);
    return m * 1000 + this.mediaOffset;
  }

  private candidate(kind: Locked, meta: FrameMeta, inferenceStart: number, commit = true): number | null {
    if (kind === "mediaTime") return this.fromMedia(meta.mediaTime, inferenceStart, commit);
    const v = meta[kind];
    return this.plausible(v, inferenceStart) ? v : null;
  }

  stamp(meta: FrameMeta | null, inferenceStart: number): FrameStamp {
    const m = meta ?? {};
    const capture = this.plausible(m.captureTime, inferenceStart) ? m.captureTime : this.plausible(m.receiveTime, inferenceStart) ? m.receiveTime : null;
    const presentation = typeof m.expectedDisplayTime === "number" && Number.isFinite(m.expectedDisplayTime) ? m.expectedDisplayTime : null;
    let t = inferenceStart;
    let source: ClockSource = "inferenceStart";
    if (this.enabled) {
      if (!this.decided) {
        this.decided = true;
        for (const k of ["captureTime", "receiveTime", "mediaTime"] as const) {
          if (this.candidate(k, m, inferenceStart, false) !== null) { this.locked = k; break; }
        }
      }
      const v = this.locked ? this.candidate(this.locked, m, inferenceStart) : null;
      if (v !== null) {
        t = v;
        source = this.locked!;
        const lat = inferenceStart - v;
        this.latency = this.latency === null ? lat : (1 - LATENCY_EMA) * this.latency + LATENCY_EMA * lat;
      } else if (this.locked && this.latency !== null) {
        t = inferenceStart - this.latency;
        source = "estimated";
      }
    }
    if (t < this.last + MIN_STEP_MS) t = this.last + MIN_STEP_MS;
    this.last = t;
    // Capture the analysed frame's sequence here. A worker can finish several
    // video callbacks later, when the live counter already refers to another frame.
    const seq = m.presentedFrames;
    return { t, source, capture, presentation, inferenceStart,
      ...(typeof seq === "number" && Number.isSafeInteger(seq) && seq >= 0 ? { presentedFrames: seq } : {}) };

  }
}
