/**
 * Live red joints and the correction chip (approved coaching mockups, 24 Dec 2026).
 * Input: the tracker's confirmed faults this frame (already debounced and only from reliably seen joints).
 * Output: which joints to paint red and which correction to show. Display only: never feeds counting or measurement.
 * Anti-flicker: a fault stays shown at least MIN_ON_MS once it appears and for HOLD_MS after it ends, so one noisy frame
 * cannot blink the colour or the text. A different fault replaces the shown one only after the minimum time.
 */
export interface LiveFault { id: string; severity: "minor" | "major"; joints: readonly number[]; cue: { en: string; hi: string } }
export interface Highlight { joints: number[]; fault: LiveFault | null }

export const MIN_ON_MS = 700;
export const HOLD_MS = 500;

export class FaultHighlight {
  private shown: LiveFault | null = null;
  private since = 0;
  private lastSeen = 0;

  update(now: number, active: readonly LiveFault[]): Highlight {
    const pick = active.find((f) => f.severity === "major") ?? active[0] ?? null;
    const still = this.shown && active.find((f) => f.id === this.shown!.id);
    if (still) { this.shown = still; this.lastSeen = now; }
    else if (pick && (!this.shown || now - this.since >= MIN_ON_MS)) { this.shown = pick; this.since = now; this.lastSeen = now; }
    if (this.shown && !still && now - this.lastSeen > HOLD_MS && now - this.since >= MIN_ON_MS) this.shown = pick ? (this.since = now, this.lastSeen = now, pick) : null;
    return { joints: this.shown ? [...this.shown.joints] : [], fault: this.shown };
  }

  reset(): void { this.shown = null; }
}

/** The tracker snapshot's confirmed faults with their joints (experimental engine; the original engine has no joints). */
export function liveFaults(s: { activeFaults: readonly { id: string; severity: "minor" | "major"; cue: { en: string; hi: string } }[] } & { faultJoints?: Record<string, number[]> }): LiveFault[] {
  if (!s.faultJoints) return [];
  return s.activeFaults.flatMap((f) => { const j = s.faultJoints![f.id]; return j?.length ? [{ id: f.id, severity: f.severity, joints: j, cue: f.cue }] : []; });
}
