/**
 * What Kynex can see and touch: the page the patient is looking at.
 *
 * Voice does what a finger does. Kynex reads the visible words, the buttons and the sliders, and presses
 * them for the patient. So every screen works by voice without being wired one by one, and nothing can be
 * done by voice that the screen itself does not offer.
 *
 * Two safety rules are enforced here, not left to the AI:
 * - anything that sends, books, cancels, removes or signs out needs a spoken or tapped "yes" first;
 * - phone numbers, codes, PINs, passwords and consent ticks are never filled or pressed by voice.
 */
import { answerOf } from "./yes-no.ts";

/** Pressing these needs the patient's "yes" first. */
const NEEDS_YES = /(yes, send|send to|send$|sign out|cancel|delete|remove|start again|book|confirm|withdraw|turn off)/i;
/** An address and a payment are done by hand: Kynex closes its microphone on these pages (components/next/Assistant.tsx). */
export const touchOnlyPage = (path: string) => path === "/care/shop/checkout" || path === "/plan/check";
/** Never pressed by voice. */
const TOUCH_ONLY = /(agree|consent|allow qi spine|may be used|set a pin|change pin|fingerprint|call 112)/i;
const PRIVATE_FIELD = /^(password|tel)$/;

const words = (s: string) => s.replace(/\s+/g, " ").trim();
/** Long numbers (mobile numbers, codes) and email addresses never leave the phone. */
export const redact = (s: string) => s.replace(/\+?\d[\d\s-]{6,}\d/g, "[number]").replace(/\S+@\S+\.\S+/g, "[email]");

function visible(el: Element): boolean {
  if (el.closest("[data-kynex-ai], [inert], [aria-hidden='true']")) return false;
  const r = (el as HTMLElement).getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  const style = getComputedStyle(el);
  return style.visibility !== "hidden" && style.display !== "none";
}

function labelOf(el: Element): string {
  const h = el as HTMLElement;
  return words(h.getAttribute("aria-label") || h.innerText || (el as HTMLInputElement).value || h.getAttribute("title") || "");
}

/** When a pop-up is open, only the pop-up is on offer. */
function scope(): ParentNode {
  const dialogs = [...document.querySelectorAll("[role='dialog'], [role='alertdialog']")].filter((d) => !d.closest("[data-kynex-ai]") && visible(d));
  return dialogs.at(-1) ?? document.body;
}

function pressables(): HTMLElement[] {
  return [...scope().querySelectorAll<HTMLElement>("button, a[href], [role='button'], [role='radio'], [role='switch'], summary")].filter(
    (el) => visible(el) && !(el as HTMLButtonElement).disabled,
  );
}

export interface Look {
  page: string;
  text: string;
  buttons: string[];
  chosen: string[];
  sliders: string[];
  fields: string[];
}

export function look(): Look {
  const root = scope();
  const main = root === document.body ? (document.querySelector("main") ?? document.body) : (root as HTMLElement);
  const buttons: string[] = [];
  const chosen: string[] = [];
  for (const el of pressables()) {
    const label = labelOf(el);
    if (!label || buttons.includes(label)) continue;
    buttons.push(redact(label).slice(0, 90));
    if (el.getAttribute("aria-pressed") === "true" || el.getAttribute("aria-checked") === "true") chosen.push(label);
  }
  const sliders = [...root.querySelectorAll<HTMLInputElement>("input[type=range]")]
    .filter(visible)
    .map((s) => `${labelOf(s) || "slider"} (${s.min || 0} to ${s.max || 100}, now ${s.getAttribute("aria-valuetext") || s.value})`);
  const fields = [...root.querySelectorAll<HTMLInputElement>("input, textarea")]
    .filter((f) => visible(f) && !["range", "checkbox", "radio", "hidden"].includes(f.type) && !PRIVATE_FIELD.test(f.type))
    .map((f) => labelOf(f) || f.placeholder || "text box");
  return {
    page: location.pathname,
    text: redact(words((main as HTMLElement).innerText || "")).slice(0, 2500),
    buttons: buttons.slice(0, 40),
    chosen,
    sliders,
    fields,
  };
}

/** A change to what one family member can see or do (family pages, D-104). By voice it always needs a spoken yes (D-117). */
export interface KinChange {
  kind: "access" | "permission" | "allow";
  /** The person's name as the page shows it ("" if the page does not say). */
  name: string;
  /** What the press would do: true gives or allows, false stops. */
  on: boolean;
  what?: "progress" | "reports" | "messages";
}

export type TapResult = { done: true; pressed: string } | { needs_yes: true; label: string; run: () => void; kin?: KinChange } | { done: false; error: string };

/** The buttons on the family pages that give, allow or stop a person's access. Works on the English and Hindi words. */
export function kinButtonKind(label: string): "give" | "stop" | "allow" | null {
  if (/^(save and give access|give access|पहुँच दें|सेव करें और पहुँच दें)$/i.test(label)) return "give";
  if (/^(stop access|पहुँच रोकें)$/i.test(label)) return "stop";
  if (/^(allow|इजाज़त दें)$/i.test(label)) return "allow";
  return null;
}

const permissionOf = (label: string): KinChange["what"] =>
  /progress|प्रगति/i.test(label) ? "progress" : /report|रिपोर्ट/i.test(label) ? "reports" : /message|संदेश/i.test(label) ? "messages" : undefined;

/** What a press on the family pages would change, or null if it is not a family change. */
function kinChangeOf(el: HTMLElement, label: string): KinChange | null {
  if (!location.pathname.startsWith("/kin")) return null;
  const heading = words([...document.querySelectorAll("h1")].find(visible)?.textContent ?? "");
  const isSwitch = el.getAttribute("role") === "switch" || el.hasAttribute("aria-pressed");
  if (isSwitch) {
    const on = el.getAttribute("aria-checked") !== "true" && el.getAttribute("aria-pressed") !== "true";
    const first = document.querySelector("[role='switch']") === el;
    return first ? { kind: "access", name: heading, on } : { kind: "permission", name: heading, on, what: permissionOf(label) };
  }
  const kind = kinButtonKind(label);
  if (!kind) return null;
  if (kind === "allow") {
    // A request card on the Kin page: "Arjun would like to see your progress".
    const line = words(el.closest("section")?.querySelector("b")?.textContent ?? "");
    const name = line.split(/ would like| आपकी /)[0]?.trim() ?? "";
    return { kind: "allow", name: name === line ? "" : name, on: true };
  }
  return { kind: "access", name: heading, on: kind === "give" };
}

/** The question read back to the patient before a family change, in their language. */
export function kinQuestion(k: KinChange, en: boolean): string {
  const n = k.name || (en ? "this person" : "इस व्यक्ति");
  if (en) {
    if (k.kind === "access") return k.on ? `Shall I give ${n} access to your recovery?` : `Shall I stop ${n} seeing your recovery?`;
    if (k.kind === "allow" || k.what === "progress") return k.on ? `Shall I let ${n} see your progress?` : `Shall I stop ${n} seeing your progress?`;
    if (k.what === "reports") return k.on ? `Shall I let ${n} see your session reports?` : `Shall I stop ${n} seeing your session reports?`;
    if (k.what === "messages") return k.on ? `Shall I let ${n} send you messages?` : `Shall I stop ${n} sending you messages?`;
    return `Shall I change what ${n} can do?`;
  }
  if (k.kind === "access") return k.on ? `क्या मैं ${n} को आपकी रिकवरी देखने की पहुँच दे दूँ?` : `क्या मैं ${n} की पहुँच बंद कर दूँ?`;
  const stop = "से रोक दूँ";
  const who = `क्या मैं ${n} को`;
  if (k.kind === "allow" || k.what === "progress") return k.on ? `${who} आपकी प्रगति देखने दूँ?` : `${who} आपकी प्रगति देखने ${stop}?`;
  if (k.what === "reports") return k.on ? `${who} आपकी सेशन रिपोर्ट देखने दूँ?` : `${who} आपकी सेशन रिपोर्ट देखने ${stop}?`;
  if (k.what === "messages") return k.on ? `${who} आपको संदेश भेजने दूँ?` : `${who} आपको संदेश भेजने ${stop}?`;
  return `क्या मैं ${n} के अधिकार बदल दूँ?`;
}

/** True while the "their mobile number" sheet of the family pages is open: giving access needs the number first, typed by touch. */
export function kinNumberSheetOpen(): boolean {
  const el = document.getElementById("kin-mobile");
  return !!el && visible(el);
}

/**
 * Which button the words mean: exact words first, then "starts with", then "contains", always in WHOLE words.
 * (23 Dec 2026: a spoken "no" with no No button on the screen pressed "Report extreme pain: alert your physio now",
 * because "now" contains the letters "no". A piece of a word is never a match.)
 */
export function matchLabel(labels: string[], wanted: string, exactOnly = false): number {
  const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
  const want = plain(wanted);
  if (!want) return -1;
  const all = labels.map(plain);
  const exact = all.indexOf(want);
  if (exact >= 0 || exactOnly) return exact;
  const starts = all.findIndex((l) => `${l} `.startsWith(`${want} `));
  return starts >= 0 ? starts : all.findIndex((l) => ` ${l} `.includes(` ${want} `));
}

/**
 * The safety line being asked now: the words beside the Yes and No buttons, as the screen shows them. The sign-up
 * page puts Yes and No only on the one line it is asking, so this is the line Kynex must read, exactly as written.
 * Null if the screen has no Yes button, or the words beside it cannot be told apart from the rest of the page.
 */
export function askedLine(): string | null {
  const yes = pressables().find((el) => answerOf(labelOf(el)) === "yes");
  let row = yes?.parentElement ?? null;
  for (let up = 0; row && up < 3; up++, row = row.parentElement) {
    const copy = row.cloneNode(true) as HTMLElement;
    // The buttons themselves and small labels over the line ("Kynex is asking") are not part of the line.
    copy.querySelectorAll("button, [role='button'], small").forEach((x) => x.remove());
    const line = words(copy.textContent ?? "");
    if (line) return line.length <= 160 ? line : null;
  }
  return null;
}

/** The pop-up that is open over the page, if any: its words and its buttons. */
export function popUp(): { text: string; buttons: string[] } | null {
  if (scope() === document.body) return null;
  const seen = look();
  return { text: seen.text.slice(0, 600), buttons: seen.buttons };
}

/** A tick box, switch or choice that stays chosen: pressing it says something about the patient. */
const isTick = (el: HTMLElement) => el.hasAttribute("aria-pressed") || el.hasAttribute("aria-checked") || /^(checkbox|switch|radio)$/.test(el.getAttribute("role") ?? "");

/**
 * Presses the button or link whose words match best (see matchLabel). `exactOnly`: only a button with exactly
 * these words (the sign-up safety check, where a "yes" must never land on a nearby button). `ticksByHand`: if
 * given, a tick box is not pressed and this is the reason returned (the safety check: a tick says yes to a line,
 * so by voice only a Yes or No button is ever pressed there).
 */
export function tap(label: string, exactOnly = false, ticksByHand = ""): TapResult {
  if (!words(label)) return { done: false, error: "No button named." };
  const all = pressables().map((el) => ({ el, label: labelOf(el) }));
  const found = all[matchLabel(all.map((x) => x.label), label, exactOnly)];
  if (!found) return { done: false, error: "There is no button with those words on this screen. Call look to see what is there." };
  if (ticksByHand && isTick(found.el) && !answerOf(found.label)) return { done: false, error: ticksByHand };
  if (TOUCH_ONLY.test(found.label)) return { done: false, error: "This one is done by touch only. Ask the patient to press it." };
  const press = () => {
    found.el.scrollIntoView({ block: "center" });
    found.el.click();
  };
  // A change to what family can see or do, asked for by voice, is always confirmed: the switches, and also the buttons
  // that give, allow or stop access (approved voice screens, 11 Dec 2026; the head's D-117, 17 Dec 2026).
  const kin = kinChangeOf(found.el, found.label);
  if (kin) return { needs_yes: true, label: found.label, run: press, kin };
  if (found.el.hasAttribute("data-needs-yes") || NEEDS_YES.test(found.label)) return { needs_yes: true, label: found.label, run: press };
  press();
  return { done: true, pressed: found.label };
}

/** Sets a value on an input the way typing would, so the page notices. */
function setValue(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

export function setSlider(value: number, label?: string): { done: boolean; error?: string } {
  const sliders = [...scope().querySelectorAll<HTMLInputElement>("input[type=range]")].filter(visible);
  const want = label?.toLowerCase();
  const el = (want && sliders.find((s) => labelOf(s).toLowerCase().includes(want))) || sliders[0];
  if (!el) return { done: false, error: "There is no slider on this screen." };
  const v = Math.max(Number(el.min || 0), Math.min(Number(el.max || 100), Math.round(value)));
  el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
  setValue(el, String(v));
  // Screens that save when the finger lifts.
  el.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
  return { done: true };
}

export function fill(field: string, text: string): { done: boolean; error?: string } {
  const want = field.toLowerCase();
  const all = [...scope().querySelectorAll<HTMLInputElement>("input, textarea")].filter(
    (f) => visible(f) && !["range", "checkbox", "radio", "hidden"].includes(f.type) && !PRIVATE_FIELD.test(f.type) && f.autocomplete !== "one-time-code" && f.inputMode !== "tel",
  );
  const el = all.find((f) => `${labelOf(f)} ${f.placeholder}`.toLowerCase().includes(want)) ?? (all.length === 1 ? all[0] : undefined);
  if (!el) return { done: false, error: "There is no such text box, or it is one that must be typed by hand." };
  el.focus();
  setValue(el, text.slice(0, 500));
  el.blur();
  return { done: true };
}

export function scrollPage(direction: "up" | "down"): void {
  window.scrollBy({ top: (direction === "down" ? 1 : -1) * window.innerHeight * 0.7, behavior: "smooth" });
}

/* ------------------------------------------------------------------ the exercise screen's own controls */

export type ExerciseAction = "pause" | "resume" | "skip_rest" | "stop";
let exercise: ((action: ExerciseAction) => boolean) | null = null;

/** The camera screen registers itself here while it is up, so "pause" and "stop" can reach it. */
export function onExerciseVoice(handler: (action: ExerciseAction) => boolean): () => void {
  exercise = handler;
  return () => {
    if (exercise === handler) exercise = null;
  };
}

export function exerciseAction(action: ExerciseAction): boolean {
  return exercise ? exercise(action) : false;
}

export const inExercise = () => exercise !== null;
