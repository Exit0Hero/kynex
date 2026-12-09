/**
 * The questions for the "Talk to Kynex" trial (D-061 / D-065), third version, 10 Dec 2026.
 *
 * Every question of QI Spine's Level 1 patient questionnaire is covered here (the "qi" field
 * gives its number in that document), because each one feeds the outcome. They are not asked
 * as a form, though: the questions are grouped into topics, and each topic can start with one
 * open question (an "opener"). Kynex fills every answer the patient's words already give and
 * asks only for what is still missing.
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

/** The questions are grouped into topics, so related ones can be answered in one go. */
export type Topic = "story" | "where" | "history" | "behaviour" | "severity" | "health";

/** A topic's opener is asked only when at least this many of its questions still have no answer. */
export const OPENER_MIN = 3;

export interface TalkQuestion {
  id: string;
  kind: Kind;
  topic: Topic;
  /** An open question that starts a topic: the patient talks, Kynex fills the topic's answers from it. */
  opener?: boolean;
  /** How to say a long list aloud, in natural groups, instead of reading the options. */
  spoken?: { en: string; hi: string };
  /** The question's number in QI Spine's Level 1 questionnaire. */
  qi?: string;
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
  /** Where the question comes from: QI Spine's questionnaire, the doctor's proposed spec, or our own opener. */
  source: "qi" | "spec" | "kynex";
  /** The answer choices are our own wording, not an official list. */
  standIn?: boolean;
}

const has = (a: Answers, id: string, choice: string) => a[id]?.choices?.includes(choice) ?? false;

const YES_NO: Choice[] = [
  { id: "yes", en: "Yes", hi: "हाँ" },
  { id: "no", en: "No", hi: "नहीं" },
];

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
    topic: "story",
    en: "Tell me, in your own words, what has been troubling you.",
    hi: "अपने शब्दों में बताइए, आपको क्या तकलीफ़ है?",
    short: { en: "In your words", hi: "आपके शब्दों में" },
    source: "spec",
  },
  // Where it is and what it feels like
  {
    id: "open_where",
    kind: "text",
    topic: "where",
    opener: true,
    en: "Where do you feel it, and what does it feel like?",
    hi: "तकलीफ़ कहाँ-कहाँ है, और कैसी महसूस होती है?",
    short: { en: "Where and what, in your words", hi: "कहाँ और कैसी, आपके शब्दों में" },
    source: "kynex",
  },
  {
    id: "symptoms",
    kind: "many",
    topic: "where",
    qi: "1, 2",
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
    topic: "where",
    qi: "3",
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
    id: "other_areas",
    kind: "many",
    topic: "where",
    qi: "4",
    en: "Is there pain anywhere else?",
    hi: "क्या कहीं और भी दर्द है?",
    short: { en: "Other areas", hi: "और जगहें" },
    choices: [
      { id: "neck", en: "Neck", hi: "गर्दन" },
      { id: "upper_back", en: "Upper back", hi: "ऊपरी पीठ" },
      { id: "mid_back", en: "Mid back", hi: "बीच की पीठ" },
      { id: "lower_back", en: "Lower back", hi: "कमर" },
      { id: "shoulder", en: "Shoulder", hi: "कंधा" },
      { id: "elbow", en: "Elbow", hi: "कोहनी" },
      { id: "wrist_hand", en: "Wrist or hand", hi: "कलाई या हाथ" },
      { id: "hip", en: "Hip", hi: "कूल्हा" },
      { id: "knee", en: "Knee", hi: "घुटना" },
      { id: "ankle_foot", en: "Ankle or foot", hi: "टखना या पैर" },
      { id: "none", en: "Nowhere else", hi: "कहीं और नहीं" },
    ],
    source: "qi",
    // The document shows a body map here; this list of areas is ours.
    standIn: true,
  },
  {
    id: "spread",
    kind: "one",
    topic: "where",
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
    topic: "where",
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
  // How it started and how it has gone
  {
    id: "open_history",
    kind: "text",
    topic: "history",
    opener: true,
    en: "How did this start, and how has it been since then?",
    hi: "यह कैसे शुरू हुआ, और तब से कैसा चल रहा है?",
    short: { en: "How it started, in your words", hi: "कैसे शुरू हुआ, आपके शब्दों में" },
    source: "kynex",
  },
  {
    id: "how_long",
    kind: "one",
    topic: "history",
    qi: "4",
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
    topic: "history",
    qi: "7",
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
    id: "episodes",
    kind: "one",
    topic: "history",
    qi: "11",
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
    id: "pattern",
    kind: "one",
    topic: "history",
    qi: "5",
    en: "Is the pain always there, or does it come and go?",
    hi: "क्या दर्द लगातार रहता है, या आता-जाता रहता है?",
    short: { en: "Pattern", hi: "दर्द का ढंग" },
    choices: [
      { id: "constant", en: "Always there", hi: "लगातार रहता है" },
      { id: "intermittent", en: "Comes and goes", hi: "आता-जाता रहता है" },
    ],
    source: "qi",
  },
  {
    id: "trend",
    kind: "one",
    topic: "history",
    qi: "6",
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
  // What changes it through the day
  {
    id: "open_behaviour",
    kind: "text",
    topic: "behaviour",
    opener: true,
    en: "Through the day, what makes it worse, and what gives you relief?",
    hi: "दिन भर में किन चीज़ों से तकलीफ़ बढ़ती है, और किससे आराम मिलता है?",
    short: { en: "Your day with it, in your words", hi: "आपका दिन, आपके शब्दों में" },
    source: "kynex",
  },
  {
    id: "worse",
    kind: "many",
    topic: "behaviour",
    qi: "9",
    en: "What makes it worse?",
    hi: "किन चीज़ों से तकलीफ़ बढ़ती है?",
    short: { en: "Makes it worse", hi: "तकलीफ़ बढ़ती है" },
    choices: TRIGGERS,
    source: "qi",
  },
  {
    id: "better",
    kind: "many",
    topic: "behaviour",
    qi: "10",
    en: "What makes it better?",
    hi: "किन चीज़ों से आराम मिलता है?",
    short: { en: "Makes it better", hi: "आराम मिलता है" },
    choices: TRIGGERS,
    source: "qi",
  },
  {
    id: "settle",
    kind: "one",
    topic: "behaviour",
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
    topic: "behaviour",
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
    topic: "behaviour",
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
  // How bad it is (the 0 to 10 pain score)
  {
    id: "pain_now",
    kind: "scale",
    topic: "severity",
    en: "From 0 to 10, how much pain do you have right now, at rest?",
    hi: "0 से 10 में, अभी आराम की हालत में कितना दर्द है?",
    short: { en: "Pain at rest", hi: "आराम में दर्द" },
    scale: { min: 0, max: 10, low: { en: "No pain", hi: "कोई दर्द नहीं" }, high: { en: "Worst pain", hi: "सबसे तेज़ दर्द" } },
    source: "spec",
  },
  {
    id: "pain_worst",
    kind: "scale",
    topic: "severity",
    en: "And from 0 to 10, how bad does it get at its worst?",
    hi: "और 0 से 10 में, सबसे ज़्यादा होने पर कितना दर्द होता है?",
    short: { en: "Pain at its worst", hi: "सबसे ज़्यादा दर्द" },
    scale: { min: 0, max: 10, low: { en: "No pain", hi: "कोई दर्द नहीं" }, high: { en: "Worst pain", hi: "सबसे तेज़ दर्द" } },
    source: "spec",
  },
  // General health
  {
    id: "open_health",
    kind: "text",
    topic: "health",
    opener: true,
    en: "Now about your general health. Do you have any other health conditions, or take any regular medicines?",
    hi: "अब आपकी सेहत के बारे में। क्या आपको कोई और बीमारी है, या आप कोई नियमित दवा लेते हैं?",
    short: { en: "Your health, in your words", hi: "आपकी सेहत, आपके शब्दों में" },
    source: "kynex",
  },
  {
    id: "conditions",
    kind: "many",
    topic: "health",
    qi: "13, 14",
    spoken: {
      en: "Do you have diabetes, blood pressure, thyroid, or a bone or joint condition such as osteoporosis or arthritis? Or anything serious in the past, like cancer, TB, a spine fracture or a stroke?",
      hi: "क्या आपको डायबिटीज़, ब्लड प्रेशर, थायरॉइड, या हड्डी-जोड़ की कोई बीमारी है, जैसे ऑस्टियोपोरोसिस या गठिया? या पहले कभी कोई गंभीर बीमारी, जैसे कैंसर, टीबी, रीढ़ का फ्रैक्चर या स्ट्रोक?",
    },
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
    topic: "health",
    qi: "12",
    spoken: {
      en: "Are you taking any regular medicines? For example pain killers, muscle relaxants, steroids, heart or lung medicines, or calcium and vitamins?",
      hi: "क्या आप कोई नियमित दवा लेते हैं? जैसे दर्द की दवा, मांसपेशियों की दवा, स्टेरॉइड, दिल या फेफड़ों की दवा, या कैल्शियम और विटामिन?",
    },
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
    id: "smoking",
    kind: "yesno",
    topic: "health",
    qi: "13",
    en: "Do you smoke?",
    hi: "क्या आप सिगरेट या बीड़ी पीते हैं?",
    short: { en: "Smoking", hi: "धूम्रपान" },
    choices: YES_NO,
    source: "qi",
  },
  {
    id: "warning",
    kind: "many",
    topic: "health",
    qi: "8",
    spoken: {
      en: "In the last few weeks, have you had any fever, weight loss or loss of appetite? Any weakness in your arms or legs, trouble with balance, trouble passing urine, or numbness around the groin? Or dizziness, headaches, nausea, or trouble speaking, seeing or swallowing?",
      hi: "पिछले कुछ हफ़्तों में क्या आपको बुखार, वज़न कम होना या भूख कम लगना हुआ है? हाथ-पैर में कमज़ोरी, संतुलन बिगड़ना, पेशाब में दिक़्क़त, या जाँघों के बीच सुन्नपन? या चक्कर, सिरदर्द, जी मिचलाना, या बोलने, देखने या निगलने में दिक़्क़त?",
    },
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
    id: "surgery",
    kind: "one",
    topic: "health",
    qi: "15, 16",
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
  {
    id: "surgery_which",
    kind: "one",
    topic: "health",
    qi: "16b",
    en: "Which surgery did you have?",
    hi: "कौन सा ऑपरेशन हुआ था?",
    short: { en: "Which surgery", hi: "कौन सा ऑपरेशन" },
    choices: [
      { id: "disc", en: "Disc surgery (discectomy)", hi: "डिस्क का ऑपरेशन" },
      { id: "decompression", en: "Decompression (laminectomy)", hi: "नस का दबाव हटाने का ऑपरेशन" },
      { id: "fusion", en: "Fusion (rods and screws)", hi: "फ्यूज़न (रॉड और स्क्रू)" },
      { id: "not_sure", en: "Not sure of the name", hi: "नाम पता नहीं" },
    ],
    when: (a) => has(a, "surgery", "done"),
    source: "qi",
    // The document has a dropdown here whose options were not captured; this list is ours.
    standIn: true,
  },
  {
    id: "specialists",
    kind: "yesno",
    topic: "health",
    qi: "17",
    en: "Have you seen any other physiotherapist, bone doctor or specialist for this?",
    hi: "क्या इस तकलीफ़ के लिए आपने किसी और फ़िज़ियो, हड्डी के डॉक्टर या विशेषज्ञ को दिखाया है?",
    short: { en: "Seen someone else", hi: "किसी और को दिखाया" },
    choices: YES_NO,
    source: "qi",
  },
];

export const byId = new Map(QUESTIONS.map((q) => [q.id, q]));

/** A topic's questions that still have no answer (openers aside). */
export function gaps(topic: Topic, answers: Answers): TalkQuestion[] {
  return QUESTIONS.filter((q) => q.topic === topic && !q.opener && !answers[q.id] && (!q.when || q.when(answers)));
}

/**
 * Whether a question is part of this patient's conversation. An opener is, once it has an
 * answer, or while a conversation is on (`live`) and enough of its topic is still unanswered:
 * with nobody listening there is nobody to fill the answers from it, so it is left out.
 */
export function isDue(q: TalkQuestion, answers: Answers, live = true): boolean {
  if (q.opener) return !!answers[q.id] || (live && gaps(q.topic, answers).length >= OPENER_MIN);
  return !q.when || q.when(answers);
}

/** The questions that apply for the answers so far. */
export function applicable(answers: Answers, live = true): TalkQuestion[] {
  return QUESTIONS.filter((q) => isDue(q, answers, live));
}

/** The next question without an answer, starting after `afterId` and wrapping round once. */
export function nextUnanswered(answers: Answers, afterId?: string, live = true): TalkQuestion | undefined {
  const start = afterId ? QUESTIONS.findIndex((q) => q.id === afterId) + 1 : 0;
  const order = [...QUESTIONS.slice(start), ...QUESTIONS.slice(0, start)];
  return order.find((q) => !answers[q.id] && isDue(q, answers, live));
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
  if (q.kind !== "many" && picked.length > 1) return { ok: false, error: 'This question takes one option. Ask the patient which one fits best. If they cannot choose, save it with no option_ids and their own words in "other_text".' };
  // "None" can't be combined with other choices.
  if (q.kind === "many" && picked.includes("none") && (picked.length > 1 || other)) return { ok: false, error: '"none" can\'t be combined with other answers. Ask the patient to clarify.' };
  return { ok: true, value: { choices: picked, ...(other ? { other } : {}), ...(said ? { said } : {}) } };
}
