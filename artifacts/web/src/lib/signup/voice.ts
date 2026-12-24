/**
 * The join between the sign-up conversation (pages/patient/QuestionnairePage.tsx, components/signup) and Kynex's
 * live voice (lib/assistant, components/next/Assistant.tsx). Approved 23 Dec 2026 (conversational sign-up, version 2).
 *
 * The voice only listens and speaks. Working out what the patient's words mean is done in ONE place, the Kynex
 * server (the same step a typed answer goes through), so speech and typing can never disagree. The voice hands the
 * words over with `said`, and gets back what was understood and the one question to ask next.
 *
 * The sign-up page sets `signupVoice.current` while a conversation screen is up, and clears it on leaving.
 */
export interface SignupHeard {
  /** False: nothing could be saved (the reason is in `note`). */
  ok: boolean;
  /** What was understood from these words, in plain English, for the voice to acknowledge. Never read out as a list. */
  understood: string[];
  /** A yes or no question about a word Kynex is not sure of. Ask it before anything else. */
  not_sure: string | null;
  /** The one question to ask next, in the patient's language. Null: nothing is left to ask on this screen. */
  next_question: string | null;
  /** Anything else the voice should know, in plain English (for example: the screen has moved on). */
  note: string;
}

export interface SignupNow {
  /** The part of the conversation on the screen, such as "What's troubling you". */
  moment: string;
  /** The question Kynex is asking now, in the patient's language. Null: nothing is being asked. */
  question: string | null;
  /** Already known, so never asked again. */
  answered: string[];
  /** Still to ask in this part. */
  still_to_ask: string[];
  /** True on the safety check: each line is read as written and answered only by a clear yes or no. */
  safety: boolean;
  /**
   * Which sign-up screen is up (the 12-question sign-up). "choice": the first screen, talk or tap. "talk": Kynex asks
   * and the patient answers in their own words. "tap": the patient reads and taps, so Kynex does not read the
   * questions out; a spoken answer still goes through `said`. "review": "Here's what I understood". Missing: "talk".
   */
  kind?: "choice" | "talk" | "tap" | "review";
}

export interface SignupVoice {
  /**
   * The patient's own words, in the language they used. `text` is what the voice service wrote down and is what gets
   * understood. `heard` is the app's own word-for-word transcript (it can be empty or a little behind): when it is
   * there, it is what the screen shows under "You said", because the patient watched those words appear.
   */
  said(text: string, heard?: string): Promise<SignupHeard>;
  /** What the conversation screen shows now. */
  now(): SignupNow;
}

export const signupVoice: { current: SignupVoice | null } = { current: null };

/**
 * A message from the screen to the voice ("[screen] ..."): what to say next when the screen has moved by touch or by
 * itself. It is passed on only while the microphone is already on; it must never open the line.
 */
export function tellVoice(ai: { state: string; ask(text: string): void; tell?: (text: string) => void }, text: string): void {
  if (ai.tell) return ai.tell(text);
  if (ai.state === "listening" || ai.state === "waiting" || ai.state === "speaking") ai.ask(text);
}
