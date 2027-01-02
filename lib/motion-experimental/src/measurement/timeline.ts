/**
 * Sprint 3 Day 6 (criteria bench/results/2026-12-31-sprint3-day6/CRITERIA.md, row S3-10): the session timeline, exact
 * times of everything that happened in one exercise, in the TimelineEvent shape proposed in
 * docs/architecture/DATA-SCHEMAS-AND-API.md section 3. One clock: ms from the exercise's measurement start. Built from
 * tracker frames and events (read only) plus marks from the caller (setup, rest, transition, safety, pain). Engine side
 * only: nothing here is stored or sent yet.
 */
import type { RepRecord, TrackerEvent, TrackerSnapshot, TrackerStatus } from "../tracker.ts";
import type { PoseFrame } from "../types.ts";

export const TIMELINE_KINDS = [
  "exercise-start", "setup", "placement", "calibration", "ready", "rep-start", "phase-out", "phase-peak", "phase-return",
  "rep-end", "rest", "transition", "interruption-start", "interruption-end", "identity-doubt", "reacquired",
  "safety-event", "pain-report", "exercise-end",
] as const;
export type TimelineKind = (typeof TIMELINE_KINDS)[number];
export interface TimelineEvent { t: number; kind: TimelineKind; ref?: string; detail?: string }

const TRACKING: ReadonlySet<TrackerStatus> = new Set(["ready", "active", "holding"]);

export class TimelineRecorder {
  private readonly events: TimelineEvent[] = [];
  private seq = 0;
  private readonly order = new Map<TimelineEvent, number>();
  private status: TrackerStatus | null = null;
  private interrupted = false;
  private doubt = false;
  private readyMarked = false;
  private finished = false;

  /** t0: the exercise's measurement start on the frames' clock; it is t = 0 on the timeline. */
  private readonly t0: number;
  constructor(t0: number) { this.t0 = t0; this.add(0, "exercise-start"); }

  private add(t: number, kind: TimelineKind, ref?: string, detail?: string): void {
    const e: TimelineEvent = { t: Math.max(0, Math.round(t)), kind, ...(ref !== undefined ? { ref } : {}), ...(detail !== undefined ? { detail } : {}) };
    this.order.set(e, this.seq++);
    this.events.push(e);
  }

  /** A caller event at frame-clock time t (setup, rest, transition, safety-event, pain-report). */
  mark(t: number, kind: Exclude<TimelineKind, "exercise-start" | "exercise-end">, ref?: string, detail?: string): void {
    if (this.finished) throw new Error("timeline already finished");
    this.add(t - this.t0, kind, ref, detail);
  }

  /** One tracker frame: the frame, the snapshot after it and the events it produced. */
  frame(f: PoseFrame, snap: Pick<TrackerSnapshot, "status">, events: readonly TrackerEvent[]): void {
    if (this.finished) throw new Error("timeline already finished");
    const t = f.t - this.t0;
    const doubt = !!f.identityDoubt;
    if (doubt && !this.doubt) this.add(t, "identity-doubt");
    this.doubt = doubt;
    if (f.reacquired) this.add(t, "reacquired");
    for (const e of events) {
      if (e.type === "placement") this.add(t, "placement", undefined, e.ok ? "in place" : `out of place${e.issue ? `: ${e.issue}` : ""}`);
      else if (e.type === "baseline-ready" && !this.readyMarked) { this.add(t, "ready"); this.readyMarked = true; }
      else if (e.type === "rep") this.rep(e.rep, "counted");
      else if (e.type === "partial") this.rep(e.rep, "partial");
      else if (e.type === "uncertain") this.rep(e.rep, "not confirmed");
    }
    const s = snap.status;
    if (s !== this.status) {
      if (s === "calibrating") this.add(t, "calibration");
      if (s === "ready" && !this.readyMarked) { this.add(t, "ready"); this.readyMarked = true; }
      const wasTracking = this.status !== null && TRACKING.has(this.status);
      if (wasTracking && !TRACKING.has(s) && !this.interrupted) { this.add(t, "interruption-start", undefined, s); this.interrupted = true; }
      if (TRACKING.has(s) && this.interrupted) { this.add(t, "interruption-end"); this.interrupted = false; }
      this.status = s;
    }
  }

  private rep(r: RepRecord, detail: string): void {
    const ref = `rep:${r.index}${r.side ? `:${r.side}` : ""}`;
    const s = r.startMs - this.t0;
    this.add(s, "rep-start", ref, detail);
    const ph = r.analysis?.phases;
    if (ph) {
      this.add(s, "phase-out", ref);
      this.add(s + ph.outMs, "phase-peak", ref);
      this.add(s + ph.outMs + ph.peakMs, "phase-return", ref);
    }
    this.add(r.endMs - this.t0, "rep-end", ref, detail);
  }

  /** Ends the timeline at frame-clock time t and returns every event in time order (ties keep the order recorded). */
  finish(t: number): TimelineEvent[] {
    if (!this.finished) {
      if (this.interrupted) { this.add(t - this.t0, "interruption-end", undefined, "exercise ended"); this.interrupted = false; }
      this.add(t - this.t0, "exercise-end");
      this.finished = true;
    }
    return this.list();
  }

  list(): TimelineEvent[] {
    return [...this.events].sort((a, b) => a.t - b.t || this.order.get(a)! - this.order.get(b)!).map((e) => ({ ...e }));
  }
}
