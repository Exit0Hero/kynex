/**
 * When Kynex asks for the microphone (project head, 24 Dec 2026, about the live app on an Android phone: "Its not
 * asking me for the mic permission"; the same was said on 22 Dec, so the first fix was not enough).
 *
 * What was wrong: the approved pop-up came once per phone for ever, and it was counted as "asked" before anyone
 * pressed anything, so a reload, a closed app or one old "Not now" meant it never came again. The app also trusted
 * its own saved answer over the phone, and nothing was cleared for a new account or after "Start again".
 *
 * The rule now: THE PHONE'S REAL STATE DECIDES, every time.
 * - The phone allows the microphone: listen. No pop-up.
 * - The phone has not been asked (or cannot say): the approved pop-up, which explains why and then lets the phone
 *   ask. Someone who has already said yes to Kynex on this phone, in this account, is not shown the pop-up again:
 *   the phone's own question comes on their first touch (an iPhone forgets its answer every time the app is opened).
 * - The phone blocks it: the approved "I cannot hear you" message, with how to turn it on.
 * - "Not now" (or a no to the phone's own question) is respected for the rest of that day, then asked again. It
 *   counts only when a button was pressed. A new account, "Start again", or switching "Hey Kynex" on in Account
 *   clears it.
 * Where it may come up is decided by the caller (components/next/Assistant.tsx): never over a safety question, an
 * exercise, a video or another pop-up.
 */

/** What the phone says about the microphone for this app. "unknown": this phone cannot say. */
export type PhoneMic = "granted" | "prompt" | "denied" | "unknown";

/**
 * "listen": open the quiet microphone now. "phone": let the phone ask its own question, on the first touch.
 * "popup": show the approved pop-up. "blocked": show the "I cannot hear you" message. "nothing": leave it for today.
 */
export type MicStep = "listen" | "phone" | "popup" | "blocked" | "nothing";

export interface MicFacts {
  /** This person has said yes to the microphone for Kynex on this phone (the pop-up, or the Kynex button). */
  saidYes: boolean;
  /** They pressed "Not now", or said no to the phone, earlier today. */
  putOffToday: boolean;
}

export function micStep(phone: PhoneMic, facts: MicFacts): MicStep {
  if (phone === "granted") return "listen";
  if (phone === "denied") return facts.putOffToday ? "nothing" : "blocked";
  // "prompt" or "unknown": the phone has to ask before Kynex can listen.
  if (facts.saidYes) return "phone";
  return facts.putOffToday ? "nothing" : "popup";
}

/** The day on this phone's own clock, such as "2026-12-24": "the rest of that day" ends at the person's midnight. */
export function localDay(now: Date = new Date()): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

const LATER = "kynex-mic-later";
const YES = "kynex-mic-yes";

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const store = (): Store | null => {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
};
function readMap(key: string, s: Store | null): Record<string, string> {
  try {
    const v = JSON.parse(s?.getItem(key) ?? "{}") as unknown;
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, string>) : {};
  } catch {
    return {};
  }
}
function writeMap(key: string, map: Record<string, string>, s: Store | null): void {
  try {
    s?.setItem(key, JSON.stringify(map));
  } catch {
    /* private mode: it is simply asked again next time */
  }
}

/** Each answer is kept for one account on this phone, so a new account is asked afresh. */
export const micPutOffToday = (account: string, today = localDay(), s = store()): boolean => readMap(LATER, s)[account] === today;
/** A button was pressed that means "not now": not asked again today. Only the latest day is kept. */
export function putMicOff(account: string, today = localDay(), s = store()): void {
  writeMap(LATER, { ...readMap(LATER, s), [account]: today }, s);
}
export const micSaidYes = (account: string, s = store()): boolean => readMap(YES, s)[account] === "1";
export function saveMicYes(account: string, yes: boolean, s = store()): void {
  const map = readMap(YES, s);
  if (yes) map[account] = "1";
  else delete map[account];
  writeMap(YES, map, s);
}
/**
 * Asked afresh. With an account: the person switched "Hey Kynex" on in Account, so today's "Not now" no longer
 * holds. Without: "Start again" on this phone, which forgets every microphone answer Kynex has kept.
 */
export function forgetMicAnswers(account?: string, s = store()): void {
  if (account === undefined) {
    try {
      s?.removeItem(LATER);
      s?.removeItem(YES);
      // The flag of the first rule (once per phone, for ever) is no longer read; it is cleared so it cannot mislead.
      s?.removeItem("kynex-mic-asked");
    } catch {
      /* private mode */
    }
    return;
  }
  const later = readMap(LATER, s);
  delete later[account];
  writeMap(LATER, later, s);
}

/**
 * May the pop-up (or the "I cannot hear you" message) come up on this page right now? Never on an exercise, the
 * voice trial, the permissions page, the plan steps or the shop's address and payment. On the sign-up only for someone answering by talking, on a question that is
 * not a safety question. Never over a safety question, the stop page, the check at the end, or the first screen
 * (where choosing "Talk to Kynex" asks the phone itself). And not for someone who has just chosen to read and tap
 * ("Answer on the screen"): they are asked on Home after the sign-up, or the moment they choose to talk.
 */
export function mayAskHere(path: string, signup: { safety: boolean; kind?: string } | null): boolean {
  if (["/session", "/talk", "/permissions", "/plan", "/care/shop/checkout"].some((p) => path.startsWith(p)) || path.endsWith("/try")) return false;
  if (path.startsWith("/questionnaire")) return signup !== null && !signup.safety && (signup.kind ?? "talk") === "talk";
  return true;
}
