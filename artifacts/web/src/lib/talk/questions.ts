/**
 * The questions for the "Talk to Kynex" voice trial (D-061 / D-065, 9 Dec 2026).
 *
 * The wording follows the patient questionnaire in the existing QI Spine apps. Where the
 * official answer choices were not visible, the choices here are stand-ins (standIn: true)
 * and must be replaced with QI Spine's own lists before any real use.
 *
 * The order, the choices and what gets saved live here, in Kynex's own code. The voice
 * service only asks and listens, so it can be swapped for another one later.
 */
export type Lang = "en" | "hi";
export type Kind = "yesno" | "one" | "many" | "body" | "bodyMany" | "scale" | "text";

export interface Choice {
  id: string;
  en: string;
  hi: string;
}

export interface TalkQuestion {
  id: string;
  kind: Kind;
  en: string;
  hi: string;
  /** A short name for the summary screen. */
  short: { en: string; hi: string };
  choices?: Choice[];
  /** For scales: the ends of the scale. */
  scale?: { min: number; max: number; low: { en: string; hi: string }; high: { en: string; hi: string } };
  /** Kynex reads the answer back and waits for a yes before saving. */
  confirm?: boolean;
  /** The answer choices are our own stand-ins, not QI Spine's official list. */
  standIn?: boolean;
}

/** One saved answer. Whichever way it was given (voice, tap or typing), it is stored the same way. */
export interface Answer {
  choices?: string[];
  number?: number;
  text?: string;
  skipped?: boolean;
  how: "voice" | "tap" | "typed";
}

const YES_NO: Choice[] = [
  { id: "yes", en: "Yes", hi: "हाँ" },
  { id: "no", en: "No", hi: "नहीं" },
];

const BODY: Choice[] = [
  { id: "neck", en: "Neck", hi: "गर्दन" },
  { id: "shoulder", en: "Shoulder", hi: "कंधा" },
  { id: "upper_back", en: "Upper back", hi: "ऊपरी पीठ" },
  { id: "mid_back", en: "Mid back", hi: "बीच की पीठ" },
  { id: "lower_back", en: "Lower back", hi: "कमर" },
  { id: "hip", en: "Hip or buttock", hi: "कूल्हा" },
  { id: "thigh", en: "Thigh", hi: "जाँघ" },
  { id: "knee", en: "Knee", hi: "घुटना" },
  { id: "calf", en: "Calf", hi: "पिंडली" },
  { id: "foot", en: "Ankle or foot", hi: "टखना या पैर" },
  { id: "elbow", en: "Elbow", hi: "कोहनी" },
  { id: "hand", en: "Wrist or hand", hi: "कलाई या हाथ" },
];

const TRIGGERS: Choice[] = [
  { id: "bending", en: "Bending", hi: "झुकना" },
  { id: "carrying", en: "Carrying weight", hi: "वज़न उठाना" },
  { id: "lying", en: "Lying down", hi: "लेटना" },
  { id: "sitting", en: "Sitting", hi: "बैठना" },
  { id: "standing", en: "Standing", hi: "खड़े रहना" },
  { id: "walking", en: "Walking", hi: "चलना" },
  { id: "none", en: "None of these", hi: "इनमें से कोई नहीं" },
];

export const QUESTIONS: TalkQuestion[] = [
  {
    id: "pain_now",
    kind: "yesno",
    en: "Do you currently feel pain in any part of your body?",
    hi: "क्या आपको अभी शरीर के किसी हिस्से में दर्द है?",
    short: { en: "Pain right now", hi: "अभी दर्द" },
    choices: YES_NO,
  },
  {
    id: "tingling",
    kind: "yesno",
    en: "Have you ever felt tingling, numbness, heaviness or stiffness in your arms or legs?",
    hi: "क्या आपको कभी हाथ या पैर में झनझनाहट, सुन्नपन, भारीपन या जकड़न महसूस हुई है?",
    short: { en: "Tingling or numbness", hi: "झनझनाहट या सुन्नपन" },
    choices: YES_NO,
  },
  {
    id: "where_most",
    kind: "body",
    en: "Where do you feel the most pain?",
    hi: "आपको सबसे ज़्यादा दर्द कहाँ होता है?",
    short: { en: "Worst pain", hi: "सबसे ज़्यादा दर्द" },
    choices: BODY,
    confirm: true,
    standIn: true,
  },
  {
    id: "other_areas",
    kind: "bodyMany",
    en: "Are there any other areas where you feel pain?",
    hi: "क्या किसी और जगह भी दर्द होता है?",
    short: { en: "Other painful areas", hi: "दर्द की और जगहें" },
    choices: [...BODY, { id: "none", en: "Nowhere else", hi: "और कहीं नहीं" }],
    standIn: true,
  },
  {
    id: "how_long",
    kind: "one",
    en: "How long have you been experiencing this pain?",
    hi: "यह दर्द आपको कब से है?",
    short: { en: "How long", hi: "कब से" },
    choices: [
      { id: "lt1m", en: "Less than 1 month", hi: "1 महीने से कम" },
      { id: "1to3m", en: "1 to 3 months", hi: "1 से 3 महीने" },
      { id: "3to6m", en: "3 to 6 months", hi: "3 से 6 महीने" },
      { id: "gt6m", en: "More than 6 months", hi: "6 महीने से ज़्यादा" },
    ],
    standIn: true,
  },
  {
    id: "pattern",
    kind: "one",
    en: "How would you describe the pattern of your pain?",
    hi: "आपका दर्द किस तरह का रहता है?",
    short: { en: "Pattern", hi: "दर्द का तरीका" },
    choices: [
      { id: "constant", en: "Constant, it's always there", hi: "लगातार बना रहता है" },
      { id: "comes_goes", en: "It comes and goes", hi: "आता-जाता रहता है" },
    ],
    standIn: true,
  },
  {
    id: "trend",
    kind: "one",
    en: "Since it started, how has your pain changed?",
    hi: "जब से शुरू हुआ है, दर्द में क्या बदलाव आया है?",
    short: { en: "Getting better or worse", hi: "बेहतर या बदतर" },
    choices: [
      { id: "improving", en: "Improving", hi: "कम हो रहा है" },
      { id: "same", en: "Staying the same", hi: "वैसा ही है" },
      { id: "worsening", en: "Getting worse", hi: "बढ़ रहा है" },
    ],
    standIn: true,
  },
  {
    id: "cause",
    kind: "many",
    en: "What caused your recent pain episode?",
    hi: "इस बार दर्द किस वजह से शुरू हुआ?",
    short: { en: "What caused it", hi: "दर्द की वजह" },
    choices: [
      { id: "lifting", en: "Lifting weight", hi: "वज़न उठाने से" },
      { id: "bending", en: "Bending", hi: "झुकने से" },
      { id: "fall", en: "A fall or accident", hi: "गिरने या चोट से" },
      { id: "long_sitting", en: "Sitting for long hours", hi: "देर तक बैठने से" },
      { id: "sport", en: "Sport or exercise", hi: "खेल या कसरत से" },
      { id: "not_sure", en: "Not sure", hi: "पता नहीं" },
    ],
    standIn: true,
  },
  {
    id: "worse",
    kind: "many",
    en: "What makes your pain worse?",
    hi: "किन चीज़ों से दर्द बढ़ता है?",
    short: { en: "Makes it worse", hi: "दर्द बढ़ता है" },
    choices: TRIGGERS,
  },
  {
    id: "better",
    kind: "many",
    en: "What makes your pain better?",
    hi: "किन चीज़ों से दर्द में आराम मिलता है?",
    short: { en: "Makes it better", hi: "आराम मिलता है" },
    choices: TRIGGERS,
  },
  {
    id: "episodes",
    kind: "one",
    en: "How many times have you had such episodes in the last 5 years?",
    hi: "पिछले 5 साल में ऐसा दर्द कितनी बार हुआ है?",
    short: { en: "Episodes in 5 years", hi: "5 साल में कितनी बार" },
    choices: [
      { id: "first", en: "This is the first time", hi: "पहली बार है" },
      { id: "2to3", en: "2 or 3 times", hi: "2 या 3 बार" },
      { id: "more", en: "More than 3 times", hi: "3 बार से ज़्यादा" },
    ],
    standIn: true,
  },
  {
    id: "medication",
    kind: "yesno",
    en: "Are you currently taking any medication to manage your pain?",
    hi: "क्या आप अभी दर्द के लिए कोई दवा ले रहे हैं?",
    short: { en: "Pain medication", hi: "दर्द की दवा" },
    choices: YES_NO,
  },
  {
    id: "pain_score",
    kind: "scale",
    en: "From 0 to 10, how much pain do you feel right now?",
    hi: "0 से 10 में, अभी आपको कितना दर्द है?",
    short: { en: "Pain score", hi: "दर्द का स्कोर" },
    scale: { min: 0, max: 10, low: { en: "No pain", hi: "कोई दर्द नहीं" }, high: { en: "Worst pain", hi: "सबसे तेज़ दर्द" } },
    confirm: true,
  },
  {
    id: "bothersome",
    kind: "one",
    en: "Overall, how bothersome has your pain been in the last 2 weeks?",
    hi: "पिछले 2 हफ़्तों में दर्द ने आपको कितना परेशान किया है?",
    short: { en: "How bothersome", hi: "कितनी परेशानी" },
    choices: [
      { id: "not_at_all", en: "Not at all", hi: "बिल्कुल नहीं" },
      { id: "slightly", en: "Slightly", hi: "थोड़ा" },
      { id: "moderately", en: "Moderately", hi: "ठीक-ठाक" },
      { id: "very_much", en: "Very much", hi: "बहुत" },
      { id: "extremely", en: "Extremely", hi: "बहुत ज़्यादा" },
    ],
  },
  {
    id: "walking",
    kind: "one",
    en: "Are you able to walk comfortably for more than 30 minutes at a stretch?",
    hi: "क्या आप लगातार 30 मिनट से ज़्यादा आराम से चल पाते हैं?",
    short: { en: "Walking", hi: "चलना" },
    choices: [
      { id: "yes", en: "Yes, comfortably", hi: "हाँ, आराम से" },
      { id: "after10", en: "Pain increases after about 10 minutes", hi: "करीब 10 मिनट बाद दर्द बढ़ता है" },
      { id: "cannot", en: "I can hardly walk because of pain", hi: "दर्द की वजह से चल नहीं पाता" },
    ],
    standIn: true,
  },
  {
    id: "sitting",
    kind: "one",
    en: "Can you sit comfortably for a long period of time?",
    hi: "क्या आप देर तक आराम से बैठ पाते हैं?",
    short: { en: "Sitting", hi: "बैठना" },
    choices: [
      { id: "yes", en: "Yes, comfortably", hi: "हाँ, आराम से" },
      { id: "after1h", en: "Pain increases after about 1 hour", hi: "करीब 1 घंटे बाद दर्द बढ़ता है" },
      { id: "few_min", en: "Only for a few minutes", hi: "बस कुछ मिनट" },
    ],
    standIn: true,
  },
  {
    id: "sleeping",
    kind: "one",
    en: "Do you have pain while sleeping?",
    hi: "क्या सोते समय आपको दर्द होता है?",
    short: { en: "Sleeping", hi: "सोना" },
    choices: [
      { id: "no", en: "No", hi: "नहीं" },
      { id: "sometimes", en: "Sometimes", hi: "कभी-कभी" },
      { id: "wakes", en: "Yes, it wakes me up", hi: "हाँ, नींद खुल जाती है" },
    ],
    standIn: true,
  },
  {
    id: "story",
    kind: "text",
    en: "In your own words, tell us about your pain.",
    hi: "अपने शब्दों में अपने दर्द के बारे में बताइए।",
    short: { en: "In your words", hi: "आपके शब्दों में" },
  },
];

export const byId = new Map(QUESTIONS.map((q) => [q.id, q]));

/** The next question without an answer, starting after `afterId` and wrapping round once. */
export function nextUnanswered(answers: Record<string, Answer>, afterId?: string): TalkQuestion | undefined {
  const start = afterId ? QUESTIONS.findIndex((q) => q.id === afterId) + 1 : 0;
  const order = [...QUESTIONS.slice(start), ...QUESTIONS.slice(0, start)];
  return order.find((q) => !answers[q.id]);
}

/** The answer as the patient would read it. */
export function answerText(q: TalkQuestion, a: Answer | undefined, lang: Lang): string {
  if (!a) return "";
  if (a.skipped) return lang === "en" ? "Skipped" : "छोड़ा गया";
  if (q.kind === "scale") return a.number === undefined ? "" : `${a.number} / ${q.scale?.max ?? 10}`;
  if (q.kind === "text") return a.text ?? "";
  const labels = (a.choices ?? []).map((id) => q.choices?.find((c) => c.id === id)?.[lang] ?? id);
  return labels.join(", ");
}

export type SaveResult = { ok: true } | { ok: false; error: string };

/** Checks an answer against the question, then stores it. The same check runs for voice, tap and typing. */
export function checkAnswer(q: TalkQuestion, raw: { choices?: unknown; number?: unknown; text?: unknown }): { ok: true; value: Omit<Answer, "how"> } | { ok: false; error: string } {
  if (q.kind === "scale") {
    const n = typeof raw.number === "number" ? raw.number : Number.NaN;
    const { min, max } = q.scale ?? { min: 0, max: 10 };
    if (!Number.isFinite(n) || n < min || n > max) return { ok: false, error: `Give a whole number from ${min} to ${max} in "number".` };
    return { ok: true, value: { number: Math.round(n) } };
  }
  if (q.kind === "text") {
    const t = typeof raw.text === "string" ? raw.text.trim() : "";
    if (!t) return { ok: false, error: 'Put the patient\'s own words in "text".' };
    return { ok: true, value: { text: t.slice(0, 600) } };
  }
  const allowed = new Set((q.choices ?? []).map((c) => c.id));
  const given = Array.isArray(raw.choices) ? raw.choices.filter((c): c is string => typeof c === "string") : [];
  const picked = [...new Set(given.filter((c) => allowed.has(c)))];
  if (picked.length === 0 || picked.length !== new Set(given).size) {
    return { ok: false, error: `Use only these option ids in "option_ids": ${[...allowed].join(", ")}.` };
  }
  const many = q.kind === "many" || q.kind === "bodyMany";
  if (!many && picked.length > 1) return { ok: false, error: "This question takes one option only. Ask the patient which one." };
  // "None" can't be combined with other choices.
  if (many && picked.includes("none") && picked.length > 1) return { ok: false, error: '"none" can\'t be combined with other options. Ask the patient to clarify.' };
  return { ok: true, value: { choices: picked } };
}
