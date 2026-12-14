/**
 * In-set voice gate (camera sprint D; extracted unchanged from ExerciseRun so it can be tested). In-set lines (rep counts,
 * form cues, coach tips) are never spoken over a line still playing, and at least VOICE_GAP_MS after the last one; a line
 * that comes too soon is dropped (its text stays on screen). `priority` lines skip the gap only.
 */
export const VOICE_GAP_MS = 6000;

export type GateReason = "voice off" | "speaking" | "voice gap";

export function inSetGate(s: { voiceOn: boolean; speaking: boolean; now: number; lastSpokenAt: number; priority: boolean }): GateReason | null {
  if (!s.voiceOn) return "voice off";
  if (s.speaking) return "speaking";
  if (!s.priority && s.now - s.lastSpokenAt < VOICE_GAP_MS) return "voice gap";
  return null;
}

/**
 * Which lines skip the gap. Framing or tracking-loss guidance (D-FB-1), and rep counts with BOTH coaches.
 * Requirement change approved by the owner on 11 Dec 2026 (camera remediation, FIX-07): every confirmed rep is eligible
 * for one spoken number on the Original engine too (sprint D had limited this to the experimental coach; with the gap,
 * Original reps 2-4 s apart lost every other number). Unchanged: counts are never spoken over a playing line or with the
 * voice off; each coach drops a count that waited over 2.5 s (no stale numbers); form tips keep the 6 s gap.
 * `experimentalCoach` is kept for callers and diagnostics; it no longer changes the result.
 */
export function inSetPriority(cue: { kind: string; framing?: boolean }, _experimentalCoach: boolean): boolean {
  return !!cue.framing || cue.kind === "count";
}
