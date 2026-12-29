import type { Question } from "./logic.ts";

/**
 * THE ONE SWITCH FOR THE SIGN-UP: the setting KYNEX_NEW_SIGNUP on the server.
 *
 * - Not set, or anything else: the sign-up with the project head's 12 questions, by talking or by tapping (approved
 *   and switched on 23 Dec 2026). See questionnaire/twelve.ts.
 * - "off": the sign-up as it was before, one question at a time from the published sheet.
 * - "conversation": the earlier conversation over the sheet's questions (version 2 drawings). It was replaced by the
 *   12 before any patient saw it and is kept only so its checks keep running. Not for patients.
 *
 * People who have already finished their sign-up are not asked again, whichever way the switch stands.
 */
export type SignupMode = "twelve" | "classic" | "conversation";
export const signupMode = (): SignupMode => (process.env.KYNEX_NEW_SIGNUP === "off" ? "classic" : process.env.KYNEX_NEW_SIGNUP === "conversation" ? "conversation" : "twelve");
/** True only for the earlier conversation, which brought two sheet questions back and added two choices. */
export const newSignup = (): boolean => signupMode() === "conversation";

/**
 * THE SAFETY CHECK IN THE SIGN-UP (questions 2 and 3 of the 12), one switch: the setting KYNEX_SAFETY_CHECK.
 *
 * - Not set, or anything else (project head, 29 Dec 2026: "we are removing the safety question and the safety checks
 *   for the time being. We can keep it later on"): the two questions are not asked, by talking or by tapping, and the
 *   sign-up is ten questions. Wherever their answers would show it says "Not asked", never "None" or "No".
 * - "on": they are asked again, as before. Nothing of them has been deleted.
 *
 * Answers and safety flags given while they were asked stay as they are. Only the sign-up is affected.
 */
export const safetyAsked = (): boolean => process.env.KYNEX_SAFETY_CHECK === "on";

/** What the conversation added to the question sheet: two questions switched back on, and two catch-all choices. */
const ONLY_IN_CONVERSATION: Record<string, string> = { "2.4": "How did it start?", "2.7": "Does the pain travel anywhere?" };
const ADDED_CHOICES: Record<string, string> = { "6.5": "Other treatments", "6.1": "Other test" };

/**
 * The questions as they were before the conversation: unless that conversation is on, the two questions it brought back are not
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
