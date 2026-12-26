/**
 * THE DETAILED ASSESSMENT (approved by the project head on 26 Dec 2026: "Build as drawn"): 22 questions in four short
 * parts, asked after the 12 sign-up questions, by talking or by tapping. They are the fields of the doctor's
 * assessment document that a patient can answer and that the 12 do not already ask.
 *
 * ONE LIST, TWO WAYS IN. Each question has one id and one saved answer, whichever place asks it: the assessment (all
 * together, in parts) or, for someone who pressed "Later", one small card a day on Home. Whichever asks first, the
 * other skips it. Questions the published sheet already has keep the sheet's id ("4.7"); the new ones are "d1" to "d21".
 *
 * NO ALGORITHM HERE. Nothing in this file works out a condition, a score, a severity or a number of weeks. Answers are
 * saved, with the version of the list and the date, for the physio.
 *
 * STILL TO BE CONFIRMED BY THE DOCTOR: the choices marked `proposed` (the document gives none), and the safety lines
 * of d15 with what a yes does. Until then a yes is saved and flagged for the physio, and nothing is blocked.
 */
import type { Answers, Question, SafetyResult } from "./logic.ts";
import { NONE, twelveFor, type Answers12 } from "./twelve.ts";

export const DETAILED_VERSION = 1;
/** The longest answer in the patient's own words. */
export const OWN_MAX = 100;

export const DETAILED_IDS = ["d1", "2.6", "d3", "d4", "d5", "d6", "d7", "2.11", "d9", "4.7", "d11", "d12", "d13", "d14", "d15", "d16", "6.1", "5.3", "d19", "d20", "d21", "7.1"] as const;
export type IdD = (typeof DETAILED_IDS)[number];
export const isDetailed = (id: string): id is IdD => (DETAILED_IDS as readonly string[]).includes(id);
/** The ones the published sheet also has: the same id, so the same saved answer. */
export const FROM_SHEET = DETAILED_IDS.filter((id) => id.includes("."));

/** An answer in the patient's own words, beside the choices ("Something else"). */
export interface Own {
  other: string;
}
export const isOwn = (v: unknown): v is Own => typeof v === "object" && v !== null && typeof (v as Own).other === "string";

export interface DQ {
  id: IdD;
  /** 1 to 4. */
  part: number;
  /** The question in plain English. The app holds the wording the patient sees, in both languages. */
  prompt: string;
  /** number: 0 to 10. one: tap one answer. many: choose all that apply. goal: one of the goals, or their own. */
  kind: "number" | "one" | "many" | "goal";
  options: string[];
  /** The choice that means none of the others; it is never chosen together with another. */
  none: string | null;
  /** "Something else" may be answered in the patient's own words. */
  other: boolean;
  /** Read as written and answered on the screen, never filled from what was said. */
  safety: boolean;
  /** What the 12 already know about this, so the question can say so ("You already told me about sitting"). */
  told: string[];
}

export const WRITE_OWN = "Write my own";

type Def = Omit<DQ, "none" | "other" | "safety" | "told" | "options"> & Partial<DQ> & { proposed?: true };
const LIST: Def[] = [
  // Part 1. Your pain.
  { id: "d1", part: 1, kind: "number", prompt: "How bad is the pain when you rest?" },
  { id: "2.6", part: 1, kind: "number", prompt: "How bad is it at its worst?" },
  { id: "d3", part: 1, kind: "one", proposed: true, prompt: "When something brings on the pain, how soon does it start?", options: ["Straight away", "Within 5 minutes", "5 to 30 minutes", "After more than 30 minutes"] },
  { id: "d4", part: 1, kind: "one", proposed: true, prompt: "Once it starts, how long does it take to settle?", options: ["Within 5 minutes", "5 to 30 minutes", "30 minutes to 2 hours", "Longer"] },
  { id: "d5", part: 1, kind: "many", prompt: "Besides pain, what do you feel there?", options: ["Stiffness", "Heaviness", "Tingling", "Numbness"], none: NONE },
  { id: "d6", part: 1, kind: "many", prompt: "Does any of these also make it worse?", options: ["Twisting", "Coughing or sneezing"], none: NONE, other: true },
  { id: "d7", part: 1, kind: "many", prompt: "Does any of these also ease it?", options: ["Heat", "Medicine"], none: NONE, other: true },
  // Part 2. Your day and night.
  { id: "2.11", part: 2, kind: "one", prompt: "When is the pain worst?", options: ["Morning", "Afternoon", "Evening", "Night", "No pattern"] },
  { id: "d9", part: 2, kind: "one", proposed: true, prompt: "Are you stiff when you wake up?", options: ["No", "Up to 30 minutes", "30 to 60 minutes", "More than an hour"] },
  { id: "4.7", part: 2, kind: "one", prompt: "Does the pain affect your sleep?", options: ["No, I sleep well", "Pain wakes me sometimes", "Pain wakes me most nights"] },
  { id: "d11", part: 2, kind: "one", prompt: "After you rest, how is the pain?", options: ["Better", "Worse", "No change"] },
  { id: "d12", part: 2, kind: "one", prompt: "After you move about, how is the pain?", options: ["Better", "Worse", "No change"] },
  // Part 3. Your health.
  { id: "d13", part: 3, kind: "one", proposed: true, prompt: "Have you had this kind of pain before?", options: ["No, this is the first time", "Once", "A few times", "It keeps coming back"] },
  { id: "d14", part: 3, kind: "many", prompt: "Do you also have any of these?", options: ["High blood pressure", "A heart condition"], none: NONE, other: true },
  { id: "d15", part: 3, kind: "many", proposed: true, safety: true, prompt: "Do any of these apply to you?", options: ["Steroid medicines for a long time", "An illness or treatment that lowers your immunity", "Drugs taken by injection"], none: NONE },
  { id: "d16", part: 3, kind: "many", proposed: true, prompt: "Have you had an operation before, or has a doctor suggested treatment?", options: ["An operation more than a year ago", "Doctor suggested surgery", "Doctor suggested injections", "Doctor suggested another treatment"], none: NONE },
  { id: "6.1", part: 3, kind: "many", prompt: "Have you had any scans or tests for this?", options: ["X-ray", "MRI", "CT", "Blood tests"], none: "None" },
  // Part 4. Your life and goals.
  { id: "5.3", part: 4, kind: "one", prompt: "What does a normal day look like for you?", options: ["Mostly sitting, over 8 hours", "Sitting 4 to 8 hours, some walking", "On my feet a lot", "Heavy physical work"] },
  { id: "d19", part: 4, kind: "one", prompt: "How stressful is your work?", options: ["Low", "Medium", "High", "I do not work"] },
  { id: "d20", part: 4, kind: "many", proposed: true, prompt: "What do you enjoy in your free time?", options: ["Walking", "Sport", "Gym or yoga", "Gardening"], other: true },
  { id: "d21", part: 4, kind: "one", proposed: true, prompt: "What would you like to do first, without pain?", options: ["Sit for 30 minutes", "Sleep through the night", "Walk for 30 minutes", "Climb stairs easily"], other: true },
  { id: "7.1", part: 4, kind: "goal", prompt: "What is your big goal: one thing you want to do again without pain?", options: [WRITE_OWN] },
];
export const PARTS = [1, 2, 3, 4] as const;

const picksOf = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x !== NONE) : []);

/**
 * The 22 questions for this patient. `sheet` gives the choices of the published questions, so an edit there shows
 * here too. What the 12 have already been told is left out of the choices, and named in `told`.
 */
export function detailedFor(answers: Answers, sheet: Question[] = []): DQ[] {
  const s3 = picksOf(answers.s3).join(" ").toLowerCase();
  const s5q = twelveFor(answers as Answers12).find((q) => q.id === "s5")!;
  return LIST.map((d) => {
    const { proposed: _doctor, ...rest } = d;
    const none = d.none ?? null;
    const published = d.id.includes(".") && d.kind !== "number" ? sheet.find((q) => q.questionId === d.id && q.active)?.options : undefined;
    let options = published?.length ? published : [...(d.options ?? []), ...(none ? [none] : [])];
    let told: string[] = [];
    if (d.id === "d5") options = options.filter((o) => !((o === "Tingling" && s3.includes("tingling")) || (o === "Numbness" && s3.includes("numbness"))));
    if (d.id === "d6") {
      told = picksOf(answers.s5);
      if (s5q.options.includes("Twisting")) options = options.filter((o) => o !== "Twisting");
    }
    if (d.id === "d7") told = picksOf(answers.s6);
    return { ...rest, options, none, other: d.other ?? false, safety: d.safety ?? false, told };
  });
}

type Checked = { ok: true; value: unknown } | { ok: false; message: string };
/** Every choice a question can hold, also one no longer offered to this patient, so a saved answer stays an answer. */
const fullOptions = (q: DQ) => new Set([...q.options, ...(LIST.find((d) => d.id === q.id)?.options ?? [])]);

function own(v: unknown): Own | null {
  if (!isOwn(v)) return null;
  const other = v.other.replace(/\s+/g, " ").trim();
  return other && other.length <= OWN_MAX ? { other } : null;
}

/** Checks an answer against its question. */
export function checkD(q: DQ, value: unknown): Checked {
  const options = fullOptions(q);
  const tooLong: Checked = { ok: false, message: `Write it in up to ${OWN_MAX} characters.` };
  if (q.kind === "number") return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 10 ? { ok: true, value } : { ok: false, message: "Choose a number from 0 to 10." };
  if (q.kind === "goal") {
    const v = value as { choice?: unknown; text?: unknown } | null;
    if (typeof v !== "object" || v === null || typeof v.choice !== "string" || !options.has(v.choice)) return { ok: false, message: "Pick a goal." };
    if (v.choice !== WRITE_OWN) return { ok: true, value: { choice: v.choice } };
    const text = own({ other: v.text });
    return text ? { ok: true, value: { choice: WRITE_OWN, text: text.other } } : tooLong;
  }
  if (q.kind === "one") {
    if (q.other && isOwn(value)) {
      const v = own(value);
      return v ? { ok: true, value: v } : tooLong;
    }
    return typeof value === "string" && options.has(value) ? { ok: true, value } : { ok: false, message: "Pick one of the choices." };
  }
  if (!Array.isArray(value) || value.length === 0 || value.length > 12) return { ok: false, message: "Pick from the choices." };
  const picked: (string | Own)[] = [];
  for (const v of value as unknown[]) {
    if (isOwn(v)) {
      const mine = q.other ? own(v) : null;
      if (!mine) return q.other ? tooLong : { ok: false, message: "Pick from the choices." };
      if (picked.some(isOwn)) return { ok: false, message: "Write it in one answer." };
      picked.push(mine);
    } else if (typeof v === "string" && options.has(v)) {
      if (!picked.includes(v)) picked.push(v);
    } else return { ok: false, message: "Pick from the choices." };
  }
  if (q.none && picked.includes(q.none) && picked.length > 1) return { ok: false, message: `"${q.none}" cannot be chosen together with another choice.` };
  return { ok: true, value: picked };
}

/** What the earlier question about surgery and advice (6.7) already answers of d16. */
const FROM_67: Record<string, string> = {
  "A doctor suggested surgery": "Doctor suggested surgery",
  "A doctor suggested injections": "Doctor suggested injections",
  "A doctor suggested another treatment plan": "Doctor suggested another treatment",
  "None of these": NONE,
};

/** The answers to the 22, from everything saved for this patient. */
export function answersD(all: Answers, sheet: Question[] = []): Partial<Record<IdD, unknown>> {
  const out: Partial<Record<IdD, unknown>> = {};
  for (const q of detailedFor(all, sheet)) {
    const v = all[q.id];
    if (v !== undefined && v !== null && checkD(q, v).ok) out[q.id] = v;
  }
  // Someone asked 6.7 before (on Home, or aloud at sign-up) is not asked d16 again, as far as it says the same. "I have
  // had surgery" says no more than question 11 does unless that one said there was none in the last year.
  if (out.d16 === undefined && Array.isArray(all["6.7"])) {
    const had = (all["6.7"] as unknown[]).map(String);
    const same = had.map((v) => (v === "I have had surgery" && all.s11 === "No surgery" ? "An operation more than a year ago" : FROM_67[v])).filter((v): v is string => !!v);
    if (same.length && same.length === had.length) out.d16 = same;
  }
  return out;
}

export interface PartView {
  n: number;
  ids: IdD[];
  done: boolean;
}
export function partsOf(answers: Partial<Record<IdD, unknown>>): PartView[] {
  return PARTS.map((n) => {
    const ids = LIST.filter((d) => d.part === n).map((d) => d.id);
    return { n, ids, done: ids.every((id) => answers[id] !== undefined) };
  });
}

/**
 * The safety question (d15). Until the doctor confirms it: a yes is saved and flagged for the physio, the same as the
 * other warning answers of the test build. It never stops the assessment and never blocks a session.
 */
export function safetyD(q: DQ, value: unknown): SafetyResult | null {
  if (!q.safety || !Array.isArray(value)) return null;
  return value.some((v) => v !== q.none) ? { kind: "alert", stop: false } : null;
}

/** The app's test accounts and everyone else: whether this patient has a QI Spine centre to go to. */
const CENTRE_CITIES = /\b(mumbai|bombay|thane|delhi|noida|gurgaon|gurugram|bengaluru|bangalore|pune|hyderabad|secunderabad)\b|मुंबई|ठाणे|दिल्ली|नोएडा|गुड़गाँव|गुरुग्राम|बेंगलुरु|पुणे|हैदराबाद/i;
/**
 * "centre": they are seen at a centre, so the assessment ends with booking the visit. "app": no centre in their city,
 * so it ends with the camera movement test and a video call. ONE PLACE TO CHANGE: when the location step is built
 * (D-196), the journey the patient chose there replaces the guess from the city on the profile.
 */
export function journeyOf(person: { origin: string | null; city: string | null }): "centre" | "app" {
  return person.origin === "centre" || CENTRE_CITIES.test(person.city ?? "") ? "centre" : "app";
}
