/**
 * Rest between sets, timed from a fixed end time. The old countdown re-armed a 1 s timer on every render, and during
 * rest the camera keeps re-rendering the screen about once a second, so the timer was cleared before it fired and the
 * rest never ended (physical test, 11 Dec 2026: single-leg stance stuck on 20 for over a minute).
 */
export class RestTimer {
  private endAt = 0;
  start(now: number, seconds: number) {
    this.endAt = now + seconds * 1000;
  }
  /** Whole seconds left (shown on screen); 0 when the rest is over. Depends only on the clock, not on how often it is read. */
  left(now: number): number {
    return Math.max(0, Math.ceil((this.endAt - now) / 1000));
  }
  skip(now: number) {
    this.endAt = now;
  }
}
