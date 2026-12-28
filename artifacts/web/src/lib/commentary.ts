/**
 * The richer rep commentary in Fola (approved by ear, 11 Dec 2026): "Nine. Last one.", praise that is true to
 * how the set went, a rest line that matches it, and a little push on an exercise the patient found hard.
 *
 * Every function takes `has` (is there a Fola clip for this line?). A new line without a clip yet is never
 * spoken: the plain line the app used before takes its place.
 */
export type Line = { en: string; hi: string };
export type Has = (line: Line) => boolean;
export type Side = "left" | "right";

const L = (en: string, hi: string): Line => ({ en, hi });

export const LAST_ONE = L("Last one.", "आख़िरी एक।");
export const NINE_LAST_ONE = L("Nine. Last one.", "नौ। आख़िरी एक।");
export const HALFWAY = L("Halfway there. Nice and steady.", "आधा हो गया। ऐसे ही, आराम से।");
export const MUCH_BETTER = L("That's it. Much better.", "बस, ऐसे ही। अब बहुत बेहतर।");
const PERFECT_TEN = L("Ten! Perfect set! Every single rep with good form. Well done!", "दस! शानदार सेट! हर बार सही फ़ॉर्म में। शाबाश!");
const PERFECT = L("Perfect set! Every single rep with good form. Well done!", "शानदार सेट! हर बार सही फ़ॉर्म में। शाबाश!");
const goodOfTen = (n: number) => L(`Good set. ${n} out of 10 with good form.`, `अच्छा सेट। 10 में से ${n} सही फ़ॉर्म में।`);
/** A set with no form problem but a rep that did not go all the way: no "Perfect set" (phone test, 27 Dec 2026), and never a push to go further. */
const SHORT_SET = L("Good set. Go only as far as feels comfortable.", "अच्छा सेट। जितना आराम से हो सके, उतना ही कीजिए।");
const GOOD_MOST = L("Good set. Most of your reps had good form.", "अच्छा सेट। ज़्यादातर बार सही फ़ॉर्म में।");
const TOUGH = L("That's the set done. Take your time. We'll work on the form together in the next one.", "सेट पूरा हुआ। आराम से। अगले सेट में हम मिलकर फ़ॉर्म सुधारेंगे।");
const TOUGH_LAST = L("That's the set done. Take your time. We'll work on the form together next time.", "सेट पूरा हुआ। आराम से। अगली बार हम मिलकर फ़ॉर्म सुधारेंगे।");
const EXERCISE_20 = L(
  "Exercise complete! 20 out of 20 with good form. Excellent work! Your physio will see this.",
  "एक्सरसाइज़ पूरी हुई! 20 में से 20 सही फ़ॉर्म में। बहुत बढ़िया! आपके फ़िज़ियो इसे देखेंगे।",
);
const EXERCISE_ALL = L(
  "Exercise complete! Every rep with good form. Excellent work! Your physio will see this.",
  "एक्सरसाइज़ पूरी हुई! हर बार सही फ़ॉर्म में। बहुत बढ़िया! आपके फ़िज़ियो इसे देखेंगे।",
);
const SET_DONE = L("Set done.", "सेट पूरा।");
const THEN_SIDE: Record<Side, Line> = { left: L("Then the left side.", "फिर लेफ़्ट साइड।"), right: L("Then the right side.", "फिर राइट साइड।") };

const plainRest = (s: number) => L(`Rest ${s} seconds.`, `${s} सेकंड आराम।`);
/** "Breathe easy" rest lines exist from 10 s to 60 s. The upbeat take has the same words, so its key starts "Upbeat". */
const easyRest = (s: number, upbeat: boolean): Line => {
  const u = upbeat ? "Upbeat " : "";
  return L(`${u}Rest ${s} seconds. Breathe easy.`, `${u}अब ${s} सेकंड का आराम। आराम से साँस लीजिए।`);
};

/* ------------------------------------------------------------------ how the set went */

export type Verdict = "perfect" | "short" | "good" | "tough" | "unchecked";

interface TalliedRep {
  side?: Side | null;
  faults: readonly string[];
  /** Counted, but it did not go all the way. */
  shortOfRange?: boolean;
  /** Experimental engine: form checks it could not make on this rep. */
  unassessed?: readonly string[];
}

/** The camera's view of one set: which reps had no form problem. */
export class SetTally {
  private clean = { left: 0, right: 0, none: 0 };
  private flawed = false;
  private short = false;
  private unchecked = false;
  /** Whether the latest rep had a problem (for "That's it. Much better."). */
  lastFlawed = false;
  saidBetter = false;

  /** A counted rep. */
  rep(r: TalliedRep): void {
    if (r.unassessed?.length) this.unchecked = true;
    if (r.shortOfRange) this.short = true;
    this.lastFlawed = r.faults.length > 0;
    if (this.lastFlawed) this.flawed = true;
    else this.clean[r.side ?? "none"]++;
  }

  /** A rep that did not count ("Not complete"). */
  partial(): void {
    this.lastFlawed = true;
    this.flawed = true;
  }

  /** `good` counts reps with no problem; for alternating exercises one rep is a left and a right. */
  result(perSet: number, alternating: boolean): { verdict: Verdict; good: number } {
    const good = Math.min(perSet, alternating ? Math.min(this.clean.left, this.clean.right) : this.clean.left + this.clean.right + this.clean.none);
    // A form check that could not be made means no claim about form at all.
    if (this.unchecked) return { verdict: "unchecked", good };
    if (!this.flawed && good >= perSet) return { verdict: this.short ? "short" : "perfect", good };
    return { verdict: good >= Math.ceil(perSet * 0.7) ? "good" : "tough", good };
  }
}

/* ------------------------------------------------------------------ during the set */

/** What is said for rep number `n`: the first line at once, any other right after it. */
export function countLines(n: number, perSet: number, has: Has): Line[] {
  const number = L(String(n), String(n));
  if (perSet < 3 || n !== perSet - 1) return [number];
  if (perSet === 10 && has(NINE_LAST_ONE)) return [NINE_LAST_ONE];
  return has(LAST_ONE) ? [number, LAST_ONE] : [number];
}

/**
 * Extra encouragement, only on an exercise the patient found hard last time (project head, 10 Dec 2026).
 * Never after a rep with a problem: the correction is said then.
 */
export function encouragement(o: { n: number; perSet: number; encourage: boolean; clean: boolean; previousFlawed: boolean; saidBetter: boolean }, has: Has): Line | null {
  if (!o.encourage || !o.clean || o.n >= o.perSet - 1) return null;
  if (o.perSet >= 6 && o.perSet % 2 === 0 && o.n === o.perSet / 2) return has(HALFWAY) ? HALFWAY : null;
  return o.previousFlawed && !o.saidBetter && has(MUCH_BETTER) ? MUCH_BETTER : null;
}

/* ------------------------------------------------------------------ end of a set */

export interface SetEnd {
  verdict: Verdict;
  good: number;
  perSet: number;
  /** The last set of the exercise. */
  final: boolean;
  /** All sets, both sides included. */
  totalSets: number;
  /** Every set so far, this one included, was perfect. */
  allPerfect: boolean;
  restSeconds: number;
  /** The side to be done after the rest, when it changes. */
  nextSide?: Side | null;
  /** The plain line for the end of the exercise. */
  done: Line;
}

function praise(o: SetEnd): Line | null {
  switch (o.verdict) {
    case "perfect":
      return o.perSet === 10 ? PERFECT_TEN : PERFECT;
    case "short":
      return SHORT_SET;
    case "good":
      return o.perSet === 10 ? goodOfTen(o.good) : GOOD_MOST;
    case "tough":
      return o.final ? TOUGH_LAST : TOUGH;
    default:
      return null;
  }
}

/** `replacesCount`: the first line already says the last number ("Ten! Perfect set!…"). */
export function setEndLines(o: SetEnd, has: Has): { lines: Line[]; replacesCount: boolean } {
  const p = praise(o);
  const said = p && has(p) ? p : null;
  const replacesCount = said === PERFECT_TEN;
  if (o.final) {
    if (o.allPerfect && o.totalSets > 1) {
      const all = o.totalSets * o.perSet === 20 ? EXERCISE_20 : EXERCISE_ALL;
      if (has(all)) return { lines: [all], replacesCount: false };
    }
    return { lines: [said ?? o.done], replacesCount };
  }
  const lines = [said ?? SET_DONE];
  if (o.restSeconds > 0) {
    const easy = easyRest(o.restSeconds, o.verdict === "perfect" || o.verdict === "short" || o.verdict === "good");
    lines.push(has(easy) ? easy : plainRest(o.restSeconds));
  }
  if (o.nextSide) lines.push(THEN_SIDE[o.nextSide]);
  return { lines, replacesCount };
}

/* ------------------------------------------------------------------ which exercises were hard */

interface PastExercise {
  exercise: { slug: string };
  feeling: string | null;
  feedbackTags: readonly string[];
}

/** Exercises marked hard the last time they were done (never ones that hurt). `reports`: newest first. */
export function markedHard(reports: readonly { exercises: readonly PastExercise[] }[]): Set<string> {
  const seen = new Set<string>();
  const hard = new Set<string>();
  for (const report of reports)
    for (const x of report.exercises) {
      const slug = x.exercise.slug;
      if (seen.has(slug)) continue;
      seen.add(slug);
      const hurt = x.feeling === "painful" || x.feedbackTags.includes("hurt");
      if (!hurt && (x.feeling === "hard" || x.feedbackTags.includes("too-hard"))) hard.add(slug);
    }
  return hard;
}
