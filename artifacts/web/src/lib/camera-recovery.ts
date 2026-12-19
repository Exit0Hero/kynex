/**
 * V1/V3 (docs/camera-evidence/2026-12-20_recording-across-reconnect-criteria.md): follows useCamera's automatic restarts
 * for the exercise screen. `reconnects(n)` is fed the hook's restart count and says when a new drop began (the timeline
 * records "Camera disconnected"); `stream()` is called when a stream starts running and says whether it is the stream
 * of such a restart (the recorder resumes on it and the timeline records "Camera reconnected").
 */
export const CAMERA_DISCONNECTED = "Camera disconnected";
export const CAMERA_RECONNECTED = "Camera reconnected";

export class RecoveryFollower {
  private seen = 0;
  private pending = false;

  /** True when `count` shows a restart not seen before. */
  reconnects(count: number): boolean {
    if (count <= this.seen) return false;
    this.seen = count;
    this.pending = true;
    return true;
  }

  /** True once per restart, for the first stream that runs after it. */
  stream(): boolean {
    if (!this.pending) return false;
    this.pending = false;
    return true;
  }
}
