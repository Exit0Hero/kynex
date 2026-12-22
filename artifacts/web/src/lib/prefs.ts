/** Two choices on the Account page, kept on this phone. */
const GREET = "kynex-greet";
const TEXT = "kynex-text";
const WAKE = "kynex-wake";

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* private mode: just this page */
  }
}

/** Kynex greets the patient on Home once a day, unless switched off. */
export const greetOn = () => read(GREET) !== "off";
export const setGreet = (on: boolean) => write(GREET, on ? "on" : "off");

/**
 * "Hey Kynex" wake word (project head, 17 Dec 2026): on for every signed-in person, with this switch to turn it off.
 * Kept on this phone, like the other Account choices.
 */
export const WAKE_EVENT = "kynex-wake-pref";
export const wakeOn = () => read(WAKE) !== "off";
export function setWake(on: boolean): void {
  write(WAKE, on ? "on" : "off");
  try {
    window.dispatchEvent(new Event(WAKE_EVENT));
  } catch {
    /* no window: nothing is listening */
  }
}

/**
 * The microphone question for "Hey Kynex" (project head, 22 Dec 2026: "the app is not asking me for microphone
 * permission, so that needs to be corrected"). The approved microphone pop-up comes by itself once per phone for
 * anyone who has not said yes (components/next/Assistant.tsx); this remembers that it has, so it never comes twice.
 */
const MIC_ASKED = "kynex-mic-asked";
export const micAskedAgain = () => read(MIC_ASKED) === "1";
export const markMicAskedAgain = () => write(MIC_ASKED, "1");

export const largeText = () => read(TEXT) === "large";
export function applyTextSize(large: boolean = largeText()): void {
  if (large) document.documentElement.dataset.text = "large";
  else delete document.documentElement.dataset.text;
}
export function setLargeText(on: boolean): void {
  write(TEXT, on ? "large" : "normal");
  applyTextSize(on);
}

/** Test app: after "Restart assessment" the welcome screens play again, so the whole start can be seen. */
export function replayIntro(on: boolean): void {
  try {
    if (on) sessionStorage.setItem("kynex-intro", "1");
    else sessionStorage.removeItem("kynex-intro");
  } catch {
    /* private mode: the intro is simply not replayed */
  }
}
export function introDue(): boolean {
  try {
    return sessionStorage.getItem("kynex-intro") === "1";
  } catch {
    return false;
  }
}
