import { forgetMicAnswers } from "./assistant/mic-ask.ts";

/** Two choices on the Account page, kept on this phone. */
const GREET = "kynex-greet";
const TEXT = "kynex-text";
const WAKE = "kynex-wake-word";
export const WAKE_EVENT = "kynex:wake-word";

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

/** Wake-word detection is opt-in and remains off unless this device has saved consent. */
export const wakeOn = () => read(WAKE) === "on";
export function setWakeOn(on: boolean): boolean {
  try {
    localStorage.setItem(WAKE, on ? "on" : "off");
    window.dispatchEvent(new Event(WAKE_EVENT));
    return true;
  } catch {
    return false;
  }
}

export const largeText = () => read(TEXT) === "large";
export function applyTextSize(large: boolean = largeText()): void {
  if (large) document.documentElement.dataset.text = "large";
  else delete document.documentElement.dataset.text;
}
export function setLargeText(on: boolean): void {
  write(TEXT, on ? "large" : "normal");
  applyTextSize(on);
}

/**
 * Test app: after "Restart assessment" the welcome screens play again, so the whole start can be seen. It also
 * forgets what Kynex has kept about the microphone on this phone, so the person is asked afresh (24 Dec 2026: a
 * phone used for testing never saw the question again).
 */
export function replayIntro(on: boolean): void {
  if (on) forgetMicAnswers();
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

/** Upstream name for setWakeOn; still opt-in (off until this device saves consent). */
export function setWake(on: boolean): void {
  setWakeOn(on);
}
