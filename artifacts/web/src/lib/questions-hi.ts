/**
 * Hindi for the sign-up questions (D-100: everyday Hinglish). The answers are always saved in English, so the
 * server and the physio never see Hindi; this file only changes what the patient reads.
 *
 * Each entry says which English question it was written for. If the sheet is edited later (Admin > Questions) so the
 * English no longer matches, the question shows in English instead of showing an out-of-date Hindi line.
 * questions-hi.test.ts checks that every question on the bundled sheet has a line here.
 */
export interface HiQuestion {
  /** The English question this Hindi was written for (with {first_name} left in). */
  en: string;
  hi: string;
  /** English answer -> Hindi answer. An answer that is missing here is shown as it is. */
  options?: Record<string, string>;
  /** The two ends of a slider, in place of the English ones on the sheet. */
  ends?: [string, string];
}

const YES_NO = { Yes: "हाँ", No: "नहीं" };
const FREQ = { Never: "कभी नहीं", Sometimes: "कभी-कभी", Often: "अक्सर" };

export const QUESTIONS_HI: Record<string, HiQuestion> = {
  "1.2": { en: "To begin, are you…", hi: "शुरू करने के लिए, आप…", options: { Male: "पुरुष", Female: "महिला", "Prefer not to say": "बताना नहीं चाहते" } },
  "1.3": { en: "How old are you?", hi: "आपकी उम्र कितनी है?" },
  "5.1": { en: "How tall are you?", hi: "आपका कद कितना है?" },
  "5.2": { en: "How much do you weigh?", hi: "आपका वज़न कितना है?" },
  "2.1": {
    en: "Show me where it hurts. You can tell me, or tap every spot.",
    hi: "बताइए कहाँ दर्द है। आप बोलकर बता सकते हैं, या हर जगह टैप करें।",
  },
  "2.3": {
    en: "How long has it been troubling you?",
    hi: "यह तकलीफ़ कब से है?",
    options: {
      "Less than 2 weeks": "2 हफ़्ते से कम",
      "2 to 6 weeks": "2 से 6 हफ़्ते",
      "6 weeks to 3 months": "6 हफ़्ते से 3 महीने",
      "3 to 12 months": "3 से 12 महीने",
      "More than a year": "1 साल से ज़्यादा",
    },
  },
  "2.4": {
    en: "How did it start?",
    hi: "यह कैसे शुरू हुआ?",
    options: {
      "Suddenly, after lifting or bending": "अचानक, कुछ उठाने या झुकने के बाद",
      "After a fall or accident": "गिरने या accident के बाद",
      "Slowly, by itself": "धीरे-धीरे, अपने आप",
      "After surgery": "Surgery के बाद",
      "During or after pregnancy": "Pregnancy में या उसके बाद",
      "I'm not sure": "पता नहीं",
    },
  },
  "2.7": {
    en: "Does the pain travel anywhere?",
    hi: "क्या दर्द कहीं और जाता है?",
    options: {
      "Stays in one place": "एक ही जगह रहता है",
      "Goes down my leg": "पैर में जाता है",
      "Goes down my arm": "हाथ में जाता है",
      "Spreads across my back": "पूरी पीठ में फैलता है",
    },
  },
  "2.5": { en: "How much does it hurt right now?", hi: "अभी दर्द कितना है?", ends: ["दर्द नहीं", "सबसे ज़्यादा दर्द"] },
  "2.6": { en: "At its worst, how much does it hurt?", hi: "सबसे ज़्यादा दर्द कितना होता है?", ends: ["दर्द नहीं", "सबसे ज़्यादा दर्द"] },
  "2.8": {
    en: "Do you feel any tingling, numbness or pins and needles?",
    hi: "क्या आपको झुनझुनी, सुन्नपन या चुभन जैसा लगता है?",
    options: {
      No: "नहीं",
      "In my leg or foot": "पैर या तलवे में",
      "In my arm or hand": "हाथ में",
      "In both legs": "दोनों पैरों में",
      "Around my private parts or inner thighs": "गुप्तांग के आसपास या जाँघ के अंदर की तरफ़",
    },
  },
  "2.9": {
    en: "What makes it worse?",
    hi: "किस चीज़ से दर्द बढ़ता है?",
    options: {
      "Sitting long": "ज़्यादा देर बैठने से",
      "Standing long": "ज़्यादा देर खड़े रहने से",
      "Bending forward": "आगे झुकने से",
      "Bending backward": "पीछे झुकने से",
      Walking: "चलने से",
      Lifting: "सामान उठाने से",
      "Getting out of bed": "बिस्तर से उठने से",
      "Coughing or sneezing": "खाँसने या छींकने से",
      Stairs: "सीढ़ियों से",
    },
  },
  "2.11": {
    en: "When is the pain worst?",
    hi: "दर्द सबसे ज़्यादा कब होता है?",
    options: { Morning: "सुबह", Afternoon: "दोपहर", Evening: "शाम", Night: "रात", "No pattern": "कोई तय समय नहीं" },
  },
  "5.15": {
    en: "Have you gone through menopause?",
    hi: "क्या आपका मेनोपॉज़ हो चुका है?",
    options: { No: "नहीं", Yes: "हाँ", "Not sure": "पक्का नहीं पता" },
  },
  "5.21": {
    en: "Do you have any children? If yes, how many?",
    hi: "क्या आपके बच्चे हैं? अगर हाँ, तो कितने?",
    options: { "No children": "कोई बच्चा नहीं", "1 child": "1 बच्चा", "2 children": "2 बच्चे", "3 children": "3 बच्चे", "4 or more": "4 या ज़्यादा" },
  },
  "5.20": {
    en: "Have you had a caesarean (C-section), or an injection in your back during childbirth?",
    hi: "क्या बच्चे के जन्म के समय आपका सीज़ेरियन हुआ था, या पीठ में इंजेक्शन लगा था?",
    options: {
      No: "नहीं",
      Caesarean: "सीज़ेरियन",
      "Back injection during childbirth": "बच्चे के जन्म के समय पीठ में इंजेक्शन",
      Both: "दोनों",
      "Prefer not to say": "बताना नहीं चाहतीं",
    },
  },
  "4.12": {
    en: "Does the pain make sitting for 30 minutes, or getting out of bed, hard?",
    hi: "क्या दर्द की वजह से 30 मिनट बैठना या बिस्तर से उठना मुश्किल है?",
    options: {
      "Sitting for 30 minutes": "30 मिनट बैठना",
      "Getting out of bed": "बिस्तर से उठना",
      "Both are hard": "दोनों मुश्किल हैं",
      "Neither is hard": "दोनों मुश्किल नहीं हैं",
    },
  },
  "4.7": {
    en: "Does the pain affect your sleep?",
    hi: "क्या दर्द आपकी नींद पर असर डालता है?",
    options: {
      "No, I sleep well": "नहीं, नींद ठीक आती है",
      "Pain wakes me sometimes": "दर्द से कभी-कभी नींद खुल जाती है",
      "Pain wakes me most nights": "दर्द से ज़्यादातर रातों में नींद खुल जाती है",
    },
  },
  "5.10": {
    en: "How many hours do you sleep at night?",
    hi: "आप रात में कितने घंटे सोते हैं?",
    options: { "Under 5": "5 घंटे से कम", "5 to 7": "5 से 7 घंटे", "Over 7": "7 घंटे से ज़्यादा" },
  },
  "5.3": {
    en: "What does a normal day look like for you?",
    hi: "आपका आम दिन कैसा रहता है?",
    options: {
      "Mostly sitting, over 8 hours": "ज़्यादातर बैठे रहना, 8 घंटे से ज़्यादा",
      "Sitting 4 to 8 hours, some walking": "4 से 8 घंटे बैठना, थोड़ा चलना-फिरना",
      "On my feet a lot": "ज़्यादातर खड़े रहना या चलना",
      "Heavy physical work": "भारी शारीरिक काम",
    },
  },
  "5.22": { en: "Do you often lift heavy things, at work or at home?", hi: "क्या आप काम पर या घर पर अक्सर भारी सामान उठाते हैं?", options: FREQ },
  "5.11": {
    en: "Do you smoke, use tobacco, or vape?",
    hi: "क्या आप सिगरेट, तंबाकू या वेप का इस्तेमाल करते हैं?",
    options: { No: "नहीं", Yes: "हाँ", "I quit": "पहले करते थे, अब छोड़ दिया" },
  },
  "5.12": { en: "Do you drink alcohol?", hi: "क्या आप शराब पीते हैं?", options: FREQ },
  "5.17": {
    en: "Do you use a walking aid?",
    hi: "क्या आप चलने के लिए सहारा लेते हैं?",
    options: { No: "नहीं", "A stick": "छड़ी", "A walker": "वॉकर" },
  },
  "6.1": {
    en: "Have you had any scans or tests for this?",
    hi: "क्या इसके लिए कोई स्कैन या टेस्ट हुआ है?",
    options: { "Blood tests": "ब्लड टेस्ट", "Other test": "कोई और टेस्ट", None: "कोई नहीं" },
  },
  "6.7": {
    en: "Have you had surgery, or has a doctor suggested surgery, injections or another treatment plan?",
    hi: "क्या आपकी सर्जरी हुई है, या डॉक्टर ने सर्जरी, इंजेक्शन या कोई और इलाज सुझाया है?",
    options: {
      "I have had surgery": "मेरी सर्जरी हो चुकी है",
      "A doctor suggested surgery": "डॉक्टर ने सर्जरी सुझाई है",
      "A doctor suggested injections": "डॉक्टर ने इंजेक्शन सुझाए हैं",
      "A doctor suggested another treatment plan": "डॉक्टर ने कोई और इलाज सुझाया है",
      "None of these": "इनमें से कोई नहीं",
    },
  },
  "6.4": {
    en: "Do you have any of these health conditions? Tap all that apply.",
    hi: "क्या आपको इनमें से कोई बीमारी है? जो लागू हो, सब चुनें।",
    options: { Diabetes: "डायबिटीज़", "High BP": "हाई BP", "Heart condition": "दिल की बीमारी", Osteoporosis: "ऑस्टियोपोरोसिस", Arthritis: "आर्थराइटिस", Thyroid: "थायरॉइड", "None of these": "इनमें से कोई नहीं" },
  },
  "6.5": {
    en: "What have you already tried for this? Tap all that apply.",
    hi: "इसके लिए आप पहले क्या-क्या कर चुके हैं? जो लागू हो, सब चुनें।",
    options: { Painkillers: "दर्द की दवा", Physiotherapy: "फ़िज़ियोथेरेपी", Yoga: "योग", Massage: "मसाज", Injections: "इंजेक्शन", Ayurveda: "आयुर्वेद", Rest: "आराम", "Other treatments": "दूसरे इलाज", "Nothing yet": "अभी तक कुछ नहीं" },
  },
  "7.1": {
    en: "Now the best part. What is your ultimate goal: one thing you want to do again without pain?",
    hi: "अब सबसे अच्छा सवाल। आपका सबसे बड़ा लक्ष्य क्या है: ऐसा एक काम जो आप फिर से बिना दर्द के करना चाहते हैं?",
  },
  "7.3": {
    en: "How many days a week can you exercise?",
    hi: "आप हफ़्ते में कितने दिन exercise कर सकते हैं?",
    options: { "2 days": "2 दिन", "3 days (recommended)": "3 दिन (सुझाया गया)", "4 days": "4 दिन", "5 days": "5 दिन", "Every day": "रोज़" },
  },
  "7.4": {
    en: "What time of day can you exercise?",
    hi: "आप दिन में किस समय exercise कर सकते हैं?",
    options: { Morning: "सुबह", Afternoon: "दोपहर", Evening: "शाम" },
  },
};

/** The chapter names above the questions and on the summary page. */
export const CHAPTERS_HI: Record<string, string> = {
  "About you": "आपके बारे में",
  "Where it hurts": "कहाँ दर्द है",
  "Women's health": "महिलाओं की सेहत",
  "Daily life": "रोज़ की ज़िंदगी",
  "Your body": "आपका शरीर",
  "Health story": "सेहत की कहानी",
  "Your goal": "आपका लक्ष्य",
  "Safety check": "सुरक्षा जाँच",
};

/** The body areas on the body map (saved in English). */
export const AREAS_HI: Record<string, string> = {
  Head: "सिर",
  Neck: "गर्दन",
  Shoulder: "कंधा",
  "Upper back": "ऊपरी पीठ",
  Chest: "छाती",
  Elbow: "कोहनी",
  "Wrist or hand": "कलाई या हाथ",
  "Lower back": "निचली पीठ",
  Hip: "कूल्हा",
  Buttock: "नितंब",
  Thigh: "जाँघ",
  Knee: "घुटने",
  Calf: "पिंडली",
  "Ankle or foot": "टखना या पैर",
};

type Q = { questionId: string; prompt: string };

const entry = (q: Q): HiQuestion | undefined => {
  const e = QUESTIONS_HI[q.questionId];
  return e && e.en === q.prompt ? e : undefined;
};

/** The question as the patient reads it, in the language they chose. */
export function questionText(q: Q, lang: "en" | "hi"): string {
  return lang === "hi" ? (entry(q)?.hi ?? q.prompt) : q.prompt;
}

/** One answer's words (the saved answer stays the English one). */
export function optionText(q: Q, option: string, lang: "en" | "hi"): string {
  if (lang === "en") return option;
  const e = QUESTIONS_HI[q.questionId];
  return e?.options?.[option] ?? YES_NO[option as keyof typeof YES_NO] ?? AREAS_HI[option] ?? option;
}

export const chapterText = (chapter: string, lang: "en" | "hi") => (lang === "hi" ? (CHAPTERS_HI[chapter] ?? chapter) : chapter);

/** The slider's two end labels: Hindi when there is one, else from the sheet's "Unit" column. */
export function sliderEnds(q: Q, unit: string, lang: "en" | "hi"): [string, string] {
  const hi = lang === "hi" ? entry(q)?.ends : undefined;
  if (hi) return hi;
  return unit.includes(" to ") ? (unit.split(" to ") as [string, string]) : ["", ""];
}
