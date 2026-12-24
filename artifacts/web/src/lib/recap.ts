/**
 * Approved video recap (24 Dec 2026): "Moments to improve" from the saved form faults, on the phone video's clock.
 * Saved times are ms from the track start (like reps); the phone video stores the offset to its own clock
 * (StoredVideo.trackOffsetMs). Segments (camera restarts) keep their own start on that clock, so a moment inside a
 * camera gap has no picture and seeks to the next recorded segment. Display only: nothing here measures or counts.
 */
export interface SavedFormEvent { fault: string; side: "left" | "right" | null; startMs: number; endMs: number; joints: number[] }
export interface RecapRep { startMs: number; endMs: number }
export interface Moment {
  /** On the video (exercise) clock. */
  atMs: number;
  endMs: number;
  fault: string;
  side: "left" | "right" | null;
  /** 1-based rep number among the saved reps, or null when the fault was between reps. */
  rep: number | null;
  joints: number[];
}

/** A fault that happened within this margin of a rep belongs to it (its lead-in or return). */
const REP_MARGIN_MS = 300;
/** Keep the red visible a moment after the fault ended, as on the live screen. */
export const SHOW_AFTER_MS = 400;

export function momentsOf(events: readonly SavedFormEvent[] | undefined, reps: readonly RecapRep[], offsetMs: number | undefined): Moment[] {
  if (!events?.length || offsetMs === undefined || !Number.isFinite(offsetMs)) return [];
  return events
    .filter((e) => Number.isFinite(e.startMs) && Number.isFinite(e.endMs) && e.endMs >= e.startMs)
    .map((e) => {
      const i = reps.findIndex((r) => e.startMs >= r.startMs - REP_MARGIN_MS && e.startMs <= r.endMs + REP_MARGIN_MS);
      return { atMs: e.startMs + offsetMs, endMs: e.endMs + offsetMs, fault: e.fault, side: e.side, rep: i >= 0 ? i + 1 : null, joints: [...e.joints] };
    })
    .filter((m) => m.atMs >= 0)
    .sort((a, b) => a.atMs - b.atMs);
}

/** The moment to show at this video time (the most recent one still within its window), if any. */
export function momentAt(moments: readonly Moment[], ms: number): Moment | null {
  let hit: Moment | null = null;
  for (const m of moments) if (m.atMs <= ms && ms <= m.endMs + SHOW_AFTER_MS) hit = m;
  return hit;
}

/** Where to seek for a moment: the segment that holds it, else the next segment (a camera gap); null if after the video. */
export function seekFor(segmentStarts: readonly number[], durationsMs: readonly (number | null)[], ms: number): { seg: number; time: number } | null {
  for (let i = 0; i < segmentStarts.length; i++) {
    const start = segmentStarts[i]!;
    const dur = durationsMs[i];
    const next = segmentStarts[i + 1] ?? Infinity;
    const end = dur !== null && dur !== undefined && Number.isFinite(dur) ? start + dur : next;
    if (ms < start) return { seg: i, time: 0 };
    if (ms <= end) return { seg: i, time: Math.max(0, (ms - start - 500) / 1000) };
  }
  return null;
}

export const clock = (ms: number) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
