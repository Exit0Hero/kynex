/**
 * The questions for the "Talk to Kynex" voice trial (D-061 / D-065), second version, 9 Dec 2026.
 *
 * Sources:
 * - "Dr App consult level questions" (QI Spine's Level 1 patient questionnaire): the wording and
 *   the official answer choices. Marked source "qi".
 * - "app_assessment_spec" (the doctor's proposed assessment fields): pain severity and how quickly
 *   it settles, 24-hour behaviour (morning stiffness, night pain) and warning signs. Marked
 *   source "spec". Where that document gives no patient-facing choices, the choices here are our
 *   own wording (standIn: true) for QI Spine's doctor to confirm.
 *
 * The order, the choices and what gets saved live here, in Kynex's own code. The voice service
 * only asks and listens, so it can be swapped for another one later.
 *
 * Answers are flexible: besides the choices, an answer can carry "other" (something that fits no
 * choice) and "said" (the patient's own words), so nothing the patient tells us is lost.
 */
export type Lang = "en" | "hi";
export type Kind = "yesno" | "one" | "many" | "scale" | "text";

export interface Choice {
  id: string;
  en: string;
  hi: string;
}

/** One saved answer. Whichever way it was given (voice, tap or typing), it is stored the same way. */
export interface Answer {
  choices?: string[];
  number?: number;
  text?: string;
  /** Something the patient said that fits none of the choices. */
  other?: string;
  /** Extra detail in the patient's own words. */
  said?: string;
  skipped?: boolean;
  how: "voice" | "tap" | "typed";
}

export type Answers = Record<string, Answer>;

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
  /** Asked only when this is true for the answers so far. */
  when?: (answers: Answers) => boolean;
  /** Kynex reads the answer back and waits for a yes before saving. */
  confirm?: boolean;
  /** Where the question comes from: QI Spine's questionnaire, or the doctor's proposed spec. */
  source: "qi" | "spec";
  /** The answer choices are our own wording, not an official list. */
  standIn?: boolean;
}

const has = (a: Answers, id: string, choice: string) => a[id]?.choices?.includes(choice) ?? false;

const TRIGGERS: Choice[] = [
  { id: "sitting", en: "Sitting", hi: "बैठना" },
  { id: "bending", en: "Bending", hi: "झुकना" },
  { id: "standing", en: "Standing", hi: "खड़े रहना" },
  { id: "walking", en: "Walking", hi: "चलना" },
  { id: "lying", en: "Lying down", hi: "लेटना" },
  { id: "carrying", en: "Carrying weight", hi: "वज़न उठाना" },
  { id: "none", en: "None of these", hi: "इनमें से कोई नहीं" },
];

export const QUESTIONS: TalkQuestion[] = [
  {
    id: "story",
    kind: "text",
    en: "Tell me, in your own words, what has been troubling you.",
    hi: "अपने शब्दों में बताइए, आपको क्या तकलीफ़ है?",
    short: { en: "In your words", hi: "आपके शब्दों में" },
    source: "spec",
  },
  {
    id: "symptoms",
    kind: "many",
    en: "What are you feeling?",
    hi: "आपको क्या-क्या महसूस हो रहा है?",
    short: { en: "What you feel", hi: "क्या महसूस होता है" },
    choices: [
      { id: "pain", en: "Pain", hi: "दर्द" },
      { id: "tingling", en: "Tingling", hi: "झनझनाहट" },
      { id: "numbness", en: "Numbness", hi: "सुन्नपन" },
      { id: "heaviness", en: "Heaviness", hi: "भारीपन" },
      { id: "stiffness", en: "Stiffness", hi: "अकड़न" },
    ],
    source: "qi",
  },
  {
    id: "where_most",
    kind: "one",
    en: "Where do you feel it the most?",
    hi: "सबसे ज़्यादा तकलीफ़ कहाँ है?",
    short: { en: "Main area", hi: "मुख्य जगह" },
    choices: [
      { id: "neck", en: "Neck", hi: "गर्दन" },
      { id: "upper_back", en: "Upper back", hi: "ऊपरी पीठ" },
      { id: "mid_back", en: "Mid back", hi: "बीच की पीठ" },
      { id: "lower_back", en: "Lower back", hi: "कमर" },
      { id: "other", en: "Somewhere else", hi: "कहीं और" },
    ],
    confirm: true,
    source: "qi",
  },
  {
    id: "spread",
    kind: "one",
    en: "Does it travel into your arms or legs?",
    hi: "क्या यह हाथ या पैर में भी जाता है?",
    short: { en: "Does it travel", hi: "क्या फैलता है" },
    choices: [
      { id: "stays", en: "No, it stays in one place", hi: "नहीं, एक ही जगह रहता है" },
      { id: "one_side", en: "Yes, into one arm or leg", hi: "हाँ, एक हाथ या पैर में" },
      { id: "both_sides", en: "Yes, into both arms or legs", hi: "हाँ, दोनों हाथ या पैर में" },
    ],
    source: "spec",
    standIn: true,
  },
  {
    id: "how_far",
    kind: "one",
    en: "How far down does it travel?",
    hi: "यह कहाँ तक जाता है?",
    short: { en: "How far it travels", hi: "कहाँ तक फैलता है" },
    choices: [
      { id: "above", en: "Above the knee or elbow", hi: "घुटने या कोहनी के ऊपर तक" },
      { id: "below", en: "Below the knee or elbow", hi: "घुटने या कोहनी के नीचे तक" },
    ],
    when: (a) => has(a, "spread", "one_side") || has(a, "spread", "both_sides"),
    source: "spec",
    standIn: true,
  },
  {
    id: "how_long",
    kind: "one",
    en: "How long have you been experiencing this?",
    hi: "यह तकलीफ़ आपको कब से है?",
    short: { en: "How long", hi: "कब से" },
    choices: [
      { id: "lt7d", en: "Less than 7 days", hi: "7 दिन से कम" },
      { id: "8d_1m", en: "8 days to 1 month", hi: "8 दिन से 1 महीना" },
      { id: "1_3m", en: "1 to 3 months", hi: "1 से 3 महीने" },
      { id: "gt3m", en: "More than 3 months", hi: "3 महीने से ज़्यादा" },
      { id: "gt1y", en: "More than 1 year", hi: "1 साल से ज़्यादा" },
    ],
    source: "qi",
  },
  {
    id: "cause",
    kind: "many",
    en: "What caused this episode?",
    hi: "इस बार यह किस वजह से शुरू हुआ?",
    short: { en: "What caused it", hi: "वजह" },
    choices: [
      { id: "sports", en: "Sports", hi: "खेल" },
      { id: "bending", en: "Bending", hi: "झुकना" },
      { id: "lifting", en: "Lifting weight", hi: "वज़न उठाना" },
      { id: "gym", en: "Gym", hi: "जिम" },
      { id: "fall", en: "A fall or accident", hi: "गिरना या चोट" },
      { id: "not_sure", en: "Not sure", hi: "पता नहीं" },
      { id: "none", en: "Nothing in particular", hi: "कोई ख़ास वजह नहीं" },
    ],
    source: "qi",
  },
  {
    id: "trend",
    kind: "one",
    en: "Since it started, how has it changed?",
    hi: "जब से शुरू हुआ है, इसमें क्या बदलाव आया है?",
    short: { en: "Better or worse", hi: "बेहतर या बदतर" },
    choices: [
      { id: "improving", en: "Improving", hi: "कम हो रहा है" },
      { id: "worsening", en: "Getting worse", hi: "बढ़ रहा है" },
      { id: "same", en: "No change", hi: "वैसा ही है" },
    ],
    source: "qi",
  },
  {
    id: "worse",
    kind: "many",
    en: "What makes it worse?",
    hi: "किन चीज़ों से तकलीफ़ बढ़ती है?",
    short: { en: "Makes it worse", hi: "तकलीफ़ बढ़ती है" },
    choices: TRIGGERS,
    source: "qi",
  },
  {
    id: "better",
    kind: "many",
    en: "What makes it better?",
    hi: "किन चीज़ों से आराम मिलता है?",
    short: { en: "Makes it better", hi: "आराम मिलता है" },
    choices: TRIGGERS,
    source: "qi",
  },
  {
    id: "pain_now",
    kind: "scale",
    en: "From 0 to 10, how much pain do you have right now, at rest?",
    hi: "0 से 10 में, अभी आराम की हालत में कितना दर्द है?",
    short: { en: "Pain at rest", hi: "आराम में दर्द" },
    scale: { min: 0, max: 10, low: { en: "No pain", hi: "कोई दर्द नहीं" }, high: { en: "Worst pain", hi: "सबसे तेज़ दर्द" } },
    source: "spec",
  },
  {
    id: "pain_worst",
    kind: "scale",
    en: "And from 0 to 10, how bad does it get at its worst?",
    hi: "और 0 से 10 में, सबसे ज़्यादा होने पर कितना दर्द होता है?",
    short: { en: "Pain at its worst", hi: "सबसे ज़्यादा दर्द" },
    scale: { min: 0, max: 10, low: { en: "No pain", hi: "कोई दर्द नहीं" }, high: { en: "Worst pain", hi: "सबसे तेज़ दर्द" } },
    source: "spec",
  },
  {
    id: "settle",
    kind: "one",
    en: "When it flares up, how long does it take to settle?",
    hi: "जब तकलीफ़ बढ़ती है, तो शांत होने में कितना समय लगता है?",
    short: { en: "Time to settle", hi: "शांत होने का समय" },
    choices: [
      { id: "minutes", en: "A few minutes", hi: "कुछ मिनट" },
      { id: "half_hour", en: "About half an hour", hi: "करीब आधा घंटा" },
      { id: "hours", en: "An hour or more", hi: "एक घंटा या ज़्यादा" },
      { id: "all_day", en: "It stays for the rest of the day", hi: "दिन भर बना रहता है" },
    ],
    source: "spec",
    standIn: true,
  },
  {
    id: "morning_stiffness",
    kind: "one",
    en: "Do you feel stiff when you wake up in the morning?",
    hi: "क्या सुबह उठने पर अकड़न महसूस होती है?",
    short: { en: "Morning stiffness", hi: "सुबह की अकड़न" },
    choices: [
      { id: "no", en: "No", hi: "नहीं" },
      { id: "lt30", en: "Yes, for less than 30 minutes", hi: "हाँ, 30 मिनट से कम" },
      { id: "gt30", en: "Yes, for more than 30 minutes", hi: "हाँ, 30 मिनट से ज़्यादा" },
    ],
    source: "spec",
    standIn: true,
  },
  {
    id: "night_pain",
    kind: "one",
    en: "Does the pain trouble you at night?",
    hi: "क्या रात में दर्द परेशान करता है?",
    short: { en: "Night pain", hi: "रात का दर्द" },
    choices: [
      { id: "no", en: "No", hi: "नहीं" },
      { id: "eases", en: "Yes, but it eases when I change position", hi: "हाँ, पर करवट बदलने से आराम मिलता है" },
      { id: "unremitting", en: "Yes, and nothing eases it", hi: "हाँ, और किसी चीज़ से आराम नहीं मिलता" },
    ],
    source: "spec",
    standIn: true,
  },
  {
    id: "warning",
    kind: "many",
    en: "Have you had any of these recently?",
    hi: "क्या हाल में इनमें से कुछ हुआ है?",
    short: { en: "Other symptoms", hi: "अन्य लक्षण" },
    choices: [
      { id: "weight_loss", en: "Weight loss", hi: "वज़न कम होना" },
      { id: "appetite", en: "Loss of appetite", hi: "भूख की कमी" },
      { id: "fever", en: "Fever", hi: "बुखार" },
      { id: "weakness", en: "Weakness in arms or legs", hi: "हाथ या पैर में कमज़ोरी" },
      { id: "balance", en: "Loss of balance", hi: "संतुलन बिगड़ना" },
      { id: "bladder", en: "Trouble passing urine or stool", hi: "पेशाब या शौच में दिक़्क़त" },
      { id: "saddle", en: "Numbness around the groin", hi: "जाँघों के बीच सुन्नपन" },
      { id: "dizziness", en: "Dizziness", hi: "चक्कर आना" },
      { id: "speech_vision", en: "Speech or vision problem", hi: "बोलने या देखने में दिक़्क़त" },
      { id: "swallowing", en: "Difficulty swallowing", hi: "निगलने में कठिनाई" },
      { id: "nausea", en: "Nausea", hi: "जी मिचलाना" },
      { id: "headache", en: "Headache", hi: "सिरदर्द" },
      { id: "none", en: "None of these", hi: "इनमें से कुछ नहीं" },
    ],
    source: "qi",
  },
  {
    id: "episodes",
    kind: "one",
    en: "How many times have you had such episodes in the last 5 years?",
    hi: "पिछले 5 साल में ऐसी तकलीफ़ कितनी बार हुई है?",
    short: { en: "Episodes in 5 years", hi: "5 साल में कितनी बार" },
    choices: [
      { id: "first", en: "This is the first time", hi: "पहली बार है" },
      { id: "once", en: "Once before", hi: "पहले एक बार" },
      { id: "2to5", en: "2 to 5 times", hi: "2 से 5 बार" },
      { id: "continuous", en: "Almost always, with short breaks", hi: "लगभग हमेशा, बीच-बीच में थोड़ा आराम" },
    ],
    source: "qi",
  },
  {
    id: "conditions",
    kind: "many",
    en: "Do you have any of these health conditions?",
    hi: "क्या आपको इनमें से कोई बीमारी है?",
    short: { en: "Health conditions", hi: "बीमारियाँ" },
    choices: [
      { id: "diabetes", en: "Diabetes", hi: "डायबिटीज़" },
      { id: "bp", en: "Blood pressure", hi: "ब्लड प्रेशर" },
      { id: "thyroid", en: "Thyroid", hi: "थायरॉइड" },
      { id: "osteoporosis", en: "Osteoporosis (weak bones)", hi: "ऑस्टियोपोरोसिस (कमज़ोर हड्डियाँ)" },
      { id: "low_vit_d", en: "Low vitamin D", hi: "विटामिन डी की कमी" },
      { id: "ra", en: "Rheumatoid arthritis", hi: "रूमेटॉइड आर्थराइटिस" },
      { id: "as", en: "Ankylosing spondylitis", hi: "एंकिलोज़िंग स्पॉन्डिलाइटिस" },
      { id: "cancer", en: "Cancer", hi: "कैंसर" },
      { id: "spine_fracture", en: "Spine fracture", hi: "रीढ़ की हड्डी का फ्रैक्चर" },
      { id: "tb", en: "Tuberculosis", hi: "टीबी" },
      { id: "stroke", en: "Stroke", hi: "स्ट्रोक" },
      { id: "parkinsons", en: "Parkinson's disease", hi: "पार्किंसन" },
      { id: "avn", en: "Hip joint problem (AVN)", hi: "कूल्हे के जोड़ की समस्या (AVN)" },
      { id: "none", en: "None of these", hi: "इनमें से कोई नहीं" },
    ],
    source: "qi",
  },
  {
    id: "medication",
    kind: "many",
    en: "Are you taking any of these medicines?",
    hi: "क्या आप इनमें से कोई दवा ले रहे हैं?",
    short: { en: "Medicines", hi: "दवाएँ" },
    choices: [
      { id: "pain_killers", en: "Pain killers", hi: "दर्द की दवा" },
      { id: "muscle_relaxants", en: "Muscle relaxants", hi: "मांसपेशियों को आराम देने की दवा" },
      { id: "steroids", en: "Steroids", hi: "स्टेरॉइड" },
      { id: "cardiac", en: "Heart medicines", hi: "दिल की दवा" },
      { id: "lung", en: "Lung medicines", hi: "फेफड़ों की दवा" },
      { id: "calcium", en: "Calcium supplements", hi: "कैल्शियम" },
      { id: "vitamins", en: "Vitamin supplements", hi: "विटामिन" },
      { id: "anti_depressants", en: "Anti-depressants", hi: "डिप्रेशन की दवा" },
      { id: "none", en: "No medicines", hi: "कोई दवा नहीं" },
    ],
    source: "qi",
  },
  {
    id: "surgery",
    kind: "one",
    en: "Have you been advised surgery, or had surgery, for this problem?",
    hi: "क्या इस तकलीफ़ के लिए ऑपरेशन की सलाह दी गई है, या ऑपरेशन हुआ है?",
    short: { en: "Surgery", hi: "ऑपरेशन" },
    choices: [
      { id: "no", en: "No", hi: "नहीं" },
      { id: "advised", en: "Advised, but not done", hi: "सलाह दी गई, पर हुआ नहीं" },
      { id: "done", en: "Yes, I have had surgery", hi: "हाँ, ऑपरेशन हो चुका है" },
    ],
    source: "qi",
  },
];

export const byId = new Map(QUESTIONS.map((q) => [q.id, q]));

/** The questions that apply for the answers so far (some are asked only after a certain answer). */
export function applicable(answers: Answers): TalkQuestion[] {
  return QUESTIONS.filter((q) => !q.when || q.when(answers));
}

/** The next question without an answer, starting after `afterId` and wrapping round once. */
export function nextUnanswered(answers: Answers, afterId?: string): TalkQuestion | undefined {
  const start = afterId ? QUESTIONS.findIndex((q) => q.id === afterId) + 1 : 0;
  const order = [...QUESTIONS.slice(start), ...QUESTIONS.slice(0, start)];
  return order.find((q) => !answers[q.id] && (!q.when || q.when(answers)));
}

/** The labels of the chosen options. */
export function chosenLabels(q: TalkQuestion, a: Answer | undefined, lang: Lang): string[] {
  return (a?.choices ?? []).map((id) => q.choices?.find((c) => c.id === id)?.[lang] ?? id);
}

/** The answer as the patient would read it. */
export function answerText(q: TalkQuestion, a: Answer | undefined, lang: Lang): string {
  if (!a) return "";
  if (a.skipped) return lang === "en" ? "Skipped" : "छोड़ा गया";
  if (q.kind === "scale") return a.number === undefined ? "" : `${a.number} / ${q.scale?.max ?? 10}`;
  if (q.kind === "text") return a.text ?? "";
  return [...chosenLabels(q, a, lang), ...(a.other ? [a.other] : [])].join(", ");
}

/**
 * Checks an answer against the question. The same check runs for voice, tap and typing.
 * Choice questions accept the listed choices, and also "other": words that fit no choice,
 * so the patient is never forced into an option that isn't true for them.
 */
export function checkAnswer(
  q: TalkQuestion,
  raw: { choices?: unknown; number?: unknown; text?: unknown; other?: unknown; said?: unknown },
): { ok: true; value: Omit<Answer, "how"> } | { ok: false; error: string } {
  const words = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);
  const said = words(raw.said, 400);
  if (q.kind === "scale") {
    const n = typeof raw.number === "number" ? raw.number : Number.NaN;
    const { min, max } = q.scale ?? { min: 0, max: 10 };
    if (!Number.isFinite(n) || n < min || n > max) return { ok: false, error: `Give a whole number from ${min} to ${max} in "number".` };
    return { ok: true, value: { number: Math.round(n), ...(said ? { said } : {}) } };
  }
  if (q.kind === "text") {
    const t = words(raw.text, 800) ?? said;
    if (!t) return { ok: false, error: 'Put the patient\'s own words in "text".' };
    return { ok: true, value: { text: t } };
  }
  const allowed = new Set((q.choices ?? []).map((c) => c.id));
  const given = Array.isArray(raw.choices) ? raw.choices.filter((c): c is string => typeof c === "string") : [];
  const unknown = given.filter((c) => !allowed.has(c));
  const picked = [...new Set(given.filter((c) => allowed.has(c)))];
  const other = words(raw.other, 200);
  if (unknown.length) return { ok: false, error: `These are not option ids for this question: ${unknown.join(", ")}. Use ${[...allowed].join(", ")}, or put the patient's words in "other_text".` };
  if (picked.length === 0 && !other) return { ok: false, error: `Give option ids (${[...allowed].join(", ")}), or put what the patient said in "other_text" if no option fits.` };
  if (q.kind !== "many" && picked.length > 1) return { ok: false, error: "This question takes one option only. Ask the patient which one fits best." };
  // "None" can't be combined with other choices.
  if (q.kind === "many" && picked.includes("none") && (picked.length > 1 || other)) return { ok: false, error: '"none" can\'t be combined with other answers. Ask the patient to clarify.' };
  return { ok: true, value: { choices: picked, ...(other ? { other } : {}), ...(said ? { said } : {}) } };
}
