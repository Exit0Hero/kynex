import type { Question } from "./logic.ts";

/**
 * THE ONE SWITCH FOR THE SIGN-UP: the setting KYNEX_NEW_SIGNUP on the server.
 *
 * FORK DEFAULT (upstream sync of 29 Dec 2026): patient defaults do not change without the owner's approval, so here
 * the sign-up stays the one patients have today unless the setting asks for another. Upstream turns the 12 questions
 * on for everyone when the setting is not set.
 *
 * - "twelve" (or "on"): the sign-up with the project head's 12 questions, by talking or by tapping (approved upstream
 *   23 Dec 2026). See questionnaire/twelve.ts.
 * - Not set, "off" or anything else: the sign-up as it was before, one question at a time from the published sheet.
 * - "conversation": the earlier conversation over the sheet's questions (version 2 drawings). It was replaced by the
 *   12 before any patient saw it and is kept only so its checks keep running. Not for patients.
 *
 * People who have already finished their sign-up are not asked again, whichever way the switch stands.
 */
export type SignupMode = "twelve" | "classic" | "conversation";
export const signupMode = (): SignupMode => {
  const v = process.env.KYNEX_NEW_SIGNUP;
  return v === "twelve" || v === "on" ? "twelve" : v === "conversation" ? "conversation" : "classic";
};
/** True only for the earlier conversation, which brought two sheet questions back and added two choices. */
export const newSignup = (): boolean => signupMode() === "conversation";

/**
 * THE SAFETY CHECK IN THE SIGN-UP (questions 2 and 3 of the 12), one switch: the setting KYNEX_SAFETY_CHECK.
 *
 * FORK DEFAULT (upstream sync of 29 Dec 2026): ON. Upstream switched the safety questions off by default on 29 Dec
 * 2026 (project head: "we are removing the safety question and the safety checks for the time being"). Turning a
 * clinical safety screen off for patients is a patient-default change that needs the owner's approval here, so:
 *
 * - Not set, or anything but "off": the two questions are asked, by talking or by tapping (12 questions).
 * - "off": they are not asked and the sign-up is ten questions. Wherever their answers would show it says
 *   "Not asked", never "None" or "No".
 *
 * Answers and safety flags given while they were asked stay as they are. Only the sign-up is affected.
 */
export const safetyAsked = (): boolean => process.env.KYNEX_SAFETY_CHECK !== "off";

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
