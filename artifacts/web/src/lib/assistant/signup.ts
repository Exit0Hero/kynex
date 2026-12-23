import { signupVoice, type SignupHeard, type SignupNow, type SignupVoice } from "../signup/voice.ts";
import { isEcho } from "../talk/echo.ts";

/**
 * The voice's side of the sign-up conversation (approved by the project head, 23 Dec 2026).
 *
 * On that screen Kynex does not work out the answers and does not press them. It hands the patient's words to the
 * sign-up page (lib/signup/voice.ts), which sends them through the one understanding step on the Kynex server, the
 * same step a typed answer goes through. Kynex then voices what comes back.
 *
 * The safety check never depends on the voice alone: if the words cannot be taken in (the step fails or is slow),
 * Kynex is told to say so plainly, and the patient carries on by touch with nothing lost.
 */

/**
 * What Kynex is told about it (part of its instructions, see line.ts): Kynex asks one open question, the patient
 * answers in their own words, and the words are understood in ONE place, the Kynex server, the same step a typed
 * answer goes through. So here the voice only hands the words over (signup_said) and voices the reply; it does not
 * work out answers or press them. The safety check is the exception: each line as written, a clear yes or no.
 */
export const SIGNUP_TALK = [
  "THE SIGN-UP CONVERSATION (when look shows signup, or a [screen] message says the sign-up conversation is on the screen)",
  "- You ask one open question and the patient answers in their own words. You do not work out the answers and you do not press the answer blanks on the screen.",
  "- Each time the patient answers, call signup_said with everything they said, word for word, in the language they used. Do not summarise, translate, tidy or add to it, and do not answer for them.",
  "- Then follow the result. If not_sure is set, ask that yes or no question first, and pass the patient's answer on with signup_said. Otherwise say ONE short, warm line that shows you understood (never a list, never a diagnosis, never what a symptom might mean, and never your own grading or description of the pain: no words such as severe, bad, terrible or mild), then ask next_question once, as it is written, and wait.",
  "- Never ask about anything listed in understood or answered.",
  "- If next_question is empty, say only a few words. The screen moves on by itself, and a [screen] message gives you the next question.",
  "- If the result says ok is false, nothing was saved. Do what its note says: tell the patient plainly in one short sentence, and that they can say it once more or carry on by touch on the screen. Nothing they answered before is lost. Never guess, and never say it is noted.",
  "- Use tap here only when the patient asks you to press a button they name, such as Back.",
  "- THE SAFETY CHECK (signup shows safety true, or a [screen] message says so): read each line exactly as written, one at a time, and wait. Press Yes or No with tap only when the patient gives a clear yes or no to that line. One press answers one line only: after it, the next line is new and unanswered, and you wait for the patient's own yes or no to it. Never press None of these yourself. Never work the answer out from anything said earlier, and do not call signup_said. If the answer is not a clear yes or no, or the patient asks what the line means, do not explain or reword it: read that line once more exactly as written, and say they can also answer on the screen.",
];

/** Longest answer passed on in one go, in letters. */
export const SIGNUP_MAX = 1200;
/** If the understanding step has not answered in this long, Kynex says so and the patient can use the screen. */
export const SIGNUP_WAIT_MS = 8_000;

export const SIGNUP_NOT_SAVED =
  "Nothing was saved: the answer could not be taken in just now. Tell the patient so plainly in one short sentence, and that they can say it once more or carry on by touch on the screen. Nothing they answered before is lost. Do not say it is noted.";

const refused = (note: string): SignupHeard => ({ ok: false, understood: [], not_sure: null, next_question: null, note });

/** What the sign-up conversation shows now. Null: it is not on the screen. */
export function signupNow(join: SignupVoice | null = signupVoice.current): SignupNow | null {
  try {
    return join?.now() ?? null;
  } catch {
    return null;
  }
}

/**
 * Hands the patient's words to the sign-up page. `text` is what the voice service wrote down; `lastSaid` is what
 * Kynex itself said last (an echo of it from the phone's speaker is not the patient: the iPhone rule, D-097).
 */
export async function signupSaid(join: SignupVoice | null, text: unknown, lastSaid: string, waitMs = SIGNUP_WAIT_MS): Promise<SignupHeard> {
  if (!join) return refused("No sign-up conversation is on the screen.");
  if (signupNow(join)?.safety) {
    return refused("This is the safety check. Nothing was saved. Read the line on the screen exactly as written and press Yes or No with tap, only on a clear yes or no to that line.");
  }
  const words = String(text ?? "").trim().slice(0, SIGNUP_MAX);
  if (!words) return refused("There were no words to pass on. Wait for the patient to answer.");
  if (isEcho(words, lastSaid)) return refused("Those were only your own last words coming back from the phone's speaker, not the patient. Say nothing and keep waiting.");
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const slow = new Promise<null>((done) => {
      timer = setTimeout(() => done(null), waitMs);
    });
    const heard = await Promise.race([join.said(words), slow]);
    if (!heard) return refused(SIGNUP_NOT_SAVED);
    return heard.ok || heard.note ? heard : { ...heard, note: SIGNUP_NOT_SAVED };
  } catch {
    return refused(SIGNUP_NOT_SAVED);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The safety check, one press for one answer (23 Dec 2026: on the real page one spoken "yes" pressed Yes twice,
 * so the next line was answered yes without the patient saying so). Kept in code, not only in Kynex's instructions:
 * after Kynex presses, nothing more is pressed until the patient has spoken again, and "None of these" (which
 * answers several lines at once) is left to the patient's own hand.
 */
export const SAFETY_PRESSED =
  "Pressed, for the one line that was asked. The next line is new and NOT answered: wait for the [screen] message, read that line exactly as written, and wait for the patient's own yes or no.";
export const SAFETY_WAIT =
  "Nothing was pressed. You have already pressed the one answer the patient gave. The line now on the screen has not been answered: read it exactly as written and wait for the patient's own yes or no.";
export const SAFETY_BY_HAND =
  "Nothing was pressed. On the safety check each line is asked and answered one at a time by voice. Tell the patient they can press that button themselves, or answer the line being asked with yes or no.";

const NONE_OF = /^(none\b|इनमें से कुछ नहीं|बाकी में से कुछ नहीं)/i;

/** Why a press on the safety check is refused, or null if it may go ahead (it must then match a button exactly). */
export function safetyTapRefusal(label: string, pressedSincePatientSpoke: boolean): string | null {
  if (NONE_OF.test(label.trim())) return SAFETY_BY_HAND;
  return pressedSincePatientSpoke ? SAFETY_WAIT : null;
}

/** The first thing Kynex is told when the line opens on the sign-up conversation. */
export function signupOpening(now: SignupNow): string {
  if (now.safety) {
    return `[screen] The sign-up safety check is on the screen. ${
      now.question
        ? `Read this line aloud exactly as written, then wait for a clear yes or no: "${now.question}"`
        : "Call look, read the line on the screen aloud exactly as written, then wait for a clear yes or no."
    }`;
  }
  const known = now.answered.length ? ` Already answered, never ask about these again: ${now.answered.join("; ")}.` : "";
  if (!now.question) return `[screen] The sign-up conversation is on the screen (${now.moment}). Nothing is being asked just now. Say only a few words to show you are listening.${known}`;
  return `[screen] The sign-up conversation is on the screen (${now.moment}). Ask this question aloud, as it is written, and wait: "${now.question}" What the patient says next is their answer: pass it on with signup_said.${known}`;
}
