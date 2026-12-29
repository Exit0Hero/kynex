/**
 * The questionnaire's rules, as pure functions: which questions a person sees, whether an answer is
 * valid for its answer type, and which answers need safety attention. No database here.
 */
import { ageOn } from "../auth/age.ts";

/** A question as the app needs it (from the published sheet version). */
export interface Question {
  questionId: string;
  sortOrder: number;
  chapterNo: number;
  chapter: string;
  screen: number;
  prompt: string;
  answerType: string;
  options: string[];
  minValue: number | null;
  maxValue: number | null;
  unit: string;
  required: boolean;
  showOnlyIf: string;
  safetyAction: string;
  reaskEvery: string;
  note: string;
  active: boolean;
}

export interface Profile {
  dateOfBirth: string | null;
  gender: string | null;
}

export type Answers = Record<string, unknown>;

/** Safety kinds. "stop" ones end the questionnaire until the clinic has spoken to the patient. */
export type SafetyKind = "urgent_call" | "call_112" | "review_before_exercise" | "alert";

export interface SafetyResult {
  kind: SafetyKind;
  stop: boolean;
}

const MAX_TEXT = 80;
/** A height or weight the patient said they don't know. Stored as this word; it is never a number and never used in a calculation. */
export const MEASURE_UNKNOWN = "unknown";
/** A stored height or weight as a number, or undefined when it is unknown or unanswered. Never a default. */
export const measuredNumber = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

/** The youngest age we let sign up (also checked on the profile). */
export const MIN_AGE = 18;
const MAX_GOAL_TEXT = 100;

/** The sign-up answers that "Show only if" conditions read, when the account itself doesn't hold them. */
function personOf(profile: Profile, answers: Answers, today: Date) {
  const said = profile.gender ?? (answers["1.2"] === "Female" ? "female" : answers["1.2"] === "Male" ? "male" : null);
  const age = profile.dateOfBirth ? ageOn(profile.dateOfBirth, today) : typeof answers["1.3"] === "number" ? answers["1.3"] : undefined;
  return { female: said === "female", age };
}

/** Whether a question is shown to this person given their profile and earlier answers. */
export function isVisible(q: Question, profile: Profile, answers: Answers, today: Date): boolean {
  if (!q.active) return false;
  // Fork: sign-up already records gender and date of birth on the account, so "About you" 1.2 and 1.3
  // are asked only when the account does not hold them (upstream asks them instead of the profile).
  if (q.questionId === "1.2" && profile.gender) return false;
  if (q.questionId === "1.3" && profile.dateOfBirth) return false;
  const cond = q.showOnlyIf;
  if (cond === "") return true;
  const { female, age } = personOf(profile, answers, today);
  if (cond === "Main area is back or neck") {
    // 2.2 is "Which one bothers you the most?"; its answer is the area name from the body map.
    const area = answers["2.2"];
    return typeof area === "string" && /back|neck|spine/i.test(area);
  }
  if (cond === "Gender = Female and main area is back") {
    const area = answers["2.2"];
    return female && typeof area === "string" && /back|spine|hip|pelvi/i.test(area);
  }
  if (cond === "Gender = Female and age 16-50") return female && age !== undefined && age >= 16 && age <= 50;
  if (cond === "Gender = Female and age over 45") return female && age !== undefined && age > 45;
  if (cond === "Gender = Female") return female;
  if (cond === "Gender = Female and has children") {
    // "Do you have any children?" is 5.21; anything but "No children" means yes.
    const kids = answers["5.21"];
    return female && kids !== undefined && kids !== null && kids !== "No children";
  }
  if (cond === "Worst pain is 7 or more") {
    // 2.6 is "At its worst, how much does it hurt?" (0 to 10).
    const worst = answers["2.6"];
    return typeof worst === "number" && worst >= 7;
  }
  return false; // unknown conditions are refused on import, so this is only a guard
}

/**
 * A question whose choices come from an earlier answer (the sheet says "Areas picked in 2.1").
 * Returns the question with its real options filled in from that answer.
 */
export function withResolvedOptions(q: Question, answers: Answers): Question {
  const from = /^Areas picked in (\d+\.\d+)$/.exec(q.options[0] ?? "");
  if (!from || q.options.length !== 1) return q;
  const picked = answers[from[1]!];
  return { ...q, options: Array.isArray(picked) ? picked.filter((p): p is string => typeof p === "string") : [] };
}

/** Checks an answer against its question's type. Returns the value to store, or a message to show. */
export function checkAnswer(q: Question, value: unknown): { ok: true; value: unknown } | { ok: false; message: string } {
  const empty = value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0);
  if (empty) return q.required ? { ok: false, message: "This one is needed." } : { ok: true, value: null };

  const choice = (v: unknown) => typeof v === "string" && q.options.includes(v);
  switch (q.answerType) {
    case "Single choice":
    case "Single choice (cards)":
    case "Single choice (5-point)":
    case "Yes / No toggle":
    case "Time of day":
      return choice(value) ? { ok: true, value } : { ok: false, message: "Pick one of the choices." };

    case "Multiple choice": {
      if (!Array.isArray(value) || !value.every((v) => choice(v))) return { ok: false, message: "Pick from the choices." };
      return { ok: true, value: [...new Set(value)] };
    }

    case "Slider 0-10": {
      const n = typeof value === "number" && Number.isInteger(value) ? value : NaN;
      return inRange(n, q.minValue, q.maxValue) ? { ok: true, value: n } : { ok: false, message: `Choose a number from ${q.minValue} to ${q.maxValue}.` };
    }

    case "Number: age": {
      const n = typeof value === "number" && Number.isInteger(value) ? value : NaN;
      if (!inRange(n, q.minValue, q.maxValue)) return { ok: false, message: `Enter a number from ${q.minValue} to ${q.maxValue}.` };
      return n >= MIN_AGE ? { ok: true, value: n } : { ok: false, message: `Kynex is for people aged ${MIN_AGE} and over.` };
    }

    case "Number: height":
    case "Number: weight": {
      // Owner, 29 Dec 2026: "I don't know" is stored as "unknown", never as a made-up number (MEASURE_UNKNOWN).
      if (value === MEASURE_UNKNOWN) return { ok: true, value: MEASURE_UNKNOWN };
      const n = typeof value === "number" && Number.isInteger(value) ? value : NaN;
      return inRange(n, q.minValue, q.maxValue) ? { ok: true, value: n } : { ok: false, message: `Enter a number from ${q.minValue} to ${q.maxValue}.` };
    }

    case "Steps: link app or type": {
      // Linking Google Fit or Apple Health comes later; for now a typed number is the only route.
      const steps = typeof value === "object" && value !== null ? (value as { steps?: unknown }).steps : undefined;
      return typeof steps === "number" && Number.isInteger(steps) && inRange(steps, q.minValue, q.maxValue)
        ? { ok: true, value: { mode: "typed", steps } }
        : { ok: false, message: "Enter a rough number of steps a day." };
    }

    case "Goal picker": {
      const v = value as { choice?: unknown; text?: unknown };
      if (typeof v !== "object" || v === null || !choice(v.choice)) return { ok: false, message: "Pick a goal." };
      if (v.choice === "Write my own") {
        const text = typeof v.text === "string" ? v.text.trim() : "";
        if (!text || text.length > MAX_GOAL_TEXT) return { ok: false, message: `Write your goal in up to ${MAX_GOAL_TEXT} characters.` };
        return { ok: true, value: { choice: v.choice, text } };
      }
      return { ok: true, value: { choice: v.choice } };
    }

    case "Body map": {
      if (!Array.isArray(value) || value.length > 40 || !value.every((v) => typeof v === "string" && v.length <= 40)) {
        return { ok: false, message: "Tap the spots on the body." };
      }
      return { ok: true, value: [...new Set(value)] };
    }

    case "Text x3, each rated 0-10": {
      if (!Array.isArray(value) || value.length > 3) return { ok: false, message: "Up to three activities." };
      const rows = [];
      for (const r of value as { text?: unknown; rating?: unknown }[]) {
        const text = typeof r?.text === "string" ? r.text.trim() : "";
        const rating = typeof r?.rating === "number" && Number.isInteger(r.rating) ? r.rating : NaN;
        if (!text || text.length > MAX_TEXT) return { ok: false, message: `Each activity needs a name, up to ${MAX_TEXT} characters.` };
        if (!inRange(rating, 0, 10)) return { ok: false, message: "Rate each activity from 0 to 10." };
        rows.push({ text, rating });
      }
      return { ok: true, value: rows };
    }

    default:
      return { ok: false, message: "This answer type isn't supported yet." };
  }
}

function inRange(n: number, min: number | null, max: number | null): boolean {
  return Number.isFinite(n) && min !== null && max !== null && n >= min && n <= max;
}

/** The safety action this answer triggers, if any. */
export function safetyFor(q: Question, value: unknown): SafetyResult | null {
  switch (q.safetyAction) {
    case "Yes: stop, urgent call from physio":
      return value === "Yes" ? { kind: "urgent_call", stop: true } : null;
    case "Yes: show call 112 now":
      return value === "Yes" ? { kind: "call_112", stop: true } : null;
    case "Yes: physio reviews before exercise":
      return value === "Yes" ? { kind: "review_before_exercise", stop: false } : null;
    case "In both legs' or 'Around my private parts': safety alert": {
      const picked = Array.isArray(value) ? value : [];
      const alarming = picked.some((v) => typeof v === "string" && (v.startsWith("In both legs") || v.startsWith("Around my private parts")));
      return alarming ? { kind: "alert", stop: false } : null;
    }
    default:
      return null;
  }
}

/** The visible questions, in order, with their progress (answered out of visible). */
export function progressFor(questions: Question[], profile: Profile, answers: Answers, today: Date) {
  const visible = questions.filter((q) => isVisible(q, profile, answers, today));
  const answered = visible.filter((q) => answers[q.questionId] !== undefined).length;
  return { visible, answered, total: visible.length };
}

/** Minutes left, from the average time per question (about 9 minutes for 64 questions). */
export function minutesLeft(remaining: number): number {
  return Math.max(0, Math.ceil(remaining * 0.14));
}
