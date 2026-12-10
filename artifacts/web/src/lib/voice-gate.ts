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
 * Which lines skip the gap. Framing or tracking-loss guidance (D-FB-1) always; rep counts with the experimental coach only
 * (camera sprint D: reps 2-4 s apart lost every other number). Original keeps the gap for counts (unchanged).
 */
export function inSetPriority(cue: { kind: string; framing?: boolean }, experimentalCoach: boolean): boolean {
  return !!cue.framing || (experimentalCoach && cue.kind === "count");
}
