import { measureText } from "../body-measures.ts";
import type { Question } from "@kynex/api-client-react";
import { goalLabel } from "../goals.ts";
import { AREAS_HI, optionText, questionText } from "../questions-hi.ts";
import type { Extra, SaidRow, SignupProfile } from "./api.ts";

/**
 * The sign-up conversation (approved 23 Dec 2026, version 2 drawings): its six parts, and the sentence each part
 * fills in. The questions themselves are still the published ones (Admin > Questions); this file only says which part
 * each belongs to and how its answer reads inside a sentence, in English and in everyday Hindi (D-100).
 *
 * A question the sentences below do not mention still appears, as a plain line at the end of its part, so a change to
 * the sheet can never hide a question.
 */
export type Lang = "en" | "hi";
export type MomentId = "trouble" | "day" | "safety" | "health" | "about" | "goal";
type Words = { en: string; hi: string };
const W = (en: string, hi: string): Words => ({ en, hi });

export interface Moment {
  id: MomentId;
  name: Words;
  /** What Kynex says to open this part. */
  open: Words;
  /** The sentence, line by line. `{2.3}` is the blank for question 2.3. */
  lines: { en: string[]; hi: string[] };
}

export const MOMENTS: Moment[] = [
  {
    id: "trouble",
    name: W("What’s troubling you", "आपकी तकलीफ़"),
    open: W("Tell me what’s troubling you.", "बताइए, आपको क्या तकलीफ़ है।"),
    lines: {
      en: ["My {2.1} has hurt for {2.3}.", "It started {2.4}.", "Right now it’s {2.5}, and at its worst {2.6}.", "It {2.7}, and it’s worst {2.11}.", "It gets worse with {2.9}."],
      hi: ["{2.1} में दर्द है। कब से: {2.3}।", "यह {2.4} शुरू हुआ।", "अभी दर्द {2.5} है, और सबसे ज़्यादा {2.6} तक जाता है।", "दर्द {2.7}। सबसे ज़्यादा कब: {2.11}।", "दर्द बढ़ता है: {2.9}।"],
    },
  },
  {
    id: "day",
    name: W("Your day", "आपका दिन"),
    open: W("Now tell me about a normal day for you.", "अब अपने आम दिन के बारे में बताइए।"),
    lines: {
      en: ["On a normal day I’m {5.3}.", "I {5.22} lift heavy things.", "With the pain, {4.12}.", "I sleep {5.10} hours a night, and {4.7}."],
      hi: ["मेरा आम दिन: {5.3}।", "भारी सामान उठाना: {5.22}।", "बैठना और उठना: {4.12}।", "रात की नींद: {5.10}। {4.7}।"],
    },
  },
  {
    id: "safety",
    name: W("Safety check", "सुरक्षा जाँच"),
    open: W("A quick safety check.", "एक छोटी सुरक्षा जाँच।"),
    lines: { en: [], hi: [] },
  },
  {
    id: "health",
    name: W("Your health", "आपकी सेहत"),
    open: W("Tell me about your health, and what you have tried so far.", "अपनी सेहत के बारे में बताइए, और अब तक क्या-क्या किया है।"),
    lines: {
      en: ["For this, I have tried {6.5}.", "Scans or tests: {6.1}.", "Surgery or other advice: {6.7}.", "Other health conditions: {6.4}.", "Tobacco: {5.11}. Alcohol: {5.12}.", "Walking aid: {5.17}."],
      hi: ["इसके लिए अब तक किया: {6.5}।", "स्कैन या टेस्ट: {6.1}।", "सर्जरी या डॉक्टर की सलाह: {6.7}।", "दूसरी बीमारियाँ: {6.4}।", "तंबाकू: {5.11}। शराब: {5.12}।", "चलने का सहारा: {5.17}।"],
    },
  },
  {
    id: "about",
    name: W("About you", "आपके बारे में"),
    open: W("A little about you.", "थोड़ा आपके बारे में।"),
    lines: {
      en: ["I’m {1.3} years old, {5.1} cm tall, and I weigh {5.2} kg.", "Gender: {1.2}.", "Menopause: {5.15}.", "Children: {5.21}.", "At childbirth: {5.20}."],
      hi: ["मेरी उम्र {1.3} साल, कद {5.1} cm और वज़न {5.2} kg है।", "Gender: {1.2}।", "मेनोपॉज़: {5.15}।", "बच्चे: {5.21}।", "बच्चे के जन्म के समय: {5.20}।"],
    },
  },
  {
    id: "goal",
    name: W("Your goal", "आपका लक्ष्य"),
    open: W("Now the best part. What is the one thing you want to do again without pain?", "अब सबसे अच्छी बात। ऐसा एक काम बताइए जो आपको बिना दर्द के फिर से करना है।"),
    lines: {
      en: ["My goal is to {7.1}.", "I can exercise {7.3}, in the {7.4}."],
      hi: ["मेरा लक्ष्य: {7.1}।", "Exercise के दिन: {7.3}। Time: {7.4}।"],
    },
  },
];

export const momentById = (id: MomentId) => MOMENTS.find((m) => m.id === id)!;

/** A question that guards safety is always asked directly, one by one, never filled from conversation. */
export const isSafety = (q: Question) => q.safetyAction !== "" || /safety/i.test(q.chapter);

/** Which part of the conversation a question belongs to: by its chapter on the sheet. */
export function momentOf(q: Question): MomentId {
  if (isSafety(q)) return "safety";
  const c = q.chapter.toLowerCase();
  if (c.includes("hurt")) return "trouble";
  if (c.includes("daily")) return "day";
  if (c.includes("goal")) return "goal";
  if (c.includes("about") || c.includes("women")) return "about";
  return "health";
}

/** Things worth keeping that no question asks (the server's EXTRA_KEYS). */
export const EXTRAS: Record<string, { moment: MomentId; label: Words; topic: Words; values?: Record<string, Words> }> = {
  "x.exercise": { moment: "day", label: W("Exercise", "Exercise"), topic: W("Exercise and the pain", "Exercise और दर्द"), values: { worse: W("makes the pain worse", "करने से दर्द बढ़ता है"), helps: W("helps", "करने से आराम मिलता है") } },
  "x.helped": { moment: "health", label: W("What has helped", "किससे आराम मिला"), topic: W("What has helped", "किससे आराम मिला"), values: { nothing: W("nothing so far", "अब तक किसी से नहीं") } },
  "x.test": { moment: "health", label: W("Test done", "टेस्ट हुआ"), topic: W("Tests done", "कौन से टेस्ट हुए") },
  "x.side": { moment: "trouble", label: W("Which side", "कौन सी side"), topic: W("Which side", "कौन सी side"), values: { left: W("left", "left"), right: W("right", "right"), both: W("both", "दोनों") } },
  "x.eases": { moment: "trouble", label: W("What eases it", "किससे आराम मिलता है"), topic: W("What eases it", "किससे आराम मिलता है") },
};

/**
 * For each question: the short name on the profile ("Since"), what it is about ("When it started"), and the words
 * in an empty blank that is being asked ("how long").
 */
const NAMES: Record<string, { label: Words; topic: Words; hint: Words }> = {
  "2.1": { label: W("Where", "कहाँ"), topic: W("Where it hurts", "कहाँ दर्द है"), hint: W("where it hurts", "कहाँ दर्द है") },
  "2.3": { label: W("Since", "कब से"), topic: W("When it started", "कब शुरू हुआ"), hint: W("how long", "कब से") },
  "2.4": { label: W("How it started", "कैसे शुरू हुआ"), topic: W("How it started", "कैसे शुरू हुआ"), hint: W("how it started", "कैसे शुरू हुआ") },
  "2.5": { label: W("Pain now", "अभी दर्द"), topic: W("How bad it is now", "अभी दर्द कितना है"), hint: W("how bad", "कितना") },
  "2.6": { label: W("At its worst", "सबसे ज़्यादा"), topic: W("How bad it gets", "सबसे ज़्यादा कितना"), hint: W("how bad", "कितना") },
  "2.7": { label: W("Where it goes", "दर्द कहाँ जाता है"), topic: W("Where the pain goes", "दर्द कहाँ जाता है"), hint: W("where the pain goes", "दर्द कहाँ जाता है") },
  "2.8": { label: W("Tingling or numbness", "झुनझुनी या सुन्नपन"), topic: W("Tingling or numbness", "झुनझुनी या सुन्नपन"), hint: W("yes or no", "हाँ या नहीं") },
  "2.9": { label: W("Worse with", "किससे बढ़ता है"), topic: W("What makes it worse", "किससे बढ़ता है"), hint: W("what makes it worse", "किससे बढ़ता है") },
  "2.11": { label: W("Worst time", "सबसे ज़्यादा कब"), topic: W("When it is worst", "सबसे ज़्यादा कब"), hint: W("when", "कब") },
  "4.12": { label: W("Sitting and getting up", "बैठना और उठना"), topic: W("Sitting and getting up", "बैठना और उठना"), hint: W("what is hard", "क्या मुश्किल है") },
  "4.7": { label: W("Sleep", "नींद"), topic: W("Sleep", "नींद"), hint: W("how you sleep", "नींद कैसी है") },
  "5.10": { label: W("Hours of sleep", "कितने घंटे नींद"), topic: W("Hours of sleep", "कितने घंटे नींद"), hint: W("how many", "कितने") },
  "5.3": { label: W("A normal day", "आम दिन"), topic: W("Your normal day", "आपका आम दिन"), hint: W("what you do", "दिन कैसा रहता है") },
  "5.22": { label: W("Heavy lifting", "भारी सामान"), topic: W("Heavy lifting", "भारी सामान उठाना"), hint: W("how often", "कितनी बार") },
  "5.11": { label: W("Tobacco", "तंबाकू"), topic: W("Tobacco", "तंबाकू"), hint: W("yes or no", "हाँ या नहीं") },
  "5.12": { label: W("Alcohol", "शराब"), topic: W("Alcohol", "शराब"), hint: W("how often", "कितनी बार") },
  "5.17": { label: W("Walking aid", "चलने का सहारा"), topic: W("Walking aid", "चलने का सहारा"), hint: W("which one", "कौन सा") },
  "6.1": { label: W("Tests", "टेस्ट"), topic: W("Scans and tests", "स्कैन और टेस्ट"), hint: W("which tests", "कौन से टेस्ट") },
  "6.7": { label: W("Surgery and advice", "सर्जरी और सलाह"), topic: W("Surgery and advice", "सर्जरी और सलाह"), hint: W("what was advised", "क्या सलाह मिली") },
  "6.4": { label: W("Health conditions", "बीमारियाँ"), topic: W("Health conditions", "दूसरी बीमारियाँ"), hint: W("which ones", "कौन सी") },
  "6.5": { label: W("Already tried", "अब तक किया"), topic: W("What you have tried", "अब तक क्या किया"), hint: W("what you tried", "क्या-क्या किया") },
  "1.2": { label: W("Gender", "Gender"), topic: W("Gender", "Gender"), hint: W("pick one", "चुनिए") },
  "1.3": { label: W("Age", "उम्र"), topic: W("Your age", "आपकी उम्र"), hint: W("age", "उम्र") },
  "5.1": { label: W("Height", "कद"), topic: W("Your height", "आपका कद"), hint: W("height", "कद") },
  "5.2": { label: W("Weight", "वज़न"), topic: W("Your weight", "आपका वज़न"), hint: W("weight", "वज़न") },
  "5.15": { label: W("Menopause", "मेनोपॉज़"), topic: W("Menopause", "मेनोपॉज़"), hint: W("yes or no", "हाँ या नहीं") },
  "5.21": { label: W("Children", "बच्चे"), topic: W("Children", "बच्चे"), hint: W("how many", "कितने") },
  "5.20": { label: W("Childbirth", "बच्चे का जन्म"), topic: W("Childbirth", "बच्चे का जन्म"), hint: W("which", "कौन सा") },
  "7.1": { label: W("Goal", "लक्ष्य"), topic: W("Your goal", "आपका लक्ष्य"), hint: W("your goal", "आपका लक्ष्य") },
  "7.3": { label: W("Days for exercise", "Exercise के दिन"), topic: W("Days for exercise", "Exercise के दिन"), hint: W("how many days", "कितने दिन") },
  "7.4": { label: W("Time for exercise", "Exercise का time"), topic: W("Time for exercise", "Exercise का time"), hint: W("when", "कब") },
};

const short = (q: Question, lang: Lang) => questionText(q, lang).replace(/\s*(Tap all that apply\.|जो लागू हो, सब चुनें।)\s*$/, "");
export const labelOf = (q: Question, lang: Lang) => NAMES[q.questionId]?.label[lang] ?? short(q, lang);
export const topicOf = (q: Question, lang: Lang) => NAMES[q.questionId]?.topic[lang] ?? short(q, lang);
export const hintOf = (q: Question, lang: Lang) => NAMES[q.questionId]?.hint[lang] ?? (lang === "en" ? "tap to answer" : "टैप करके बताइए");
/** The name of anything Kynex keeps: a question id or an extra key. */
export function topicOfKey(key: string, questions: Question[], lang: Lang): string | null {
  if (EXTRAS[key]) return EXTRAS[key].topic[lang];
  const q = questions.find((x) => x.questionId === key);
  return q ? topicOf(q, lang) : null;
}

/** How one choice reads inside a sentence, where the choice's own wording would not fit. */
const PHRASE: Record<string, Record<string, Words>> = {
  "2.4": {
    "Suddenly, after lifting or bending": W("suddenly, after lifting or bending", "अचानक, कुछ उठाने या झुकने के बाद"),
    "After a fall or accident": W("after a fall or accident", "गिरने या accident के बाद"),
    "Slowly, by itself": W("slowly, by itself", "धीरे-धीरे, अपने आप"),
    "After surgery": W("after surgery", "सर्जरी के बाद"),
    "During or after pregnancy": W("during or after pregnancy", "pregnancy में या उसके बाद"),
    "I'm not sure": W("I’m not sure how", "पता नहीं कैसे"),
  },
  "2.7": {
    "Stays in one place": W("stays in one place", "एक ही जगह रहता है"),
    "Goes down my leg": W("goes down my leg", "पैर में जाता है"),
    "Goes down my arm": W("goes down my arm", "हाथ में जाता है"),
    "Spreads across my back": W("spreads across my back", "पूरी पीठ में फैलता है"),
  },
  "2.11": {
    Morning: W("in the morning", "सुबह"),
    Afternoon: W("in the afternoon", "दोपहर में"),
    Evening: W("in the evening", "शाम को"),
    Night: W("at night", "रात को"),
    "No pattern": W("at no fixed time", "कोई तय time नहीं"),
  },
  "5.3": {
    "Mostly sitting, over 8 hours": W("mostly sitting, over 8 hours", "ज़्यादातर बैठना, 8 घंटे से ज़्यादा"),
    "Sitting 4 to 8 hours, some walking": W("sitting 4 to 8 hours, with some walking", "4 से 8 घंटे बैठना, थोड़ा चलना"),
    "On my feet a lot": W("on my feet a lot", "ज़्यादातर खड़े रहना या चलना"),
    "Heavy physical work": W("doing heavy physical work", "भारी मेहनत का काम"),
  },
  "4.12": {
    "Sitting for 30 minutes": W("sitting for 30 minutes is hard", "30 मिनट बैठना मुश्किल है"),
    "Getting out of bed": W("getting out of bed is hard", "बिस्तर से उठना मुश्किल है"),
    "Both are hard": W("sitting and getting out of bed are both hard", "बैठना और बिस्तर से उठना, दोनों मुश्किल हैं"),
    "Neither is hard": W("sitting and getting out of bed are fine", "दोनों में दिक्कत नहीं"),
  },
  "4.7": {
    "No, I sleep well": W("I sleep well", "नींद ठीक आती है"),
    "Pain wakes me sometimes": W("pain wakes me sometimes", "दर्द से कभी-कभी नींद खुल जाती है"),
    "Pain wakes me most nights": W("pain wakes me most nights", "दर्द से ज़्यादातर रातों में नींद खुल जाती है"),
  },
  "6.5": { "Nothing yet": W("nothing yet", "कुछ नहीं") },
  "5.11": { "I quit": W("I quit", "छोड़ दिया") },
  "6.4": { "Heart condition": W("a heart condition", "दिल की बीमारी"), "None of these": W("none", "कोई नहीं") },
  "6.7": { "None of these": W("none", "कुछ नहीं") },
  "6.1": { None: W("none", "कोई नहीं"), "Other test": W("another test", "कोई और टेस्ट") },
  "5.17": { No: W("none", "कोई नहीं") },
  "5.21": { "No children": W("none", "नहीं") },
  "5.20": { No: W("no caesarean or back injection", "सीज़ेरियन या पीठ में इंजेक्शन नहीं"), "Back injection during childbirth": W("a back injection during childbirth", "पीठ में इंजेक्शन") },
  "1.2": { Male: W("male", "पुरुष"), Female: W("female", "महिला"), "Prefer not to say": W("prefer not to say", "नहीं बताना") },
  "7.3": {
    "2 days": W("2 days a week", "हफ़्ते में 2 दिन"),
    "3 days (recommended)": W("3 days a week", "हफ़्ते में 3 दिन"),
    "4 days": W("4 days a week", "हफ़्ते में 4 दिन"),
    "5 days": W("5 days a week", "हफ़्ते में 5 दिन"),
    "Every day": W("every day", "रोज़"),
  },
  "7.4": { Morning: W("morning", "सुबह"), Afternoon: W("afternoon", "दोपहर"), Evening: W("evening", "शाम") },
};

/** Lower case inside a sentence, unless the word is a name or short form ("MRI", "X-ray", "I quit"). */
const inSentence = (s: string) => (/^(I\b|[A-Z][A-Z-])/.test(s) || s.startsWith("Ayurveda") ? s : s.charAt(0).toLowerCase() + s.slice(1));
const join = (items: string[], lang: Lang) => (items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} ${lang === "en" ? "and" : "और"} ${items.at(-1)}`);

function choice(q: Question, option: string, lang: Lang): string {
  const special = PHRASE[q.questionId]?.[option];
  if (special) return special[lang];
  const text = optionText(q, option, lang);
  return lang === "en" ? inSentence(text) : text;
}

const extra = (profile: SignupProfile, key: string): Extra | undefined => profile.extras.find((x) => x.key === key);
/** How an extra reads ("makes the pain worse"), or the patient's own words for it. */
export const extraText = (x: Extra, lang: Lang) => EXTRAS[x.key]?.values?.[x.text]?.[lang] ?? x.text;

/**
 * How an answer reads inside its sentence: the patient's own words where Kynex has them ("6 years"), otherwise the
 * choice in sentence form ("more than a year").
 */
export function phrase(q: Question, value: unknown, lang: Lang, profile: SignupProfile): string {
  const said: SaidRow | undefined = profile.said[q.questionId];
  const id = q.questionId;
  if (value === undefined || value === null) return "";
  if (id === "2.7" && typeof value === "string") {
    const side = extra(profile, "x.side")?.text;
    if (side && /leg|arm/.test(value)) {
      const leg = value.includes("leg");
      if (lang === "hi") return `${side === "both" ? "दोनों" : side} ${leg ? (side === "both" ? "पैरों" : "पैर") : side === "both" ? "हाथों" : "हाथ"} में जाता है`;
      return side === "both" ? `goes down both ${leg ? "legs" : "arms"}` : `goes down my ${side} ${leg ? "leg" : "arm"}`;
    }
    return choice(q, value, lang);
  }
  if (q.answerType === "Slider 0-10" && typeof value === "number") return lang === "en" ? `${value} out of 10` : `10 में से ${value}`;
  if (typeof value === "number") return String(value);
  // Before "में" the name of a place changes ("कंधा" becomes "कंधे में").
  if (q.answerType === "Body map" && Array.isArray(value)) return join(value.map((a) => (lang === "en" ? String(a).toLowerCase() : (AREAS_HI[String(a)] ?? String(a)).replace(/^(कंध|कूल्ह|टखन)ा/, "$1े"))), lang);
  if (q.answerType === "Goal picker" && typeof value === "object") {
    const g = value as { choice?: string; text?: string };
    const text = g.text || (g.choice ? goalLabel(g.choice, lang) : "");
    return lang === "en" ? inSentence(text) : text;
  }
  if (Array.isArray(value)) {
    // What the patient said stands in for a catch-all choice ("several therapies and treatments", "DSA").
    const other = id === "6.5" ? "Other treatments" : id === "6.1" ? "Other test" : "";
    const own = id === "6.1" ? extra(profile, "x.test")?.text : said?.text;
    return join(value.map((v) => (String(v) === other && own ? own : choice(q, String(v), lang))), lang);
  }
  if (said?.text) return said.text;
  return choice(q, String(value), lang);
}

/** The same, standing alone on the profile ("52 years", "160 cm"). */
export function fact(q: Question, value: unknown, lang: Lang, profile: SignupProfile): string {
  // A height or weight answered "I don't know" reads "Not known", never "unknown cm" (owner, 29 Dec 2026).
  if ((q.answerType === "Number: height" || q.answerType === "Number: weight") && typeof value !== "number") return measureText(value, "", lang === "en");
  const text = phrase(q, value, lang, profile);
  if (q.answerType === "Number: age") return `${text} ${lang === "en" ? "years" : "साल"}`;
  if (q.answerType === "Number: height") return `${text} cm`;
  if (q.answerType === "Number: weight") return `${text} kg`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The blanks named in one line of a sentence. */
export const blanksIn = (line: string) => [...line.matchAll(/\{([\w.]+)\}/g)].map((m) => m[1]!);

export interface Part {
  moment: Moment;
  /** This patient's questions in this part, in the sheet's order. */
  questions: Question[];
  /** The sentence lines that apply, then a plain line for any question the sentence does not mention. */
  lines: string[];
  answered: number;
}

/** The six parts for this patient. */
export function partsFor(questions: Question[], answers: Record<string, unknown>, lang: Lang): Part[] {
  const sorted = [...questions].sort((a, b) => a.screen - b.screen);
  return MOMENTS.map((moment) => {
    const mine = sorted.filter((q) => momentOf(q) === moment.id);
    const ids = new Set(mine.map((q) => q.questionId));
    const lines = moment.lines[lang].filter((line) => blanksIn(line).every((id) => ids.has(id)));
    const covered = new Set(lines.flatMap(blanksIn));
    for (const q of mine) if (!covered.has(q.questionId) && moment.id !== "safety") lines.push(`${labelOf(q, lang)}: {${q.questionId}}${lang === "en" ? "." : "।"}`);
    return { moment, questions: mine, lines, answered: mine.filter((q) => has(answers[q.questionId])).length };
  });
}

export const has = (v: unknown) => v !== undefined && v !== null && !(Array.isArray(v) && v.length === 0);

/** The pain travels down a leg or an arm, and Kynex does not yet know which side. */
export const needsSide = (answers: Record<string, unknown>, profile: SignupProfile) => typeof answers["2.7"] === "string" && /leg|arm/.test(answers["2.7"]) && !extra(profile, "x.side");

/**
 * The next thing to ask in a part: the first question in its sentence without an answer, or the side the pain
 * travels down. Null: nothing is left.
 */
export function nextIn(part: Part, answers: Record<string, unknown>, profile: SignupProfile): string | null {
  for (const id of part.lines.flatMap(blanksIn)) {
    if (!has(answers[id])) return id;
    if (id === "2.7" && needsSide(answers, profile)) return "x.side";
  }
  return null;
}

/** A part is finished when every question that must be answered has been. */
export const finished = (part: Part, answers: Record<string, unknown>) => part.questions.every((q) => !q.required || has(answers[q.questionId]));

/** What Kynex asks for one blank, in the patient's language. */
export function askFor(key: string, questions: Question[], answers: Record<string, unknown>, lang: Lang): string {
  if (key === "x.side") {
    const leg = String(answers["2.7"] ?? "").includes("leg");
    return lang === "en" ? (leg ? "Which leg?" : "Which arm?") : leg ? "कौन सा पैर?" : "कौन सा हाथ?";
  }
  const q = questions.find((x) => x.questionId === key);
  return q ? short(q, lang) : "";
}

/** Things Kynex keeps in mind for later, worked out from what the patient said. Never a diagnosis. */
export function remembers(answers: Record<string, unknown>, profile: SignupProfile): ("gently" | "let_down")[] {
  const out: ("gently" | "let_down")[] = [];
  if (extra(profile, "x.exercise")?.text === "worse") out.push("gently");
  const tried = answers["6.5"];
  if (extra(profile, "x.helped")?.text === "nothing" && Array.isArray(tried) && tried.some((t) => t !== "Nothing yet")) out.push("let_down");
  return out;
}
