/**
 * What Kynex AI can see and touch: the page the patient is looking at.
 *
 * Voice does what a finger does. Kynex AI reads the visible words, the buttons and the sliders, and presses
 * them for the patient. So every screen works by voice without being wired one by one, and nothing can be
 * done by voice that the screen itself does not offer.
 *
 * Two safety rules are enforced here, not left to the AI:
 * - anything that sends, books, cancels, removes or signs out needs a spoken or tapped "yes" first;
 * - phone numbers, codes, PINs, passwords and consent ticks are never filled or pressed by voice.
 */

/** Pressing these needs the patient's "yes" first. */
const NEEDS_YES = /(yes, send|send to|send$|sign out|cancel|delete|remove|start again|book|confirm|withdraw|turn off)/i;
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

export type TapResult = { done: true; pressed: string } | { needs_yes: true; label: string; run: () => void } | { done: false; error: string };

/** Presses the button or link whose words match best. Exact words first, then "starts with", then "contains". */
export function tap(label: string): TapResult {
  const want = words(label).toLowerCase();
  if (!want) return { done: false, error: "No button named." };
  const all = pressables().map((el) => ({ el, label: labelOf(el) }));
  const found =
    all.find((x) => x.label.toLowerCase() === want) ??
    all.find((x) => x.label.toLowerCase().startsWith(want)) ??
    all.find((x) => x.label.toLowerCase().includes(want));
  if (!found) return { done: false, error: "There is no button with those words on this screen. Call look to see what is there." };
  if (TOUCH_ONLY.test(found.label)) return { done: false, error: "This one is done by touch only. Ask the patient to press it." };
  const press = () => {
    found.el.scrollIntoView({ block: "center" });
    found.el.click();
  };
  // A change to what family can see, asked for by voice, is always confirmed (approved voice screens, 11 Dec 2026).
  const familySwitch = location.pathname.startsWith("/kin") && (found.el.getAttribute("role") === "switch" || found.el.hasAttribute("aria-pressed"));
  if (familySwitch || NEEDS_YES.test(found.label)) return { needs_yes: true, label: found.label, run: press };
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
