import type { Question } from "./logic.ts";

/**
 * THE ONE SWITCH FOR THE NEW SIGN-UP. Off unless KYNEX_NEW_SIGNUP is exactly "on".
 *
 * Off (today): people get the sign-up exactly as it has been, one question at a time, with the same questions and
 * choices as before the conversation was built. The conversation's routes answer "not found".
 * On: the sign-up conversation built on 23 Dec 2026.
 *
 * The project head asked for changes after seeing the drawings (a first screen to choose talking or tapping), so the
 * conversation stays off until the new drawings are approved and built.
 */
export const newSignup = (): boolean => process.env.KYNEX_NEW_SIGNUP === "on";

/** What the conversation added to the question sheet: two questions switched back on, and two catch-all choices. */
const ONLY_IN_CONVERSATION: Record<string, string> = { "2.4": "How did it start?", "2.7": "Does the pain travel anywhere?" };
const ADDED_CHOICES: Record<string, string> = { "6.5": "Other treatments", "6.1": "Other test" };

/**
 * The questions as they were before the conversation: with the switch off, the two questions it brought back are not
 * asked and its two extra choices are not offered. (Matched by their wording on the bundled sheet, so a sheet an
 * admin has imported is left as the admin made it.)
 */
export function asToday(all: Question[]): Question[] {
  if (newSignup()) return all;
  return all.map((q) => {
    if (ONLY_IN_CONVERSATION[q.questionId] === q.prompt) return { ...q, active: false };
    const extra = ADDED_CHOICES[q.questionId];
    return extra && q.options.includes(extra) ? { ...q, options: q.options.filter((o) => o !== extra) } : q;
  });
}
