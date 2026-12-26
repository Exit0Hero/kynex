import { goalLabel, goalsForAge, WRITE_OWN } from "../goals.ts";
import { optionText } from "../questions-hi.ts";
import { opt as opt12, type Lang } from "../signup12/words.ts";
import { isOwn, type DQ } from "./api.ts";

/**
 * The words of the detailed assessment (approved 26 Dec 2026), in English and in everyday Hinglish (D-100). The saved
 * answer is always the English one. The Hinglish wording has not been read by a person yet.
 */
type Words = { en: string; hi: string };

export const PARTS: Words[] = [
  { en: "Your pain", hi: "आपका दर्द" },
  { en: "Your day and night", hi: "आपका दिन और रात" },
  { en: "Your health", hi: "आपकी सेहत" },
  { en: "Your life and goals", hi: "आपकी ज़िंदगी और लक्ष्य" },
];

/** `ask`: how Kynex says it aloud, when the written question needs its choices to make sense to the ear. */
const ASK: Record<string, Words & { ask?: Words }> = {
  d1: { en: "How bad is the pain when you rest?", hi: "आराम करते समय दर्द कितना होता है?", ask: { en: "From 0 to 10, how bad is the pain when you rest?", hi: "0 से 10 में, आराम करते समय दर्द कितना होता है?" } },
  "2.6": { en: "How bad is it at its worst?", hi: "सबसे ज़्यादा होने पर दर्द कितना होता है?", ask: { en: "And from 0 to 10, how bad is it at its worst?", hi: "और 0 से 10 में, सबसे ज़्यादा होने पर दर्द कितना होता है?" } },
  d3: { en: "When something brings on the pain, how soon does it start?", hi: "जब किसी काम से दर्द होता है, तो कितनी देर में शुरू होता है?" },
  d4: { en: "Once it starts, how long does it take to settle?", hi: "एक बार शुरू होने के बाद, दर्द कितनी देर में कम होता है?" },
  d5: { en: "Besides pain, what do you feel there?", hi: "दर्द के अलावा वहाँ और क्या महसूस होता है?" },
  d6: { en: "Does any of these also make it worse?", hi: "क्या इनमें से किसी चीज़ से भी दर्द बढ़ता है?", ask: { en: "What else makes it worse? For example twisting, coughing or sneezing.", hi: "और किस चीज़ से दर्द बढ़ता है? जैसे मुड़ना, खाँसना या छींकना।" } },
  d7: { en: "Does any of these also ease it?", hi: "क्या इनमें से किसी चीज़ से भी आराम मिलता है?", ask: { en: "What else eases it? For example heat or medicine.", hi: "और किस चीज़ से आराम मिलता है? जैसे सिकाई या दवा।" } },
  "2.11": { en: "When is the pain worst?", hi: "दर्द सबसे ज़्यादा कब होता है?" },
  d9: { en: "Are you stiff when you wake up?", hi: "सुबह उठने पर क्या शरीर में जकड़न रहती है?", ask: { en: "Are you stiff when you wake up? If yes, for how long?", hi: "सुबह उठने पर क्या शरीर में जकड़न रहती है? अगर हाँ, तो कितनी देर?" } },
  "4.7": { en: "Does the pain affect your sleep?", hi: "क्या दर्द आपकी नींद पर असर डालता है?" },
  d11: { en: "After you rest, how is the pain?", hi: "आराम करने के बाद दर्द कैसा रहता है?", ask: { en: "After you rest, is the pain better or worse?", hi: "आराम करने के बाद दर्द कम होता है या बढ़ता है?" } },
  d12: { en: "After you move about, how is the pain?", hi: "चलने-फिरने के बाद दर्द कैसा रहता है?", ask: { en: "After you move about, is the pain better or worse?", hi: "चलने-फिरने के बाद दर्द कम होता है या बढ़ता है?" } },
  d13: { en: "Have you had this kind of pain before?", hi: "क्या ऐसा दर्द पहले भी हुआ है?" },
  d14: { en: "Do you also have any of these?", hi: "क्या आपको इनमें से भी कुछ है?", ask: { en: "Do you also have high blood pressure, a heart condition or something else?", hi: "क्या आपको हाई BP, दिल की बीमारी या कुछ और भी है?" } },
  d15: { en: "Do any of these apply to you?", hi: "क्या इनमें से कुछ आप पर लागू होता है?" },
  d16: { en: "Have you had an operation before, or has a doctor suggested treatment?", hi: "क्या पहले कभी operation हुआ है, या डॉक्टर ने कोई इलाज सुझाया है?" },
  "6.1": { en: "Have you had any scans or tests for this?", hi: "क्या इसके लिए कोई स्कैन या टेस्ट हुआ है?" },
  "5.3": { en: "What does a normal day look like for you?", hi: "आपका आम दिन कैसा रहता है?" },
  d19: { en: "How stressful is your work?", hi: "आपके काम में कितना stress रहता है?" },
  d20: { en: "What do you enjoy in your free time?", hi: "खाली समय में आपको क्या करना पसंद है?" },
  d21: { en: "What would you like to do first, without pain?", hi: "बिना दर्द के आप सबसे पहले क्या करना चाहेंगे?" },
  "7.1": { en: "What is your big goal: one thing you want to do again without pain?", hi: "आपका सबसे बड़ा लक्ष्य क्या है: ऐसा एक काम जो आप फिर से बिना दर्द के करना चाहते हैं?" },
};

/** The choices of the new questions. The published sheet's own choices have their wording in questions-hi.ts. */
export const HI_D: Record<string, string> = {
  "Straight away": "तुरंत",
  "Within 5 minutes": "5 मिनट के अंदर",
  "5 to 30 minutes": "5 से 30 मिनट में",
  "After more than 30 minutes": "30 मिनट से ज़्यादा के बाद",
  "30 minutes to 2 hours": "30 मिनट से 2 घंटे में",
  Longer: "इससे ज़्यादा देर में",
  Stiffness: "जकड़न",
  Heaviness: "भारीपन",
  Tingling: "झनझनाहट",
  Numbness: "सुन्नपन",
  Twisting: "मुड़ना",
  "Coughing or sneezing": "खाँसना या छींकना",
  Heat: "गर्म सिकाई",
  Medicine: "दवा",
  No: "नहीं",
  "Up to 30 minutes": "30 मिनट तक",
  "30 to 60 minutes": "30 से 60 मिनट",
  "More than an hour": "एक घंटे से ज़्यादा",
  Better: "आराम मिलता है",
  Worse: "दर्द बढ़ जाता है",
  "No change": "कोई फ़र्क़ नहीं",
  "No, this is the first time": "नहीं, यह पहली बार है",
  Once: "एक बार",
  "A few times": "कुछ बार",
  "It keeps coming back": "बार-बार होता है",
  "High blood pressure": "हाई BP",
  "A heart condition": "दिल की बीमारी",
  "Steroid medicines for a long time": "लंबे समय से steroid की दवाएँ",
  "An illness or treatment that lowers your immunity": "ऐसी बीमारी या इलाज जिससे immunity कम होती है",
  "Drugs taken by injection": "इंजेक्शन से लिए जाने वाले drugs",
  "An operation more than a year ago": "एक साल से ज़्यादा पहले operation",
  "Doctor suggested surgery": "डॉक्टर ने सर्जरी की सलाह दी",
  "Doctor suggested injections": "डॉक्टर ने इंजेक्शन की सलाह दी",
  "Doctor suggested another treatment": "डॉक्टर ने किसी और इलाज की सलाह दी",
  Low: "कम",
  Medium: "ठीक-ठाक",
  High: "ज़्यादा",
  "I do not work": "अभी काम नहीं करते",
  Walking: "टहलना",
  Sport: "खेलना",
  "Gym or yoga": "जिम या योग",
  Gardening: "बागवानी",
  "Sit for 30 minutes": "30 मिनट बैठना",
  "Sleep through the night": "पूरी रात सोना",
  "Walk for 30 minutes": "30 मिनट चलना",
  "Climb stairs easily": "आसानी से सीढ़ियाँ चढ़ना",
  "None of these": "इनमें से कोई नहीं",
};

export const T = {
  title: { en: "Detailed assessment", hi: "विस्तृत assessment" },
  yours: { en: "Your detailed assessment", hi: "आपका विस्तृत assessment" },
  fourParts: { en: "Four short parts. Stop after any question, your answers are kept.", hi: "चार छोटे हिस्से। किसी भी सवाल के बाद रुक सकते हैं, आपके जवाब सेव रहेंगे।" },
  one: { en: "Choose one", hi: "एक चुनिए" },
  all: { en: "Choose all that apply.", hi: "जो भी लागू हो, सब चुनिए।" },
  everyone: { en: "I ask everyone.", hi: "मैं यह सबसे पूछता हूँ।" },
  else: { en: "Something else", hi: "कुछ और" },
  yourWords: { en: "In your own words", hi: "अपने शब्दों में लिखिए" },
  noPain: { en: "0 is no pain", hi: "0 यानी दर्द नहीं" },
  worstPain: { en: "10 is the worst pain", hi: "10 यानी सबसे ज़्यादा दर्द" },
  carryOn: { en: "Carry on now, or finish later. Your answers are kept.", hi: "अभी जारी रखिए, या बाद में पूरा कीजिए। आपके जवाब सेव रहेंगे।" },
  finishLater: { en: "Finish later", hi: "बाद में पूरा करें" },
  next: { en: "What happens next", hi: "अब आगे क्या होगा" },
  home: { en: "Go to my home", hi: "मेरे होम पर जाएँ" },
  done: { en: "Done", hi: "हो गया" },
} satisfies Record<string, Words>;

export const partOf = (n: number, lang: Lang) => PARTS[n - 1]![lang];
export const questionsIn = (n: number, lang: Lang) => (lang === "en" ? `${n} questions` : `${n} सवाल`);
export const partDone = (n: number, lang: Lang) => (lang === "en" ? `Part ${n} is done. Thank you.` : `हिस्सा ${n} पूरा हुआ। शुक्रिया।`);
export const startPart = (n: number, begun: boolean, lang: Lang) => (lang === "en" ? `${begun ? "Continue" : "Start"} part ${n}` : begun ? `हिस्सा ${n} जारी रखें` : `हिस्सा ${n} शुरू करें`);
export const askD = (id: string, prompt: string, lang: Lang) => ASK[id]?.[lang] ?? prompt;
/** As Kynex says it. */
export const aloudD = (id: string, prompt: string, lang: Lang) => ASK[id]?.ask?.[lang] ?? askD(id, prompt, lang);

/** One choice's words. */
export function optD(id: string, option: string, lang: Lang): string {
  if (id === "7.1") return option === WRITE_OWN ? T.else[lang] : goalLabel(option, lang);
  if (lang === "en") return option;
  if (id.includes(".")) {
    const hi = optionText({ questionId: id, prompt: "" }, option, "hi");
    if (hi !== option) return hi;
  }
  return HI_D[option] ?? option;
}
/** The goals this patient is offered: six, picked for their age, that the published question also has. */
export const goalsFor = (q: DQ, age: number | null) => goalsForAge(age ?? undefined).map((g) => g.label).filter((l) => q.options.includes(l));
/** The choices on the screen, without "none" and without the patient's own words. */
export const choicesOf = (q: DQ, age: number | null) => (q.kind === "goal" ? goalsFor(q, age) : q.options.filter((o) => o !== q.none));
export const labelsD = (q: DQ, age: number | null, lang: Lang) => (lang === "en" ? undefined : Object.fromEntries([...choicesOf(q, age), ...(q.none ? [q.none] : [])].map((o) => [o, optD(q.id, o, lang)])));

const list = (items: string[], lang: Lang) => (items.length < 2 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} ${lang === "en" ? "and" : "और"} ${items[items.length - 1]}`);
const lower = (s: string) => (/^(X-ray|MRI|CT)/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));

/** Under the question: one answer or several, and what the patient has already told Kynex. */
export function howD(q: DQ, lang: Lang): string {
  if (q.kind === "number") return "";
  if (q.kind !== "many") return T.one[lang];
  if (q.safety) return `${T.all[lang]} ${T.everyone[lang]}`;
  if (!q.told.length) return T.all[lang];
  const known = list(q.told.slice(0, 3).map((o) => (lang === "en" ? lower(opt12(o, "en")) : opt12(o, "hi"))), lang);
  return lang === "en" ? `${T.all.en} You already told me about ${known}.` : `${T.all.hi} ${known} के बारे में आप पहले बता चुके हैं।`;
}

/** What the patient can say, under Kynex's question. */
export function hintD(q: DQ, age: number | null, lang: Lang): string {
  const en = lang === "en";
  if (q.kind === "number") return en ? "Say a number from 0 to 10." : "0 से 10 में से एक नंबर बताइए।";
  const some = choicesOf(q, age).slice(0, 5).map((o) => optD(q.id, o, lang));
  return `${q.kind === "many" ? (en ? "Say all that apply: " : "जो भी लागू हो, बताइए: ") : en ? "You can say: " : "आप कह सकते हैं: "}${some.join(", ")}${en ? "." : "।"}`;
}

/** "I have kept all three, and will not ask them again" */
export function keptLine(n: number, lang: Lang): string {
  if (lang === "hi") return n === 1 ? "यह जवाब सेव है, इसे दोबारा नहीं पूछूँगा" : `ये ${n} जवाब सेव हैं, इन्हें दोबारा नहीं पूछूँगा`;
  if (n === 1) return "I have kept this, and will not ask it again";
  return `I have kept ${n === 2 ? "both" : n === 3 ? "all three" : `all ${n}`}, and will not ask them again`;
}

/** One kept answer as a short line that makes sense on its own: "Worst in the morning". It only repeats the answer. */
export function keptAs(q: DQ, value: unknown, lang: Lang): string {
  const en = lang === "en";
  const word = (v: unknown): string => (isOwn(v) ? v.other : typeof v === "object" && v !== null && "choice" in v ? ((v as { text?: string }).text ?? optD(q.id, String((v as { choice: string }).choice), lang)) : typeof v === "string" ? optD(q.id, v, lang) : String(v));
  const words = list((Array.isArray(value) ? value : [value]).map((v, i) => (en && i > 0 && typeof v === "string" ? lower(word(v)) : word(v))), lang);
  const low = en ? lower(words) : words;
  switch (q.id) {
    case "2.11":
      if (en) return value === "No pattern" ? "No set time" : value === "Night" ? "Worst at night" : `Worst in the ${low}`;
      return value === "No pattern" ? words : `सबसे ज़्यादा: ${words}`;
    case "d9":
      if (en) return value === "No" ? "Not stiff in the morning" : `Stiff for ${low}`;
      return value === "No" ? "सुबह जकड़न नहीं" : `सुबह जकड़न: ${words}`;
    case "4.7":
    case "5.3":
    case "d16":
      return words;
    case "d1":
      return en ? `At rest: ${words} of 10` : `आराम में: ${words} / 10`;
    case "2.6":
      return en ? `At its worst: ${words} of 10` : `सबसे ज़्यादा: ${words} / 10`;
  }
  const lead: Record<string, Words> = {
    d3: { en: "Starts", hi: "शुरू होता है" },
    d4: { en: "Settles", hi: "कम होता है" },
    d5: { en: "Also there", hi: "और महसूस होता है" },
    d6: { en: "Also worse with", hi: "इससे भी बढ़ता है" },
    d7: { en: "Also eased by", hi: "इससे भी आराम" },
    d11: { en: "After rest", hi: "आराम के बाद" },
    d12: { en: "After moving about", hi: "चलने-फिरने के बाद" },
    d13: { en: "Had it before", hi: "पहले भी हुआ" },
    d14: { en: "You also have", hi: "यह भी है" },
    "6.1": { en: "Scans and tests", hi: "स्कैन और टेस्ट" },
    d19: { en: "Stress at work", hi: "काम का stress" },
    d20: { en: "You enjoy", hi: "पसंद है" },
    d21: { en: "First", hi: "सबसे पहले" },
    "7.1": { en: "Big goal", hi: "बड़ा लक्ष्य" },
  };
  const l = lead[q.id];
  return l ? `${l[lang]}: ${low}` : words;
}
