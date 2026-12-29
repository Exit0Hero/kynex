/**
 * A question from Kynex, asked later inside the app (12-question sign-up, drawings 23 to 26; project head, 23 Dec
 * 2026). Sign-up asks only the 12; everything else (exercise days, goal, sleep and so on) is asked afterwards, one
 * small card on Home at a time, at most one a day. The card can be answered with a tap or by telling Kynex, and it
 * has a "Not now".
 *
 * The Home page sets `laterQuestion.current` while its card is on the screen and clears it when the card goes. Which
 * question, how often, and never on top of a safety message are the page's decisions. The voice only asks what the
 * card asks, once, and presses what the patient chooses.
 */
export interface LaterQuestion {
  /** The question as the card shows it, in the patient's language. */
  question: string;
  /** The words on each choice button, exactly as shown. Empty when the card has the pain slider. */
  choices: string[];
  /** The card has the 0 to 10 slider and a Save button instead of choices: the words on that button, exactly as shown. */
  slider_save?: string;
  /** The words on the "Not now" button, exactly as shown. */
  not_now: string;
}

export const laterQuestion: { current: LaterQuestion | null } = { current: null };

/** The card's question, if Kynex may ask it now: only on Home, and never while an exercise is running. */
export function laterNow(page: string, exerciseRunning: boolean, card: LaterQuestion | null = laterQuestion.current): LaterQuestion | null {
  if (!card || page !== "/" || exerciseRunning) return null;
  return card.question.trim() && (card.choices.length || card.slider_save) ? card : null;
}

/** What Kynex is told about it (part of its instructions, see line.ts). */
export const LATER_TALK = [
  "A QUESTION FROM KYNEX (a small card on Home; look shows later_question, or a [screen] message gives it)",
  "- Ask it once, as it is written, and wait. Never ask it a second time in the same conversation, and never during an exercise.",
  "- When the patient answers with one of the choices, press that choice with tap, using the words on its button. Never choose for them, and never press a choice because it is marked recommended.",
  "- If the card lets them choose several (the choices stay chosen and the card has a Save button), press each choice they say, then press Save once they have finished. Do not press Save before they have answered.",
  "- If the card has a slider (later_question gives slider_save), the patient says a number from 0 to 10: move the slider to that number with set_slider, then press the slider_save button. Only a number they said themselves. If they use words instead of a number, ask for the number.",
  "- If they ask what you suggest, say only what the card itself says (which choice it marks as recommended), then ask what suits them. Do not say who recommends it or why, and do not add advice of your own.",
  "- If they say not now, later, skip, or that they do not want to answer, press the not_now button. That is fine: say so in a few words and do not ask why.",
  "- If they ask for something else instead, do that and leave the question. It stays on the card for them.",
  "- After the press, say a short thank you. Do not explain what it changes beyond what the card itself says.",
];

/** Added to the first thing Kynex is told when the line opens on Home with the card showing. */
export function laterOpening(card: LaterQuestion): string {
  if (card.slider_save) return ` A question from Kynex is on a card on this screen. After your few words, ask it once, as it is written, and wait: "${card.question}" The answer is a number from 0 to 10: move the slider to the number the patient says with set_slider, then press "${card.slider_save}". If they say not now or later, press "${card.not_now}". If they ask for something else instead, do that and do not ask the question again.`;
  return ` A question from Kynex is on a card on this screen. After your few words, ask it once, as it is written, and wait: "${card.question}" The choices on the card: ${card.choices.join(" | ")}. Press the one the patient says with tap. If they say not now or later, press "${card.not_now}". If they ask for something else instead, do that and do not ask the question again.`;
}

/**
 * Kynex never gives a verdict (project head, 23 Dec 2026: the algorithm is on hold, so nothing in the app names a
 * condition, a percentage, a severity or a number of treatment weeks, and neither does the voice).
 */
/**
 * No general medical talk (project head, 28 Dec 2026, after the phone test of 27 Dec: Kynex answered "I can't lie
 * on my stomach" with "prolonged sitting can cause muscle tension or spinal strain" and a disclaimer).
 */
export const NO_MEDICAL_TALK =
  "- Never explain or inform about a symptom, a body part, a cause, what might help or what to avoid, and never add a medical disclaimer of your own. If the patient tells you how they feel, listen, say one kind short line, and do what the screen in front of them needs. If they ask a medical question, say their physio will go through it with them.";

export const NO_VERDICT =
  "- Never name a condition, never give a percentage or a score of how serious something is, never grade it (mild, moderate, severe and the like), and never say how many weeks treatment or recovery will take, even if the patient asks. Never work any of these out from what the patient tells you. Say their physio will go through it with them. Reading a question or a choice on the screen as it is written is fine.";
