/** Experimental camera continuity guards. No clinical or rep-count decisions. */
export interface DisplayStamp { t: number; aspect: number }
export const DISPLAY_GAP_MS = 500;
export const CAMERA_STALL_MS = 5000;

/** Do not blend old screen positions into a reacquired pose or changed camera geometry. */
export function resetDisplayBetween(previous: DisplayStamp | null, next: DisplayStamp): boolean {
  if (!previous) return false;
  const dt = next.t - previous.t;
  return !Number.isFinite(dt) || dt <= 0 || dt >= DISPLAY_GAP_MS || previous.aspect !== next.aspect;
}

/** Only draw finite, in-frame points, respecting model presence when supplied. */
export function canDrawExperimentalPoint(p: { x: number; y: number; visibility?: number; presence?: number } | undefined): boolean {
  return !!p && Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1
    && (p.visibility === undefined || (Number.isFinite(p.visibility) && p.visibility >= 0.3))
    && (p.presence === undefined || (Number.isFinite(p.presence) && p.presence >= 0.5));
}

/** Detect missing camera frames, not missing human poses. Background time is excluded. */
export class CameraFrameWatch {
  private lastFrame: number;
  private foreground: boolean;
  constructor(now: number, visible: boolean) { this.lastFrame = now; this.foreground = visible; }
  frame(now: number): void { this.lastFrame = now; }
  visibility(now: number, visible: boolean): void {
    if (visible !== this.foreground) { this.foreground = visible; this.lastFrame = now; }
  }
  stalled(now: number): boolean {
    return this.foreground && Number.isFinite(now) && now - this.lastFrame >= CAMERA_STALL_MS;
  }
}
