/** Two choices on the Account page, kept on this phone. */
const GREET = "kynex-greet";
const TEXT = "kynex-text";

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

/** Kynex AI greets the patient on Home once a day, unless switched off. */
export const greetOn = () => read(GREET) !== "off";
export const setGreet = (on: boolean) => write(GREET, on ? "on" : "off");

export const largeText = () => read(TEXT) === "large";
export function applyTextSize(large: boolean = largeText()): void {
  if (large) document.documentElement.dataset.text = "large";
  else delete document.documentElement.dataset.text;
}
export function setLargeText(on: boolean): void {
  write(TEXT, on ? "large" : "normal");
  applyTextSize(on);
}
