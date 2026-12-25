/**
 * Worker attempt 2 (24 Dec 2026, docs/camera-evidence/2026-12-24_skeleton-stability-criteria.md): the one-picture slot
 * of the pose worker. A camera picture that arrives while the worker is busy is kept as its own frame handle, with its own
 * camera time, replacing (and closing) any older waiting picture. When the worker is free, the waiting picture is used
 * only if it is still fresh; otherwise it is closed and the worker waits for the next camera picture. Nothing else
 * queues, and every picture the worker analyses carries the camera time of exactly that picture.
 */
export const WORKER_FRESH_MS = 40;

export interface SlotEntry<F> {
  frame: F;
  /** Camera time of this picture (performance.now() clock), or null where the browser gives none. */
  capture: number | null;
  /** When the camera callback for this picture ran. */
  arrived: number;
}

export interface SlotStats { offered: number; replaced: number; sent: number; tooOld: number }

export class FreshSlot<F extends { close(): void }> {
  private entry: SlotEntry<F> | null = null;
  readonly stats: SlotStats = { offered: 0, replaced: 0, sent: 0, tooOld: 0 };
  private readonly freshMs: number;
  constructor(freshMs = WORKER_FRESH_MS) { this.freshMs = freshMs; }

  get waiting(): boolean { return this.entry !== null; }

  /** A newer picture arrived while the worker is busy: it replaces (and closes) the one waiting. */
  offer(e: SlotEntry<F>): void {
    this.stats.offered++;
    if (this.entry) { this.stats.replaced++; this.entry.frame.close(); }
    this.entry = e;
  }

  /** The worker is free at `now`: the waiting picture if still fresh, else null (and the stale picture is closed). */
  take(now: number): { entry: SlotEntry<F>; age: number } | null {
    const e = this.entry;
    if (!e) return null;
    this.entry = null;
    const age = now - (e.capture !== null && e.capture <= now ? e.capture : e.arrived);
    if (!(age >= 0 && age <= this.freshMs)) { this.stats.tooOld++; e.frame.close(); return null; }
    this.stats.sent++;
    return { entry: e, age };
  }

  /** Stop, switch or fall back: close whatever is waiting. */
  clear(): void {
    this.entry?.frame.close();
    this.entry = null;
  }
}
