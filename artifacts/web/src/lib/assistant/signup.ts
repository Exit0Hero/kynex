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
 * The 12-question sign-up (project head, 23 Dec 2026: "Let's build it out"). The first screen asks, aloud, whether
 * the person wants to talk or to answer on the screen; both ways ask the same 12 questions. The sign-up page says
 * which screen is up with `kind`. A page that does not say is the conversation ("talk"), as before.
 */
export type SignupKind = "choice" | "talk" | "tap" | "review";
export const kindOf = (now: SignupNow): SignupKind => (now as SignupNow & { kind?: SignupKind }).kind ?? "talk";

/**
 * What Kynex is told about it (part of its instructions, see line.ts): Kynex asks one open question, the patient
 * answers in their own words, and the words are understood in ONE place, the Kynex server, the same step a typed
 * answer goes through. So here the voice only hands the words over (signup_said) and voices the reply; it does not
 * work out answers or press them. The safety check is the exception: each line as written, a clear yes or no.
 */
export const SIGNUP_TALK = [
  "THE SIGN-UP CONVERSATION (when look shows signup, or a [screen] message says the sign-up conversation is on the screen)",
  "- signup.kind says which sign-up screen is up: choice (the first screen), talk (you ask, they answer in their own words), tap (they read and tap), review (the check at the end). If it is missing, it is talk.",
  "- THE FIRST SCREEN (kind choice): ask the question on it aloud, as it is written, say in one short sentence that you can talk with them or they can tap their answers on the screen, and wait. When they choose talking, press the button that begins Talk to Kynex with tap. When they choose the screen, press the button that begins Answer on the screen. Press nothing until they have chosen, do not choose for them, and do not start the questions yourself. After the press say only a few words: the screen moves on by itself, and a [screen] message gives you what comes next.",
  "- Never ask a sign-up question of your own. Ask only the question the screen, a [screen] message or a signup_said result gives you, as it is written.",
  "- You ask one open question and the patient answers in their own words. You do not work out the answers and you do not press the answer blanks on the screen.",
  "- Each time the patient answers, call signup_said with everything they said, word for word, in the language they used. Do not summarise, translate, tidy or add to it, and do not answer for them.",
  "- Then follow the result. If not_sure is set, ask that yes or no question first, and pass the patient's answer on with signup_said. Otherwise say ONE short, warm line that shows you understood (never a list, never a diagnosis, never what a symptom might mean, and never your own grading or description of the pain: no words such as severe, bad, terrible or mild), then ask next_question once, as it is written, and wait.",
  "- Never ask about anything listed in understood or answered.",
  "- On a question screen, whatever the patient says about how they are, what hurts, what helps or what they can and cannot do IS their answer: hand it over with signup_said. Never reply to it yourself with an explanation, information, advice or a medical disclaimer.",
  "- If next_question is empty, say only a few words. The screen moves on by itself, and a [screen] message gives you the next question.",
  "- If the result says ok is false, nothing was saved. Do what its note says: tell the patient plainly in one short sentence, and that they can say it once more or carry on by touch on the screen. Nothing they answered before is lost. Never guess, and never say it is noted.",
  "- Use tap here only when the patient asks you to press a button they name, such as Back.",
  "- WHERE THEY LIVE (moment Where you live): pass on every answer with signup_said, word for word: a city, an area, a PIN code, the name of a centre, a yes or a no, or that they only want the app. A PIN code said here is part of their address, not a secret. Never name a centre, a distance or a visit time of your own, and never say a visit is booked: say only what next_question gives you.",
  "- THEIR VISIT TO THE CENTRE (moment Your visit): the booking calendar, or the booked visit, is on the screen. Pass on every answer with signup_said, word for word: a day, a time, a yes, a no, change or cancel. Never suggest a day or a time of your own and never press Book: a visit is booked, moved or cancelled only by signup_said, after the patient's clear yes, and you say so only when next_question says it.",
  "- ANSWERING ON THE SCREEN (kind tap): the patient chose to read the questions and tap. Do not read the questions out and do not ask them, unless the patient asks you to read one. Never press an answer for them. If they say an answer aloud, pass it on with signup_said in the same way, then say only a few words and do not ask next_question: the question is on their screen.",
  "- CHANGING THE WAY: at any time, if the patient asks to talk instead, or to use the screen instead, press the button with those words (Talk to Kynex instead, Answer on the screen instead). Tell them their answers are kept.",
  "- THE CHECK AT THE END (kind review): the screen shows what was understood. Ask once whether it is right. If the patient corrects something, pass their words on with signup_said. Only on a clear yes, press the button Yes, that's right.",
  "- THE SAFETY CHECK (signup shows safety true, or a [screen] message says so): read each line exactly as written, one at a time, and wait. Press Yes or No with tap only when the patient gives a clear yes or no to that line, and pass their exact words in said. A yes with a detail is still a clear yes (yes, sometimes; yes, in my left leg; haan, thoda), and a plain no is a clear no (no; no, never; nahi, aisa kuch nahi): press it. One press answers one line only: after it, the next line is new and unanswered, and you wait for the patient's own yes or no to it. Never press None of these yourself. Never work the answer out from anything said earlier, and do not call signup_said. If the answer is not a clear yes or no, or the patient asks what the line means, do not explain or reword it: read that line once more exactly as written, and say they can also answer on the screen.",
  "- If a [screen] message says a check has come up over the safety screen, read it exactly as written and wait. Press its button that begins with Yes or the one that begins with No only on the patient's clear yes or clear no, with their exact words in said.",
  "- A safety line can be worded as a check of something the patient said earlier (it begins You told me). Read it exactly as written. It still needs their own clear yes or no now: what they said earlier never answers it.",
  "- If a press is refused because the patient has not answered yet, say nothing at all and wait. Do not read the line again.",
  "- A safety screen with tick boxes and no Yes and No buttons (the patient is answering on the screen): press nothing on it and do not read it out. If the patient speaks, tell them to tick the lines themselves, or to say talk and you will ask each one.",
];

/** What Kynex is told after it presses the way the patient chose on the first screen. */
export const CHOICE_PRESSED =
  "Pressed. Say only a few words, such as all right. The screen moves on by itself and a [screen] message gives you what comes next: wait for it, and do not ask a question of your own.";

/**
 * The safety net (project head, 28 Dec 2026, after the phone test of 27 Dec: the patient said what makes the pain
 * worse, Kynex answered with general medical information, and the answer was never saved). On a sign-up question
 * the patient's words are their answer. If the voice ends its turn without handing them over, the app hands over
 * its own written record of them, once.
 *
 * Never on a safety line (those are answered only by a clear yes or no on the line), never on the first screen,
 * and never Kynex's own voice coming back from the speaker: an echo of "sitting, bending, standing..." must not
 * be saved as the patient's answer.
 */
const wordsOf = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
/** The share of these words that Kynex itself has just spoken, 0 to 1. */
export function sharedWithKynex(heard: string, kynexSaid: string): number {
  const h = wordsOf(heard);
  const k = new Set(wordsOf(kynexSaid));
  return h.length ? h.filter((w) => k.has(w)).length / h.length : 0;
}
export interface NetFacts {
  /** The app's own record of what was heard in the turn that has just ended. */
  heard: string;
  /** What Kynex said in that turn and the one before. */
  kynexSaid: string;
  /** The share of the heard words that arrived while Kynex was speaking, or just after: 0 to 1. */
  duringKynex: number;
  /** The tools the voice called in that turn. */
  tools: string[];
}
/** Should the app hand the heard words over itself? */
export function netApplies(now: SignupNow | null, f: NetFacts): boolean {
  if (!now || now.safety || kindOf(now) === "choice") return false;
  // The voice did hand them over, or pressed something for the patient: nothing to catch.
  if (f.tools.includes("signup_said") || f.tools.includes("tap")) return false;
  const heard = f.heard.trim();
  if (!heard) return false;
  // Kynex's own voice coming back: a large piece of what it said, or mostly its words, heard while it spoke.
  if (ownEcho(heard, f.kynexSaid)) return false;
  if (sharedWithKynex(heard, f.kynexSaid) >= 0.7 && f.duringKynex >= 0.5) return false;
  return true;
}
/** The same words must never be saved twice: the voice may still try to hand them over a moment later. */
export function sameWords(a: string, b: string): boolean {
  const x = wordsOf(a).join(" ");
  const y = wordsOf(b).join(" ");
  if (!x || !y) return false;
  if (x === y || x.includes(y) || y.includes(x)) return true;
  const small = x.length < y.length ? x : y;
  const big = new Set((x.length < y.length ? y : x).split(" "));
  const w = small.split(" ");
  return w.filter((t) => big.has(t)).length / w.length >= 0.8;
}
export const NET_ALREADY: SignupHeard = {
  ok: true,
  understood: [],
  not_sure: null,
  next_question: null,
  note: "These words were already taken in by the app itself. Do not pass them on again and do not ask about them. Follow the last [screen] message.",
};
/** What Kynex is told once the app has handed the words over itself. */
export function netTold(r: SignupHeard): string {
  const rule = "The patient's last words were their answer, and you did not hand them over, so the app has taken them in itself. On a sign-up question always call signup_said; never answer the patient with information of your own.";
  if (r.not_sure) return `[screen] ${rule} Now ask this yes or no question, once, and wait: "${r.not_sure}"`;
  if (r.next_question) return `[screen] ${rule} Now ask this, once, as it is written, and wait: "${r.next_question}"`;
  return `[screen] ${rule} Say only a few words now, such as all right.${r.note ? ` ${r.note}` : ""}`;
}

/** Longest answer passed on in one go, in letters. */
export const SIGNUP_MAX = 1200;
/** If the understanding step has not answered in this long, Kynex says so and the patient can use the screen. */
export const SIGNUP_WAIT_MS = 8_000;

export const SIGNUP_NOT_SAVED =
  "Nothing was saved: the answer could not be taken in just now. Tell the patient so plainly in one short sentence, and that they can say it once more or carry on by touch on the screen. Nothing they answered before is lost. Do not say it is noted.";

const NO_SCREEN: SignupNow = { moment: "", question: null, answered: [], still_to_ask: [], safety: false };
const refused = (note: string): SignupHeard => ({ ok: false, understood: [], not_sure: null, next_question: null, note });

/** What the sign-up conversation shows now. Null: it is not on the screen. */
export function signupNow(join: SignupVoice | null = signupVoice.current): SignupNow | null {
  try {
    return join?.now() ?? null;
  } catch {
    return null;
  }
}

const count = (s: string) => s.replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean).length;

/**
 * Kynex's own voice coming back from the phone's speaker, not the patient (the iPhone rule, D-097): the words are a
 * piece of what Kynex has just said, AND a large piece of it (half or more, or a dozen words in a row).
 *
 * A small piece is an answer. The 12-question sign-up reads the choices out ("You can say: some discomfort; some
 * things are hard to do; I can't do my regular activities; ..."), and a patient who answers with one of them is
 * repeating Kynex's own words. (23 Dec 2026, on the real page: "I can't do my regular activities" was thrown away as
 * an echo, and Kynex kept waiting.)
 */
export function ownEcho(words: string, lastSaid: string): boolean {
  if (!isEcho(words, lastSaid)) return false;
  const n = count(words);
  return n >= 12 || n * 2 >= count(lastSaid);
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
  if (kindOf(signupNow(join) ?? NO_SCREEN) === "choice") {
    return refused("This is the first screen: there is no answer to pass on yet. When the patient chooses to talk or to use the screen, press that button with tap.");
  }
  const words = String(text ?? "").trim().slice(0, SIGNUP_MAX);
  if (!words) return refused("There were no words to pass on. Wait for the patient to answer.");
  if (ownEcho(words, lastSaid)) return refused("Those were only your own last words coming back from the phone's speaker, not the patient. Say nothing and keep waiting.");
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
  "Pressed, for the one line that was asked. Say nothing now. The next line is new and NOT answered: wait for the [screen] message, read that line exactly as written, and wait for the patient's own yes or no.";
/**
 * What Kynex is told after a press, when the app can see what the screen shows next (the 12-question sign-up shows
 * Yes and No only on the line it is asking, and sends no message of its own for each line).
 */
export function safetyPressed(next: string | null, yesNoLeft: boolean): string {
  if (next) return `Pressed, for the one line that was asked. The next line is new and NOT answered. Read it aloud now, exactly as written, and wait for the patient's own yes or no: "${next}"`;
  if (yesNoLeft) return SAFETY_PRESSED;
  return "Pressed, for the one line that was asked. No line is waiting for a yes or no now. Call look and tell the patient, in a few words, what the screen asks them to press themselves (for example Continue). Do not press it for them.";
}
export const SAFETY_WAIT =
  "Nothing was pressed. You have already pressed the one answer the patient gave, and they have not answered the line now on the screen. Say nothing at all now and do not read the line again. Wait for the patient's own yes or no.";
export const SAFETY_BY_HAND =
  "Nothing was pressed. On the safety check each line is answered one at a time by voice with a yes or a no, and this button is pressed only by the patient's own hand. Tell the patient they can press that button themselves, or answer the line being asked with yes or no.";

/**
 * A check that comes up over the safety screen (the sign-up page's "Just checking", before an answer that would
 * pause the sign-up). The page does not tell the voice about it, so the app does: without this Kynex did not know
 * the pop-up was there (23 Dec 2026, on the real page: for "No, change my answer" it asked which answer to change).
 */
export function safetyPopUp(text: string, buttons: string[]): string {
  return `[screen] A check has come up over the safety screen. Read it to the patient exactly as written, then wait: "${text}" Its buttons: ${buttons.join(" | ")}. Press one with tap only when the patient gives a clear yes or a clear no to it, or reads the button out, and pass their exact words in said. Otherwise press nothing and say they can press it on the screen.`;
}

/** What Kynex is told after it presses a button of that check. */
export const POP_UP_PRESSED =
  "Pressed. The check has closed. Call look and tell the patient, in a few words, what is on the screen now. If an answer is to be changed, the patient presses that line on the screen themselves.";

/** A tick box on a safety screen (the tap way) is never pressed by voice: a tick says yes to that line. */
export const SAFETY_TICKS_BY_HAND =
  "Nothing was pressed. On this safety screen the lines are ticked by hand. Tell the patient to tick the ones they have felt themselves, or to say talk and you will ask each line one at a time.";

/** "None of these" answers several lines at once, and Continue or Next hands the safety answers in: by hand only. */
const NONE_OF = /^(none\b|इनमें से (कुछ|कोई) नहीं|बाकी में से (कुछ|कोई) नहीं|(continue|next|आगे बढ़ें|आगे)$)/i;

/** Why a press on the safety check is refused, or null if it may go ahead (it must then match a button exactly). */
export function safetyTapRefusal(label: string, pressedSincePatientSpoke: boolean): string | null {
  if (NONE_OF.test(label.trim())) return SAFETY_BY_HAND;
  return pressedSincePatientSpoke ? SAFETY_WAIT : null;
}

/** The first thing Kynex is told when the line opens on a sign-up screen. */
export function signupOpening(now: SignupNow): string {
  const kind = kindOf(now);
  if (kind === "choice") {
    return `[screen] The first sign-up screen is up. Ask this aloud, as it is written: "${now.question ?? "How would you like to take the assessment?"}" Then say in one short sentence that you can talk with them, or they can tap their answers on the screen, and wait. When they choose, press the button that begins "Talk to Kynex" or the button that begins "Answer on the screen" with tap. Press nothing until they have chosen.`;
  }
  if (now.safety) {
    if (kind === "tap") {
      return "[screen] The sign-up safety check is on the screen, and the patient is answering it by hand. Say only a few words to show you are listening. Do not read it out. Tick boxes are never pressed by voice: if the patient speaks an answer to them, tell them to tick the lines themselves, or to say talk and you will ask each line one at a time. Only if the screen shows one line with Yes and No buttons, and the patient says a clear yes or no to it, press that answer with tap, with their exact words in said.";
    }
    return `[screen] The sign-up safety check is on the screen. ${
      now.question
        ? `Read this line aloud exactly as written, then wait for a clear yes or no: "${now.question}"`
        : "Call look, read the line on the screen aloud exactly as written, then wait for a clear yes or no."
    }`;
  }
  const known = now.answered.length ? ` Already answered, never ask about these again: ${now.answered.join("; ")}.` : "";
  if (kind === "tap") {
    return `[screen] The patient is answering the sign-up questions on the screen by tapping (${now.moment}). Say only a few words to show you are listening. Do not read the question out and do not ask it. If they say an answer aloud, pass it on with signup_said, then say only a few words.${known}`;
  }
  if (kind === "review") {
    return `[screen] The end of the sign-up questions is on the screen: what Kynex understood, for the patient to check. Ask once, in a few words, whether it is right, and wait. A correction goes to signup_said, word for word. Only on a clear yes, press "Yes, that's right" with tap.`;
  }
  if (!now.question) return `[screen] The sign-up conversation is on the screen (${now.moment}). Nothing is being asked just now. Say only a few words to show you are listening.${known}`;
  return `[screen] The sign-up conversation is on the screen (${now.moment}). Ask this question aloud, as it is written, and wait: "${now.question}" What the patient says next is their answer: pass it on with signup_said.${known}`;
}
