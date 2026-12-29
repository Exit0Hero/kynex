/**
 * The 12 sign-up questions as the patient reads and hears them, in English and in everyday Hinglish (D-100): the same
 * meaning as the project head's list, in plain words. The choices are kept on the server in English; this file is
 * only how they read on the screen.
 */
import { isOwn } from "../detailed/api.ts";
import type { Hurt, Id12, Leg, Q12, Spread, State12 } from "./api.ts";

export type Lang = "en" | "hi";
type Words = { en: string; hi: string };

export const SPINE = ["Neck", "Upper back", "Lower back"];
export const LEVELS = ["Low: some discomfort", "Some things are hard to do", "I can't do my regular activities", "I am in bed and can't move"];

/** Each question on the screen. Question 3 reads differently when it is a plain yes or no (joints only). */
const PROMPT: Record<Id12, Words> = {
  s1: { en: "Where does it hurt, and how bad is it there?", hi: "दर्द कहाँ है, और वहाँ कितना है?" },
  s2: { en: "Have you felt any of these?", hi: "क्या आपको इनमें से कुछ महसूस हुआ है?" },
  s3: { en: "Do you have any of these?", hi: "क्या आपको इनमें से कुछ है?" },
  s4: { en: "How long have you had this pain?", hi: "यह दर्द कब से है?" },
  s5: { en: "What makes your pain worse?", hi: "दर्द किससे बढ़ता है?" },
  s6: { en: "What makes your pain better?", hi: "दर्द में आराम किससे मिलता है?" },
  s7: { en: "What brought on the pain the first time?", hi: "पहली बार दर्द किस वजह से हुआ?" },
  s8: { en: "Since it started, has your condition got better or worse?", hi: "शुरू होने के बाद से आपकी हालत बेहतर हुई है या बिगड़ी है?" },
  s9: { en: "Does your pain come and go, or is it always there?", hi: "दर्द आता-जाता रहता है, या हमेशा रहता है?" },
  s10: { en: "Are you taking any medicines at present?", hi: "क्या आप अभी कोई दवा ले रहे हैं?" },
  s11: { en: "Have you had any surgery in the last year?", hi: "क्या पिछले एक साल में आपकी कोई सर्जरी हुई है?" },
  s12: { en: "Has a doctor told you that you have any of these?", hi: "क्या डॉक्टर ने आपको इनमें से कुछ बताया है?" },
};
const S3_YES_NO: Words = {
  en: "Have you felt heaviness, pain, tingling, numbness or weakness in your arms or legs?",
  hi: "क्या आपको हाथों या पैरों में भारीपन, दर्द, झनझनाहट, सुन्नपन या कमज़ोरी महसूस हुई है?",
};
export const promptOf = (q: Q12, lang: Lang) => (q.id === "s3" && q.kind === "one" ? S3_YES_NO : PROMPT[q.id])[lang];

/** Where English itself reads a little differently on the screen than the stored choice. */
const EN: Record<string, string> = { "Severe osteoporosis": "Severe osteoporosis (weak bones)" };

/** Every choice in Hinglish, by its stored wording. approved by the words test: none may be missing. */
export const HI: Record<string, string> = {
  // Question 1: places, exact spots, levels
  Neck: "गर्दन",
  "Upper back": "ऊपरी पीठ",
  "Lower back": "कमर",
  Hip: "कूल्हा",
  Shoulder: "कंधा",
  Knee: "घुटना",
  Elbow: "कोहनी",
  Wrist: "कलाई",
  Ankle: "टखना",
  "Centre of the neck": "गर्दन के बीच में",
  "One side": "एक तरफ़",
  "Spreads to the arm, above the elbow": "बाँह तक जाता है, कोहनी के ऊपर",
  "Spreads to the hand, below the elbow": "हाथ तक जाता है, कोहनी के नीचे",
  "Head or face": "सिर या चेहरा",
  "Between the shoulder blades": "कंधों की हड्डियों के बीच",
  "One side of the spine": "रीढ़ की एक तरफ़",
  "Spreads to the chest": "छाती तक जाता है",
  "The whole upper back": "पूरी ऊपरी पीठ",
  "Centre, or the whole lower back": "बीच में, या पूरी कमर",
  "Spreads to the buttock": "कूल्हे तक जाता है",
  "Spreads below the knee": "घुटने के नीचे तक जाता है",
  "Low: some discomfort": "हल्का: थोड़ी तकलीफ़",
  "Some things are hard to do": "कुछ काम मुश्किल हैं",
  "I can't do my regular activities": "रोज़ के काम नहीं हो पाते",
  "I am in bed and can't move": "बिस्तर पर हूँ, हिला नहीं जाता",
  // Question 2 (safety)
  "Weight loss, or loss of appetite": "वज़न कम होना, या भूख कम लगना",
  "Fever, chills or night sweats": "बुखार, ठंड लगना या रात को पसीना",
  "Night pain that no position eases": "रात का दर्द जो किसी भी position में कम नहीं होता",
  "A recent bad fall, accident or injury": "हाल में ज़ोर से गिरना, accident या चोट",
  "A change in bladder or bowel control": "पेशाब या टॉयलेट के control में बदलाव",
  "Numbness around the private parts, buttocks or inner thighs": "गुप्तांग, कूल्हों या जाँघों के अंदर की तरफ़ सुन्नपन",
  "Weakness in arms or legs that is getting worse": "हाथों या पैरों में कमज़ोरी जो बढ़ रही है",
  "Loss of balance": "Balance बिगड़ना",
  "Feeling dizzy or unsteady": "चक्कर आना या लड़खड़ाना",
  // Question 3 (safety)
  "Arm pain, numbness or tingling": "बाँह में दर्द, सुन्नपन या झनझनाहट",
  Headaches: "सिरदर्द",
  "Clumsy or weak hands": "हाथों से चीज़ें छूटना, या हाथों में कमज़ोरी",
  "Both hands affected": "दोनों हाथों में तकलीफ़",
  "Pain with deep breathing": "गहरी साँस लेने पर दर्द",
  "A curve in the spine": "रीढ़ में टेढ़ापन",
  "Numbness around the ribs": "पसलियों के आसपास सुन्नपन",
  "Chest wall pain": "छाती की दीवार में दर्द",
  "Band-like tightness": "पट्टी जैसी जकड़न",
  "Leg pain": "पैर में दर्द",
  "Leg numbness or tingling": "पैर में सुन्नपन या झनझनाहट",
  "Leg weakness": "पैर में कमज़ोरी",
  "Difficulty walking distances": "दूर तक चलने में मुश्किल",
  Yes: "हाँ",
  No: "नहीं",
  // Question 4
  "Less than 2 weeks": "2 हफ़्ते से कम",
  "2 to 6 weeks": "2 से 6 हफ़्ते",
  "6 weeks to 3 months": "6 हफ़्ते से 3 महीने",
  "3 to 12 months": "3 से 12 महीने",
  "More than a year": "एक साल से ज़्यादा",
  // Questions 5 and 6
  Sitting: "बैठने से",
  Bending: "झुकने से",
  Standing: "खड़े रहने से",
  Walking: "चलने से",
  "Lying down": "लेटने से",
  "Carrying weight": "वज़न उठाने से",
  "Looking up": "ऊपर देखने से",
  "Looking down": "नीचे देखने से",
  "Turning my head": "गर्दन घुमाने से",
  "Staying in one position for long": "देर तक एक ही position में रहने से",
  "Lying down or sleeping": "लेटने या सोने से",
  "Sitting for long": "देर तक बैठने से",
  "Bending forward": "आगे झुकने से",
  Twisting: "मुड़ने से",
  "Deep breathing": "गहरी साँस लेने से",
  // Question 7
  Lifting: "सामान उठाने से",
  "A fall or an accident": "गिरने या accident से",
  // Questions 8 and 9
  "Got better": "बेहतर हुई है",
  "Stayed the same": "वैसी ही है",
  "Got worse": "और बिगड़ी है",
  "Comes and goes": "आता-जाता रहता है",
  "Always there": "हमेशा रहता है",
  // Question 10
  "Heart medicines": "दिल की दवा",
  Painkillers: "दर्द की दवा",
  Antidepressants: "Depression की दवा",
  "Other medicines": "दूसरी दवाएँ",
  "I am not on any medicine": "कोई दवा नहीं",
  // Question 11
  "Spine surgery": "Spine की सर्जरी",
  "Other surgery": "कोई और सर्जरी",
  "No surgery": "कोई सर्जरी नहीं",
  // Question 12
  "Severe osteoporosis": "गंभीर ऑस्टियोपोरोसिस (कमज़ोर हड्डियाँ)",
  Stroke: "स्ट्रोक",
  Diabetes: "डायबिटीज़",
  Cancer: "कैंसर",
  Thyroid: "थायरॉइड",
  "None of these": "इनमें से कोई नहीं",
};

/** A choice as it reads on the screen. */
export const opt = (o: string, lang: Lang) => (lang === "en" ? (EN[o] ?? o) : (HI[o] ?? o));
/** The choices of a question as the patient sees them, so a spoken reply in those words is understood. */
export const labelsOf = (options: string[], lang: Lang) => (lang === "en" ? undefined : Object.fromEntries(options.map((o) => [o, opt(o, lang)])));

/** The spots of each spine place (the server checks them; this is only what to show). */
export const SPOTS: Record<string, string[]> = {
  Neck: ["Centre of the neck", "One side", "Spreads to the arm, above the elbow", "Spreads to the hand, below the elbow", "Head or face"],
  "Upper back": ["Between the shoulder blades", "One side of the spine", "Spreads to the chest", "The whole upper back"],
  "Lower back": ["Centre, or the whole lower back", "One side", "Spreads to the buttock", "Spreads below the knee"],
};

export const hurtsOf = (v: unknown): Hurt[] => (Array.isArray(v) ? (v as Hurt[]).filter((h) => h && typeof h.place === "string") : []);
/** The part of question 1 still to answer for a place: its exact spot (the neck and the back), then how bad it is. */
export function pendingIn(hurts: Hurt[]): { place: string; part: "spot" | "level" } | null {
  for (const h of hurts) {
    if (SPINE.includes(h.place) && !h.spot) return { place: h.place, part: "spot" };
    if (!h.level) return { place: h.place, part: "level" };
  }
  return null;
}

/** Hindi changes the end of some places before "में": "घुटना", but "घुटने में". */
const IN_HI: Record<string, string> = { Hip: "कूल्हे", Shoulder: "कंधे", Knee: "घुटने", Ankle: "टखने" };
const inHi = (place: string) => `${IN_HI[place] ?? opt(place, "hi")} में`;

const list = (items: string[], lang: Lang) => items.join(lang === "en" ? "; " : "; ");

/**
 * What Kynex says aloud for a question. Most are asked as they are written. The exact spot and the level of question 1
 * are asked with their choices, because the answer has to be one of them.
 */
const PLACES_MORE: Words = { en: "Does it hurt anywhere else? If not, say no, or press Next.", hi: "क्या और कहीं भी दर्द है? अगर नहीं, तो नहीं बोलिए, या आगे दबाइए।" };
export function spokenFor(q: Q12, answers: State12["answers"], lang: Lang): string {
  const en = lang === "en";
  if (q.id === "s1") {
    const hurts = hurtsOf(answers.s1);
    const p = pendingIn(hurts);
    if (!hurts.length) return en ? "Where does it hurt?" : "दर्द कहाँ है?";
    if (p?.part === "spot") return en ? `Where exactly is it in your ${p.place.toLowerCase()}? You can say: ${list(SPOTS[p.place] ?? [], lang)}.` : `${inHi(p.place)} दर्द ठीक कहाँ है? आप कह सकते हैं: ${list((SPOTS[p.place] ?? []).map((o) => opt(o, lang)), lang)}।`;
    if (p?.part === "level") return en ? `How bad is it in your ${p.place.toLowerCase()}? You can say: some discomfort; some things are hard to do; I can't do my regular activities; or I am in bed and can't move.` : `${inHi(p.place)} दर्द कितना है? आप कह सकते हैं: ${list(LEVELS.map((o) => opt(o, lang)), lang)}।`;
    // Everything here is answered (they touched it on the body): never ask where it hurts a second time.
    return PLACES_MORE[lang];
  }
  return promptOf(q, lang);
}

/** The short line in the listening box. The answers themselves are on the screen (approved 28 Dec 2026), so it never lists them. */
export function sayHint(q: Q12, answers: State12["answers"], lang: Lang): string {
  const en = lang === "en";
  if (q.id === "s1" && !hurtsOf(answers.s1).length) return en ? "Take your time. I will wait until you have finished." : "आराम से बताइए। जब तक आप बोलेंगे, मैं सुनूँगा।";
  if (q.id === "s1" && !pendingIn(hurtsOf(answers.s1))) return PLACES_MORE[lang];
  return q.kind === "many" ? (en ? "Say all that apply, or tap them." : "जो भी सही हो, सब बोलिए, या टैप कीजिए।") : T.sayOne[lang];
}

/** Talking, once several answers are kept (approved 24 Dec 2026): asked one time, so nothing is left out. */
const MORE: Partial<Record<Id12, Words>> = {
  s5: { en: "Is there anything else that makes it worse?", hi: "क्या और किसी चीज़ से दर्द बढ़ता है?" },
  s6: { en: "Is there anything else that makes it better?", hi: "क्या और किसी चीज़ से आराम मिलता है?" },
  s7: { en: "Is there anything else that brought it on?", hi: "क्या पहली बार दर्द होने की कोई और वजह भी थी?" },
  s10: { en: "Are you taking any other medicines?", hi: "क्या आप कोई और दवा भी ले रहे हैं?" },
  s12: { en: "Has a doctor told you about any of the others?", hi: "क्या डॉक्टर ने इनमें से कुछ और भी बताया है?" },
};
export const moreAsk = (id: Id12, lang: Lang) => MORE[id]?.[lang] ?? null;

/** Talking, two answers where only one fits (approved 24 Dec 2026): Kynex does not guess, it asks. */
const CLOSER: Partial<Record<Id12, Words>> = {
  s4: { en: "For the pain you have now, which is closer?", hi: "जो दर्द अभी है, उसके लिए क्या ज़्यादा सही है?" },
  s8: { en: "Since it started, which is closer?", hi: "शुरू से अब तक, क्या ज़्यादा सही है?" },
};
export const closerAsk = (id: Id12, lang: Lang) => (CLOSER[id] ?? { en: "Which is closer?", hi: "क्या ज़्यादा सही है?" })[lang];
/** The same, with its two answers, as Kynex says it. */
export const closerAloud = (id: Id12, options: string[], lang: Lang) => `${closerAsk(id, lang)} ${options.map((o) => opt(o, lang)).join(lang === "en" ? ", or " : ", या ")}?`;

export const ownKept = (words: string, lang: Lang) => (lang === "en" ? `“${words}” is not on the list, so I kept your own words.` : `“${words}” लिस्ट में नहीं है, इसलिए आपके अपने शब्द रखे हैं।`);

/**
 * A long safety question in parts, so nothing has to be scrolled to be seen (approved 24 Dec 2026): question 2 as four
 * lines and then five; question 3, when more than one spine area hurts, one area at a time. Same words, same order,
 * every line asked, and it still counts as one question.
 */
export function safetyParts(q: Pick<Q12, "options" | "groups" | "none">): string[][] {
  const lines = q.options.filter((o) => o !== q.none);
  if (q.groups.length > 1) return q.groups.map((g) => g.options);
  return lines.length > 6 ? [lines.slice(0, 4), lines.slice(4)] : [lines];
}
export const partAsk = (q: Q12, part: number, lang: Lang) => (part === 0 ? promptOf(q, lang) : lang === "en" ? "And any of these?" : "और इनमें से कुछ?");

/**
 * A safety sign the patient mentioned earlier (server: questionnaire/told12.ts, SIGNS). Its line is asked as "You told
 * me you have leg numbness. Is that right?" and still needs their own clear yes or no.
 */
export const TOLD: Record<string, Words> = {
  "leg-pain": { en: "you have leg pain", hi: "पैर में दर्द" },
  "leg-numb": { en: "you have leg numbness", hi: "पैर में सुन्नपन" },
  "leg-tingling": { en: "you have tingling in your leg", hi: "पैर में झनझनाहट" },
  "leg-weak": { en: "you have weakness in your leg", hi: "पैर में कमज़ोरी" },
  walking: { en: "you have difficulty walking far", hi: "दूर तक चलने में मुश्किल" },
  "arm-pain": { en: "you have arm pain", hi: "बाँह में दर्द" },
  "arm-numb": { en: "you have arm numbness", hi: "बाँह में सुन्नपन" },
  "arm-tingling": { en: "you have tingling in your arm", hi: "बाँह में झनझनाहट" },
  headaches: { en: "you have headaches", hi: "सिरदर्द" },
  "weak-hands": { en: "you have clumsy or weak hands", hi: "हाथों की कमज़ोरी" },
  "weight-loss": { en: "you have lost weight", hi: "वज़न कम होने" },
  appetite: { en: "you have lost your appetite", hi: "भूख कम लगने" },
  fever: { en: "you have had fever", hi: "बुखार" },
  chills: { en: "you have had chills", hi: "ठंड लगने" },
  "night-sweats": { en: "you have had night sweats", hi: "रात को पसीना आने" },
  fall: { en: "you had a fall or an injury recently", hi: "हाल में गिरने या चोट लगने" },
  bladder: { en: "you have trouble with bladder or bowel control", hi: "पेशाब या टॉयलेट के control में बदलाव" },
  "private-numb": { en: "you have numbness around the private parts", hi: "गुप्तांग के आसपास सुन्नपन" },
  "weak-worse": { en: "you have weakness that is getting worse", hi: "बढ़ती हुई कमज़ोरी" },
  balance: { en: "you lose your balance", hi: "balance बिगड़ने" },
  dizzy: { en: "you feel dizzy or unsteady", hi: "चक्कर आने" },
};
export const toldLine = (sign: string, lang: Lang) => (TOLD[sign] ? (lang === "en" ? `You told me ${TOLD[sign].en}.` : `आपने ${TOLD[sign].hi} के बारे में बताया था।`) : null);
export const toldAsk = (sign: string, lang: Lang) => (TOLD[sign] ? `${toldLine(sign, lang)} ${lang === "en" ? "Is that right?" : "सही है?"}` : null);
/** The mentioned signs of one safety question, by line. The yes or no form of question 3 takes the arms and legs. */
export function toldFor(q: Pick<Q12, "id" | "kind" | "options">, told: State12["told"]): Record<string, string> {
  if (q.kind === "one") {
    const limb = told.find((t) => /^(leg|arm)-/.test(t.sign) && TOLD[t.sign]);
    return limb ? { [q.id]: limb.sign } : {};
  }
  return Object.fromEntries(told.filter((t) => q.options.includes(t.line) && TOLD[t.sign]).map((t) => [t.line, t.sign]));
}

/** "Numbness in my left leg, all the way to the foot": what the patient said of a leg or an arm, never more. */
const FEELS: Record<Spread["feels"][number], Words> = { numb: { en: "numbness", hi: "सुन्नपन" }, tingling: { en: "tingling", hi: "झनझनाहट" }, weak: { en: "weakness", hi: "कमज़ोरी" }, pain: { en: "pain", hi: "दर्द" } };
export function spreadText(s: Spread, lang: Lang, whose: "my" | "your" = "my"): string {
  const leg = s.limb === "leg";
  const both = s.side === "both";
  if (lang === "en") {
    const part = s.whole ? (leg ? (both ? "legs" : "leg") : both ? "arms" : "arm") : leg ? (both ? "feet" : "foot") : both ? "hands" : "hand";
    const where = both ? `both ${whose} ${part}` : `${whose} ${s.side ? `${s.side} ` : ""}${part}`;
    const end = s.whole && s.end ? `, all the way to the ${leg ? (both ? "feet" : "foot") : both ? "hands" : "hand"}` : "";
    const text = s.feels.length ? `${join(s.feels.map((f) => FEELS[f][lang]), lang)} in ${where}${end}` : `it goes into ${where}${end}`;
    return text.charAt(0).toUpperCase() + text.slice(1);
  }
  const palm = !s.whole && !leg;
  const side = both ? "दोनों " : s.side === "left" ? (palm ? "बाईं " : "बाएँ ") : s.side === "right" ? (palm ? "दाईं " : "दाएँ ") : "";
  const part = s.whole ? (leg ? (both ? "पैरों" : "पैर") : both ? "हाथों" : "हाथ") : leg ? (both ? "पंजों" : "पंजे") : both ? "हथेलियों" : "हथेली";
  const end = s.whole && s.end ? `, ${leg ? "पंजे" : "हथेली"} तक` : "";
  return s.feels.length ? `${side}${part} में ${join(s.feels.map((f) => FEELS[f][lang]), lang)}${end}` : `तकलीफ़ ${side}${part} तक जाती है${end}`;
}
/** The same in a word or two, for the round button under the body. */
export function spreadShort(s: Spread, lang: Lang): string {
  const leg = s.limb === "leg";
  if (lang === "en") {
    const part = s.side === "both" ? (leg ? "legs" : "arms") : leg ? "leg" : "arm";
    const t = s.side ? `${s.side} ${part}` : part;
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  return `${s.side === "both" ? "दोनों " : s.side === "left" ? "बायाँ " : s.side === "right" ? "दायाँ " : ""}${leg ? "पैर" : "हाथ"}`;
}

/**
 * "DOES IT GO DOWN YOUR LEG?" (drawings approved 28 Dec 2026), asked right after question 1 when the pain is in the back.
 * What the patient has already said is chosen for them and they confirm it. The wording and the four distances are
 * still to be checked by a physio. Every choice names a side or a place, never a condition.
 */
export const LEG = {
  ask: { en: "Does it go down your leg?", hi: "क्या दर्द पैर तक जाता है?" },
  which: { en: "Which leg?", hi: "किस पैर में?" },
  far: { en: "How far down?", hi: "कहाँ तक?" },
  hint: { en: "Say which leg, and how far down. Or tap.", hi: "बताइए किस पैर में, और कहाँ तक। या टैप कीजिए।" },
} satisfies Record<string, Words>;
export const LEG_WHICH: Record<NonNullable<Leg["which"]>, Words> = {
  left: { en: "Left leg", hi: "बायाँ पैर" },
  right: { en: "Right leg", hi: "दायाँ पैर" },
  both: { en: "Both legs", hi: "दोनों पैर" },
  none: { en: "It does not", hi: "पैर में नहीं जाता" },
};
export const LEG_FAR: Record<NonNullable<Leg["far"]>, Words> = {
  buttock: { en: "To the buttock", hi: "कूल्हे तक" },
  thigh: { en: "To the thigh", hi: "जाँघ तक" },
  knee: { en: "Below the knee", hi: "घुटने के नीचे तक" },
  foot: { en: "To the foot", hi: "पंजे तक" },
};
/** Both parts are answered; "It does not" needs no second part. */
export const legWhole = (l: Pick<Leg, "which" | "far"> | null) => !!l && (l.which === "none" || (!!l.which && !!l.far));
/** What Kynex asks aloud: only the part still missing; when both are already known, whether that is right. */
export function legAloud(l: Pick<Leg, "which" | "far"> | null, lang: Lang): string {
  const en = lang === "en";
  if (l?.which && l.which !== "none" && l.far) {
    if (!en) return `आपने बताया था: ${LEG_WHICH[l.which].hi}, ${LEG_FAR[l.far].hi}। सही है?`;
    return `You told me it goes down ${l.which === "both" ? "both your legs" : `your ${l.which} leg`}, ${LEG_FAR[l.far].en.toLowerCase()}. Is that right?`;
  }
  if (l?.which && l.which !== "none") return en ? "How far down does it go? To the buttock, to the thigh, below the knee, or to the foot?" : "कहाँ तक जाता है? कूल्हे तक, जाँघ तक, घुटने के नीचे तक, या पंजे तक?";
  if (l?.far) return en ? "Which leg is it: the left, the right, or both?" : "किस पैर में: बाएँ, दाएँ, या दोनों में?";
  return en ? "Does it go down your leg? If it does, tell me which leg, and how far down." : "क्या दर्द पैर तक जाता है? अगर हाँ, तो बताइए किस पैर में, और कहाँ तक।";
}
/** "Left leg, numbness, to the foot" */
export function legLine(l: Leg, spread: Spread | null, lang: Lang): string {
  if (!l.which || l.which === "none") return l.which ? LEG_WHICH.none[lang] : "";
  const feels = spread?.limb === "leg" ? join(spread.feels.map((f) => FEELS[f][lang]), lang) : "";
  return [LEG_WHICH[l.which][lang], feels, l.far ? (lang === "en" ? LEG_FAR[l.far].en.toLowerCase() : LEG_FAR[l.far].hi) : ""].filter(Boolean).join(", ");
}

/** The same thing marked as making the pain worse and better: Kynex does not guess, it asks once. */
export function clashAsk(c: { worse: string }, lang: Lang): string {
  return lang === "en" ? `You said ${opt(c.worse, lang).toLowerCase()} makes your pain both worse and better. Which is right?` : `आपने कहा कि ${opt(c.worse, lang)} दर्द बढ़ता भी है और आराम भी मिलता है। सही क्या है?`;
}
export const CLASH: Record<"worse" | "better" | "both", Words> = {
  worse: { en: "It makes it worse", hi: "दर्द बढ़ता है" },
  better: { en: "It makes it better", hi: "आराम मिलता है" },
  both: { en: "Both, at different times", hi: "दोनों, अलग-अलग समय पर" },
};

/** How long, as the patient said it where the words are in this language; otherwise the choice it was saved as. */
export function howLongOf(state: Pick<State12, "answers" | "howLong">, lang: Lang): string {
  if (state.answers.s4 === undefined) return "";
  const said = state.howLong?.trim();
  return said && /[\u0900-\u097F]/.test(said) === (lang === "hi") ? said : opt(String(state.answers.s4), lang);
}

/** UI words used on more than one screen. */
export const T = {
  safety: { en: "Safety check", hi: "सुरक्षा जाँच" },
  notAsked: { en: "Not asked", hi: "नहीं पूछा गया" },
  talkInstead: { en: "Talk to Kynex instead", hi: "इसके बजाय Kynex से बात कीजिए" },
  screenInstead: { en: "Answer on the screen instead", hi: "इसके बजाय स्क्रीन पर जवाब दीजिए" },
  later: { en: "Save and finish later", hi: "सेव करें, बाद में पूरा करें" },
  next: { en: "Next", hi: "आगे" },
  sayOne: { en: "Say one, or tap it.", hi: "एक बोलिए, या टैप कीजिए।" },
  one: { en: "Choose one", hi: "एक चुनिए" },
  all: { en: "Choose all that apply", hi: "जो भी सही हो, सब चुनिए" },
  else: { en: "Something else", hi: "कुछ और" },
  yourWords: { en: "In your own words", hi: "अपने शब्दों में लिखिए" },
  none: { en: "None of these", hi: "इनमें से कोई नहीं" },
  cantReach: { en: "Can't reach Kynex right now. Your answer wasn't saved.", hi: "Kynex से अभी कनेक्ट नहीं हो पा रहा। आपका जवाब सेव नहीं हुआ।" },
} satisfies Record<string, Words>;

const join = (items: string[], lang: Lang, last = lang === "en" ? "and" : "और") => (items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} ${last} ${items[items.length - 1]}`);

/** One line of the summary. A tap on it opens only that question, then comes back. */
export interface Line {
  label: string;
  /** What the patient answered. A safety line has `yes` instead. */
  answer?: string;
  yes?: boolean;
  /** Null: nothing to open (a question that is not asked at the moment). */
  open: Id12 | "leg" | "about" | null;
  /** The safety line to open the question at, when it comes in parts. */
  line?: string;
}
export interface Group {
  title: string;
  lines: Line[];
}

/** The exact spot after its place: "Lower back, on one side". */
const SPOT_AFTER: Record<string, string> = {
  "Centre of the neck": "in the centre",
  "One side": "on one side",
  "One side of the spine": "on one side of the spine",
  "The whole upper back": "all of it",
  "Centre, or the whole lower back": "in the centre, or all of it",
};
const placeLine = (h: Hurt, lang: Lang) => [opt(h.place, lang), h.spot && (lang === "en" ? (SPOT_AFTER[h.spot] ?? firstLow(h.spot)) : opt(h.spot, lang))].filter(Boolean).join(", ");

/**
 * "Here's what I understood" (approved 28 Dec 2026): one line for each answer, and every safety line with its own Yes or
 * No. It only repeats what the patient said. Nothing here
 * names a condition or says how serious anything is.
 */
export function summaryOf(state: State12, lang: Lang): Group[] {
  const en = lang === "en";
  const a = state.answers;
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  const o = (v: unknown) => (isOwn(v) ? v.other : opt(String(v), lang));
  const listOf = (vs: unknown[], last?: string) => (en ? join(vs.map((v) => (isOwn(v) ? firstLow(v.other) : firstLow(o(v)))), lang, last) : join(vs.map(o), lang, last));
  const groups: Group[] = [];
  const add = (title: string, lines: (Line | null | false | undefined | "")[]) => {
    const mine = lines.filter((l): l is Line => !!l);
    if (mine.length) groups.push({ title, lines: mine });
  };
  /** The answer to a question with several. "None" says nothing by itself, so it names what it was asked about. */
  const many = (id: Id12, label: string, none?: string): Line | null => {
    const v = a[id];
    if (!Array.isArray(v)) return null;
    const q = state.questions.find((x) => x.id === id);
    const isNone = v.length === 1 && v[0] === q?.none;
    const all = (q?.options ?? []).filter((c) => c !== q?.none);
    return { label, open: id, answer: !isNone ? cap(en ? v.map((x) => (isOwn(x) ? firstLow(x.other) : firstLow(o(x)))).join(", ") : v.map(o).join(", ")) : (none ?? (en ? `No to ${listOf(all)}` : `${listOf(all, "या")}: नहीं`)) };
  };
  const one = (id: Id12, label: string, answer = a[id] === undefined ? "" : o(a[id])): Line | null => (a[id] === undefined ? null : { label, open: id, answer: cap(answer) });

  const hurts = hurtsOf(a.s1);
  const { spread, leg } = state;
  add(en ? "Where it hurts" : "दर्द कहाँ है", [
    ...hurts.flatMap((h) => [{ label: en ? "Place" : "जगह", answer: placeLine(h, lang), open: "s1" as const }, !!h.level && { label: en ? "How bad" : "कितना", answer: opt(h.level, lang), open: "s1" as const }]),
    leg?.done ? { label: en ? "Down the leg" : "पैर तक", answer: legLine(leg, spread, lang), open: "leg" } : spread?.limb === "leg" && { label: en ? "Down the leg" : "पैर तक", answer: spreadText(spread, lang), open: leg ? "leg" : "s1" },
    spread?.limb === "arm" && { label: en ? "Down the arm" : "बाँह तक", answer: spreadText(spread, lang), open: "s1" },
  ]);

  add(en ? "The pain" : "दर्द के बारे में", [
    one("s4", en ? "How long" : "कब से", howLongOf(state, lang)),
    many("s7", en ? "How it began" : "शुरुआत कैसे हुई"),
    one("s8", en ? "Since then" : "तब से अब तक"),
    one("s9", en ? "Through the day" : "दिन भर में"),
    many("s5", en ? "Makes it worse" : "किससे बढ़ता है"),
    many("s6", en ? "Makes it better" : "किससे आराम मिलता है"),
  ]);

  // Every safety line under its own Yes or No, so nothing is hidden behind "none of the nine". While the safety check is
  // switched off it says "Not asked", never "none"; what was answered before that is still shown, and cannot be opened.
  const off = state.notAsked;
  add(
    T.safety[lang],
    [
      ...(["s2", "s3"] as const).flatMap((id): Line[] => {
        const v = a[id];
        const asked = state.questions.find((x) => x.id === id);
        const q = asked ?? off.find((x) => x.id === id && x.answered);
        if (v === undefined || !q) return [];
        const open = asked ? id : null;
        if (!Array.isArray(v)) return [{ label: S3_SHORT[lang], yes: v === "Yes", open }];
        return q.options.filter((c) => c !== q.none).map((c) => ({ label: opt(c, lang), yes: v.includes(c), open, line: c }));
      }),
      off.some((q) => !q.answered) && { label: off.every((q) => !q.answered) ? (en ? "Warning signs" : "ख़तरे के लक्षण") : en ? "Other warning signs" : "बाक़ी ख़तरे के लक्षण", answer: T.notAsked[lang], open: null },
    ],
  );

  add(en ? "Your health" : "आपकी सेहत", [
    many("s10", en ? "Medicines" : "दवाएँ", en ? "None" : "कोई नहीं"),
    one("s11", en ? "Surgery in the last year" : "पिछले एक साल में सर्जरी", a.s11 === "No surgery" ? (en ? "None" : "कोई नहीं") : undefined),
    many("s12", en ? "Told by a doctor" : "डॉक्टर ने बताया है"),
  ]);

  const ab = state.about;
  const mine = [ab.gender && GENDER[ab.gender][lang], ab.age !== null && String(ab.age), ab.heightCm !== null && `${ab.heightCm} cm`, ab.weightKg !== null && `${ab.weightKg} kg`].filter(Boolean);
  add(en ? "About you" : "आपके बारे में", [mine.length > 0 && { label: en ? "Gender, age, height, weight" : "महिला या पुरुष, उम्र, कद, वज़न", answer: mine.join(", "), open: "about" }]);
  return groups;
}
/** Question 3 as one line, when it is a plain yes or no. */
const S3_SHORT: Words = { en: "Heaviness, pain, tingling, numbness or weakness in the arms or legs", hi: "हाथों या पैरों में भारीपन, दर्द, झनझनाहट, सुन्नपन या कमज़ोरी" };

/** "Can you hear me?" (approved 28 Dec 2026): only the first time on each phone, said aloud by Kynex's live voice. */
export const VOLUME = {
  ask: { en: "Can you hear me?", hi: "क्या आपको मेरी आवाज़ आ रही है?" },
  phone: { en: "If my voice is too soft, please turn up the volume with the buttons on the side of your phone.", hi: "अगर आवाज़ धीमी लगे, तो अपने फ़ोन के side वाले button से volume बढ़ा लीजिए।" },
  tablet: { en: "If my voice is too soft, please turn up the volume on your tablet.", hi: "अगर आवाज़ धीमी लगे, तो अपने tablet की volume बढ़ा लीजिए।" },
  computer: { en: "If my voice is too soft, please turn up the volume on your computer.", hi: "अगर आवाज़ धीमी लगे, तो अपने computer की volume बढ़ा लीजिए।" },
  yes: { en: "Yes, I can hear you", hi: "हाँ, आवाज़ आ रही है" },
  again: { en: "Say it again", hi: "फिर से बोलिए" },
} satisfies Record<string, Words>;

/**
 * Coming back to a sign-up that was left. The spoken line has no name in it, because it is one recording for everyone;
 * until Fola has recorded it, it is only on the screen (lib/voice.ts).
 */
export const WELCOME_BACK = {
  title: (name: string, lang: Lang) => (lang === "en" ? `Welcome back, ${name}. How would you like to carry on?` : `फिर से स्वागत है, ${name}। आगे कैसे करना चाहेंगे?`),
  sub: (n: number, of: number, lang: Lang) => (lang === "en" ? `You have answered ${n} of ${of}. Talk to me, or tap your answers.` : `आपने ${of} में से ${n} जवाब दे दिए हैं। मुझसे बात कीजिए, या जवाब टैप कीजिए।`),
  aloud: { en: "Welcome back. How would you like to carry on? You can talk to me, or tap your answers on the screen.", hi: "फिर से स्वागत है। आगे कैसे करना चाहेंगे? आप मुझसे बात कर सकते हैं, या स्क्रीन पर जवाब चुन सकते हैं।" } satisfies Words,
};

export const GENDER: Record<"female" | "male" | "other" | "prefer_not_to_say", Words> = {
  female: { en: "Female", hi: "महिला" },
  male: { en: "Male", hi: "पुरुष" },
  other: { en: "Other", hi: "अन्य" },
  prefer_not_to_say: { en: "Prefer not to say", hi: "बताना नहीं चाहते" },
};

const firstLow = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** The first picture: it only repeats what the patient said, in three short rows. */
export function pictureOf(state: State12, lang: Lang): { where: string; howLong: string; worse: string } {
  const en = lang === "en";
  const a = state.answers;
  const places = hurtsOf(a.s1).map((h) => (en ? h.place.toLowerCase() : opt(h.place, lang)));
  const worse = Array.isArray(a.s5) ? (a.s5 as unknown[]).filter((v) => v !== "None of these").map((v) => (isOwn(v) ? (en ? firstLow(v.other) : v.other) : en ? opt(String(v), lang).toLowerCase() : opt(String(v), lang))) : [];
  const where = places.length ? (en ? `Your ${join(places, lang)}` : join(places, lang)) : "";
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  const howLong = cap(howLongOf(state, lang));
  return { where, howLong, worse: cap(join(worse, lang)) };
}
