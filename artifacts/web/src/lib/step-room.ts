/**
 * Forward-lunge set-up guidance (owner, 11 Dec 2026): the experimental engine (lunge candidate) sends a "framing" event
 * with `room: true` when the person is in place but the step would take the feet out of the counting area. The app shows
 * it and says it once; it is guidance only and never stops counting. Engines without it never send such an event.
 */
export type RoomIssue = { room: true; edges: readonly string[]; missing: readonly number[] };
type Text = { en: string; hi: string };

/** The step-room issue among this frame's events, if any. */
export function roomIssueOf(events: readonly { type: string }[]): RoomIssue | null {
  for (const e of events as readonly { type: string; issue?: { room?: boolean; edges?: string[]; missing?: number[] } | null }[])
    if (e.type === "framing" && e.issue?.room === true) return { room: true, edges: e.issue.edges ?? [], missing: e.issue.missing ?? [] };
  return null;
}

/** How long the line stays on screen (unless the first rep starts first). */
export const ROOM_LINE_MS = 8000;

/** One set's step-room guidance: on screen for a while, spoken once when the voice is free. */
export class RoomHint {
  private line: { text: Text; at: number } | null = null;
  private pending: Text | null = null;
  private said = false;

  offer(text: Text, now: number): void {
    this.line = { text, at: now };
    if (!this.said) this.pending = text;
  }
  /** The line to say now (once per set), when nothing else is playing. */
  take(speaking: boolean): Text | null {
    if (!this.pending || speaking) return null;
    const t = this.pending;
    this.pending = null;
    this.said = true;
    return t;
  }
  /** A rep has started (the person is moving): the line goes. */
  clear(): void {
    this.line = null;
  }
  /** The line to show, if any (for ROOM_LINE_MS, unless cleared). */
  shown(now: number): Text | null {
    if (!this.line || now - this.line.at > ROOM_LINE_MS) return null;
    return this.line.text;
  }
}
