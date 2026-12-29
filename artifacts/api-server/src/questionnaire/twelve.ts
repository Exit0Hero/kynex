/**
 * THE 12 SIGN-UP QUESTIONS (project head, 23 Dec 2026: "This is the list of questions"; choices approved the same day).
 *
 * Twelve. Upstream switched questions 2 and 3, the safety check, off for the time being (project head, 29 Dec 2026);
 * in this fork they stay asked unless KYNEX_SAFETY_CHECK=off (safetyAsked in switch.ts). Counted "1 of 10" (or "1 of 12" with them), asked either by talking to Kynex or by tapping on the screen. Gender, age, height
 * and weight are one short "About you" screen before question 1 and are not counted.
 *
 * NO ALGORITHM HERE (the head: "Let's not use the algo right now. Just have this logic: let's have this information
 * saved and kept"). Nothing in this file works out a condition, a percentage, a severity or a number of weeks. It only
 * says what is asked, which answers are valid, and the two safety rules agreed for the test build.
 *
 * Every answer is kept in questionnaire_answers under the ids "s1" to "s12", with the date, and with set_version
 * holding TWELVE_VERSION (the version of this list, not of the question sheet). Raise TWELVE_VERSION whenever a
 * question or a choice changes, so a saved answer always says which wording it was given against.
 */
import type { Question, SafetyResult } from "./logic.ts";
import { safetyAsked } from "./switch.ts";

/** 2 (26 Dec 2026): questions 5, 6 and 7 also take an answer in the patient's own words ("Something else"). */
export const TWELVE_VERSION = 2;

/** The longest answer in the patient's own words. */
export const OWN_MAX = 100;
/** An answer in the patient's own words, beside the choices ("Something else"). */
export interface Own {
  other: string;
}
export const isOwn = (v: unknown): v is Own => typeof v === "object" && v !== null && typeof (v as Own).other === "string";
/** The patient's own words, tidied; null when there are none, or too many. */
export function own(v: unknown): Own | null {
  if (!isOwn(v)) return null;
  const other = v.other.replace(/\s+/g, " ").trim();
  return other && other.length <= OWN_MAX ? { other } : null;
}

export const NONE = "None of these";
export const SPINE = ["Neck", "Upper back", "Lower back"] as const;
export const JOINTS = ["Hip", "Shoulder", "Knee", "Elbow", "Wrist", "Ankle"] as const;
export const PLACES: readonly string[] = [...SPINE, ...JOINTS];
export type SpinePlace = (typeof SPINE)[number];
const isSpine = (p: string): p is SpinePlace => (SPINE as readonly string[]).includes(p);

/** Question 1, after a spine place: the exact spot. */
export const SPOTS: Record<SpinePlace, string[]> = {
  Neck: ["Centre of the neck", "One side", "Spreads to the arm, above the elbow", "Spreads to the hand, below the elbow", "Head or face"],
  "Upper back": ["Between the shoulder blades", "One side of the spine", "Spreads to the chest", "The whole upper back"],
  "Lower back": ["Centre, or the whole lower back", "One side", "Spreads to the buttock", "Spreads below the knee"],
};
/** Question 1: how bad it is at that place. */
export const LEVELS = ["Low: some discomfort", "Some things are hard to do", "I can't do my regular activities", "I am in bed and can't move"];

/** Question 2 (safety). */
export const BLADDER = "A change in bladder or bowel control";
export const NUMB = "Numbness around the private parts, buttocks or inner thighs";
export const Q2 = [
  "Weight loss, or loss of appetite",
  "Fever, chills or night sweats",
  "Night pain that no position eases",
  "A recent bad fall, accident or injury",
  BLADDER,
  NUMB,
  "Weakness in arms or legs that is getting worse",
  "Loss of balance",
  "Feeling dizzy or unsteady",
];
/** Question 3 (safety): a short list for each spine area that hurts. For joints only, a plain yes or no. */
export const Q3: Record<SpinePlace, string[]> = {
  Neck: ["Arm pain, numbness or tingling", "Headaches", "Clumsy or weak hands", "Both hands affected"],
  "Upper back": ["Pain with deep breathing", "A curve in the spine", "Numbness around the ribs", "Chest wall pain", "Band-like tightness"],
  "Lower back": ["Leg pain", "Leg numbness or tingling", "Leg weakness", "Difficulty walking distances"],
};
export const Q4 = ["Less than 2 weeks", "2 to 6 weeks", "6 weeks to 3 months", "3 to 12 months", "More than a year"];
/** Questions 5 and 6: the general list. Question 5 uses the area's own list for the neck and the upper back. */
export const MOVES = ["Sitting", "Bending", "Standing", "Walking", "Lying down", "Carrying weight"];
export const Q5_AREA: Partial<Record<SpinePlace, string[]>> = {
  Neck: ["Looking up", "Looking down", "Turning my head", "Staying in one position for long", "Lying down or sleeping"],
  "Upper back": ["Sitting for long", "Bending forward", "Twisting", "Deep breathing"],
};
export const Q7 = ["Bending", "Lifting", "A fall or an accident"];
export const Q8 = ["Got better", "Stayed the same", "Got worse"];
export const Q9 = ["Comes and goes", "Always there"];
export const NO_MEDICINE = "I am not on any medicine";
export const Q10 = ["Heart medicines", "Painkillers", "Antidepressants", "Other medicines"];
export const Q11 = ["Spine surgery", "Other surgery", "No surgery"];
export const Q12 = ["Severe osteoporosis", "Stroke", "Diabetes", "Cancer", "Thyroid"];

export type Id12 = "s1" | "s2" | "s3" | "s4" | "s5" | "s6" | "s7" | "s8" | "s9" | "s10" | "s11" | "s12";
export const IDS: Id12[] = ["s1", "s2", "s3", "s4", "s5", "s6", "s7", "s8", "s9", "s10", "s11", "s12"];
export const is12 = (id: string): id is Id12 => (IDS as string[]).includes(id);

/** One place that hurts, as question 1 keeps it. While the patient is still answering, spot and level may be missing. */
export interface Hurt {
  place: string;
  spot?: string;
  level?: string;
}

export interface Q12 {
  id: Id12;
  /** Its place among the questions that are asked: 1, 2, 3... */
  n: number;
  /** The question in plain English. The app holds the wording the patient sees, in both languages. */
  prompt: string;
  /** places: question 1. one: tap one answer. many: tick all that apply. */
  kind: "places" | "one" | "many";
  options: string[];
  /** The same choices under the place they belong to, where a question shows more than one list. */
  groups: { title: string; options: string[] }[];
  /** The choice that means none of the others; it is never ticked together with another. */
  none: string | null;
  /** "Something else" is offered: one answer may be the patient's own words, saved as { other }. Never on a safety question. */
  other: boolean;
  /** A safety question: read aloud as written, answered line by line, never filled from what was said. */
  safety: boolean;
}

export type Answers12 = Partial<Record<Id12, unknown>>;

/** The places ticked in question 1, in the order they were ticked. */
export function placesOf(answers: Answers12): string[] {
  const v = answers.s1;
  return Array.isArray(v) ? v.map((h) => (h as Hurt)?.place).filter((p): p is string => typeof p === "string" && PLACES.includes(p)) : [];
}

/** What makes it worse, what makes it better, what brought it on: no list can name everything. */
const OWN_WORDS = [5, 6, 7];

/** The questions asked of this patient, numbered in the order they are asked. The safety check only when it is on. */
export const twelveFor = (answers: Answers12): Q12[] =>
  allTwelve(answers)
    .filter((q) => !q.safety || safetyAsked())
    .map((q, i) => ({ ...q, n: i + 1 }));

/** All twelve, asked or not. Questions 3 and 5 take their choices from the places ticked in question 1. */
export function allTwelve(answers: Answers12): Q12[] {
  const places = placesOf(answers);
  const spine = (SPINE as readonly string[]).filter((p) => places.includes(p)) as SpinePlace[];
  const q = (n: number, prompt: string, kind: Q12["kind"], options: string[], none: string | null = null, safety = false, groups: Q12["groups"] = []): Q12 => ({
    id: `s${n}` as Id12,
    n,
    prompt,
    kind,
    options: none ? [...options, none] : options,
    groups,
    none,
    other: OWN_WORDS.includes(n),
    safety,
  });

  // Question 3: a list for each spine area ticked. With no spine area (joints only, or before question 1), yes or no.
  const q3groups = spine.map((p) => ({ title: p, options: Q3[p] }));
  const q3 = spine.length
    ? q(3, "Do you have any of these?", "many", q3groups.flatMap((g) => g.options), NONE, true, q3groups)
    : q(3, "Have you felt heaviness, pain, tingling, numbness or weakness in your arms or legs?", "one", ["Yes", "No"], null, true);

  // Question 5: the neck and the upper back have their own lists; the lower back and every joint use the general one.
  const q5groups: Q12["groups"] = [];
  for (const p of spine) if (Q5_AREA[p]) q5groups.push({ title: p, options: Q5_AREA[p]! });
  const general = places.filter((p) => !Q5_AREA[p as SpinePlace]);
  if (general.length || q5groups.length === 0) q5groups.push({ title: general.join(", "), options: MOVES });

  return [
    q(1, "Where does it hurt, and how bad is it there?", "places", [...PLACES]),
    q(2, "Have you felt any of these?", "many", Q2, NONE, true),
    q3,
    q(4, "How long have you had this pain?", "one", Q4),
    q(5, "What makes your pain worse?", "many", q5groups.flatMap((g) => g.options), NONE, false, q5groups.length > 1 ? q5groups : []),
    q(6, "What makes your pain better?", "many", MOVES, NONE),
    q(7, "What brought on the pain the first time?", "many", Q7, NONE),
    q(8, "Since it started, has your condition got better or worse?", "one", Q8),
    q(9, "Does your pain come and go, or is it always there?", "one", Q9),
    q(10, "Are you taking any medicines at present?", "many", Q10, NO_MEDICINE),
    q(11, "Have you had any surgery in the last year?", "one", Q11),
    q(12, "Has a doctor told you that you have any of these?", "many", Q12, NONE),
  ];
}

/** Whether a saved answer fully answers its question (question 1 needs a level for each place, and a spot for a spine place). */
export function complete(q: Q12, value: unknown): boolean {
  if (value === undefined || value === null) return false;
  if (q.kind === "places") {
    return Array.isArray(value) && value.length > 0 && (value as Hurt[]).every((h) => !!h.level && (!isSpine(h.place) || !!h.spot));
  }
  if (q.kind === "one") return typeof value === "string" && q.options.includes(value);
  return Array.isArray(value) && value.length > 0 && value.every((v) => (typeof v === "string" ? q.options.includes(v) : q.other && isOwn(v)));
}

/** The first question still to ask, or null when all of them are answered. */
export function next12(answers: Answers12): Q12 | null {
  return twelveFor(answers).find((q) => !complete(q, answers[q.id])) ?? null;
}

type Checked = { ok: true; value: unknown } | { ok: false; message: string };

/**
 * Checks an answer against its question. `partial` lets question 1 be kept while the spot or the level is still to
 * come (the talk way asks them one after the other); everything else must be a whole answer.
 */
export function check12(q: Q12, value: unknown, partial = false): Checked {
  if (q.kind === "places") {
    if (!Array.isArray(value) || value.length === 0 || value.length > PLACES.length) return { ok: false, message: "Tap each place that hurts." };
    const out: Hurt[] = [];
    for (const raw of value as Hurt[]) {
      const place = typeof raw?.place === "string" ? raw.place : "";
      if (!PLACES.includes(place) || out.some((h) => h.place === place)) return { ok: false, message: "Tap each place that hurts." };
      const h: Hurt = { place };
      if (isSpine(place)) {
        if (raw.spot !== undefined && !SPOTS[place].includes(raw.spot)) return { ok: false, message: "Pick the exact spot from the choices." };
        if (raw.spot) h.spot = raw.spot;
        else if (!partial) return { ok: false, message: `Tap the exact spot for: ${place}.` };
      } else if (raw.spot !== undefined) return { ok: false, message: "Only the neck and the back have an exact spot." };
      if (raw.level !== undefined && !LEVELS.includes(raw.level)) return { ok: false, message: "Pick how bad it is from the choices." };
      if (raw.level) h.level = raw.level;
      else if (!partial) return { ok: false, message: `Tap how bad it is for: ${place}.` };
      out.push(h);
    }
    return { ok: true, value: out };
  }
  if (q.kind === "one") {
    return typeof value === "string" && q.options.includes(value) ? { ok: true, value } : { ok: false, message: "Pick one of the choices." };
  }
  if (!Array.isArray(value) || value.length === 0) return { ok: false, message: "Pick from the choices." };
  const picked: (string | Own)[] = [];
  for (const v of value as unknown[]) {
    if (typeof v === "string" && q.options.includes(v)) {
      if (!picked.includes(v)) picked.push(v);
    } else if (q.other && isOwn(v)) {
      const mine = own(v);
      if (!mine) return { ok: false, message: `Write it in up to ${OWN_MAX} characters.` };
      if (picked.some(isOwn)) return { ok: false, message: "Write it in one answer." };
      picked.push(mine);
    } else return { ok: false, message: "Pick from the choices." };
  }
  if (q.none && picked.includes(q.none) && picked.length > 1) return { ok: false, message: `"${q.none}" cannot be ticked together with another choice.` };
  return { ok: true, value: picked };
}

/**
 * THE SAFETY RULES FOR THE TEST BUILD, until the doctor confirms them (project head, 23 Dec 2026):
 * - a change in bladder or bowel control, or numbness around the private parts, buttocks or inner thighs, stops the
 *   sign-up and shows the app's "Please call your clinic" page;
 * - every other warning answer to questions 2 and 3 is saved and flagged for the physio, and the sign-up goes on.
 * Nothing here blocks a session.
 */
export function safety12(q: Q12, value: unknown): SafetyResult | null {
  if (!q.safety) return null;
  const picked = (Array.isArray(value) ? value : [value]).filter((v): v is string => typeof v === "string" && v !== q.none && v !== "No");
  if (picked.length === 0) return null;
  if (q.id === "s2" && (picked.includes(BLADDER) || picked.includes(NUMB))) return { kind: "urgent_call", stop: true };
  return { kind: "alert", stop: false };
}

/**
 * After question 1 changes, questions 3 and 5 may offer other choices. What was ticked and is still offered stays;
 * what is no longer offered goes; an answer left empty is cleared, so the question is asked again.
 * Returns the ids to change: a value to save, or null to clear.
 */
export function afterPlaces(answers: Answers12): Partial<Record<Id12, unknown>> {
  const changes: Partial<Record<Id12, unknown>> = {};
  for (const q of twelveFor(answers)) {
    if (q.id !== "s3" && q.id !== "s5") continue;
    const had = answers[q.id];
    if (had === undefined || had === null) continue;
    if (q.kind === "one") {
      if (typeof had !== "string" || !q.options.includes(had)) changes[q.id] = null;
      continue;
    }
    if (!Array.isArray(had)) {
      changes[q.id] = null;
      continue;
    }
    // The patient's own words belong to no list, so they stay.
    const kept = (had as unknown[]).filter((v): v is string | Own => (typeof v === "string" ? q.options.includes(v) : q.other && isOwn(v)));
    // "None of these" was said of the old list. It cannot stand for a list the patient has not seen.
    const sameList = kept.length === had.length;
    if (kept.length === 0 || (!sameList && q.none && kept.includes(q.none))) changes[q.id] = null;
    else if (!sameList) changes[q.id] = kept;
  }
  return changes;
}

/** The same movement under its two names: question 5's own list for the neck and the upper back, and the general list. */
const SAME_MOVE: Record<string, string> = { "Lying down or sleeping": "Lying down", "Bending forward": "Bending" };
const moveOf = (o: string) => SAME_MOVE[o] ?? o;
export type ClashAnswer = "worse" | "better" | "both";
/**
 * The same thing ticked as making the pain worse AND better (phone test of 27 Dec: standing). The app asks once which
 * is right and never decides. `both`: the movements the patient has said do both. Null: nothing to ask.
 */
export function clash12(answers: Answers12, both: string[] = []): { worse: string; better: string } | null {
  const picked = (id: Id12) => (Array.isArray(answers[id]) ? (answers[id] as unknown[]).filter((v): v is string => typeof v === "string" && v !== NONE) : []);
  const helps = picked("s6");
  for (const worse of picked("s5")) {
    const better = helps.find((b) => moveOf(b) === moveOf(worse));
    if (better && !both.includes(moveOf(worse))) return { worse, better };
  }
  return null;
}
/**
 * What to change once the patient has said which is right: a new value for question 5 or 6 (null: nothing is left of
 * that answer, so the question is asked again, never filled with "None"), or a movement to remember as doing both.
 */
export function settleClash(answers: Answers12, clash: { worse: string; better: string }, answer: ClashAnswer): { id: "s5" | "s6"; value: unknown } | { both: string } {
  if (answer === "both") return { both: moveOf(clash.worse) };
  const id = answer === "worse" ? "s6" : "s5";
  const left = (answers[id] as unknown[]).filter((v) => v !== (answer === "worse" ? clash.better : clash.worse));
  return { id, value: left.length ? left : null };
}

/** A question in the shape the understanding step's "direct answer" reader takes. */
export function asQuestion(q: Q12): Question {
  return {
    questionId: q.id,
    sortOrder: q.n,
    chapterNo: 0,
    chapter: q.safety ? "Safety check" : "Sign-up",
    screen: q.n,
    prompt: q.prompt,
    answerType: q.kind === "many" ? "Multiple choice" : "Single choice",
    options: q.options,
    minValue: null,
    maxValue: null,
    unit: "",
    required: true,
    showOnlyIf: "",
    safetyAction: "",
    reaskEvery: "",
    note: "",
    active: true,
  };
}

/**
 * THE QUESTIONS ASKED LATER, INSIDE THE APP (the head, 23 Dec 2026: "once we have the patient in the app, we can start
 * pushing for more questions while they navigate the app"). These are questions of the published sheet, by id, in the
 * order they are asked: exercise days and time, hours of sleep, heavy lifting, smoking and alcohol, and for women
 * children and menopause. One small card on Home, at most one a day, once the detailed assessment is done.
 *
 * Scans, sleep, a normal day, the goal and what a doctor advised moved to the detailed assessment (26 Dec 2026, see
 * detailed.ts). FROM_SAID also holds those: said aloud at sign-up, they are kept, and nobody asks them again.
 */
export const LATER = ["7.3", "7.4", "5.10", "5.22", "5.11", "5.12", "5.21", "5.15"];
export const FROM_SAID = ["6.1", "7.1", "4.7", "5.3", "6.7", ...LATER];
/** About you, also questions of the published sheet: age, height and weight. Gender is kept on the account. */
export const ABOUT = { age: "1.3", height: "5.1", weight: "5.2", gender: "1.2" } as const;
