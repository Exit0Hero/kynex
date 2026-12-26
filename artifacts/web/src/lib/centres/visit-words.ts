/** The booking calendar as the patient reads and hears it (drawings approved 26 Dec 2026). Every spoken line is Fola's. */
import type { Centre } from "./api.ts";
import { nameOf, type Lang } from "./words.ts";

const DAY = { en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], hi: ["रविवार", "सोमवार", "मंगलवार", "बुधवार", "गुरुवार", "शुक्रवार", "शनिवार"] };
const MONTH = {
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  hi: ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"],
};
const wd = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();

export const V = {
  title: { en: "When would you like to visit?", hi: "आप कब आना चाहेंगे?" },
  yours: { en: "Your visit", hi: "आपकी visit" },
  free: { en: "Free", hi: "ख़ाली है" },
  taken: { en: "Not free", hi: "ख़ाली नहीं" },
  pick: { en: "Choose a time", hi: "Time चुनिए" },
  booked: { en: "Your visit is booked.", hi: "आपकी visit book हो गई है।" },
  test: { en: "Test booking. The centre has not been told yet.", hi: "Test booking. Centre को अभी ख़बर नहीं गई है।" },
  change: { en: "Change the time", hi: "Time बदलें" },
  cancel: { en: "Cancel the visit", hi: "Visit cancel करें" },
  next12: { en: "Next: 12 short questions", hi: "अब 12 छोटे सवाल" },
  carryOn: { en: "Continue", hi: "आगे बढ़ें" },
  home: { en: "Go to my home", hi: "मेरे होम पर जाएँ" },
  cancelAsk: { en: "Cancel this visit?", hi: "यह visit cancel करनी है?" },
  keep: { en: "Keep my visit", hi: "Visit रहने दें" },
  yesCancel: { en: "Yes, cancel it", hi: "हाँ, cancel करें" },
  changeInstead: { en: "Change the time instead", hi: "Cancel नहीं, time बदलें" },
  cancelled: { en: "Your visit is cancelled.", hi: "आपकी visit cancel हो गई है।" },
  before: { en: "Earlier days", hi: "पहले के दिन" },
  after: { en: "Later days", hi: "बाद के दिन" },
  back: { en: "Back", hi: "पीछे" },
  offline: { en: "Can't reach Kynex. Check your connection and try again.", hi: "Kynex से अभी connect नहीं हो पा रहा। Internet देखकर फिर कोशिश कीजिए।" },
} satisfies Record<string, { en: string; hi: string }>;
/** Morning 9:00 to 11:30, afternoon 12:00 to 3:30, evening 4:00 to 7:30. */
export const PARTS = { en: ["Morning", "Afternoon", "Evening"], hi: ["सुबह", "दोपहर", "शाम"] };
export const partOf = (minute: number): 0 | 1 | 2 => (minute < 720 ? 0 : minute < 960 ? 1 : 2);
/** Monday first. */
export const WEEK = { en: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], hi: ["सोम", "मंगल", "बुध", "गुरु", "शुक्र", "शनि", "रवि"] };

export const centreTitle = (c: Centre, lang: Lang) => (lang === "en" ? `${c.name} centre` : `${c.nameHi} centre`);
export const monthName = (day: string, lang: Lang) => `${MONTH[lang][Number(day.slice(5, 7)) - 1]} ${day.slice(0, 4)}`;
/** "Monday 28 December", "सोमवार, 28 दिसंबर" */
export const longDay = (day: string, lang: Lang) => `${DAY[lang][wd(day)]}${lang === "hi" ? "," : ""} ${Number(day.slice(8))} ${MONTH[lang][Number(day.slice(5, 7)) - 1]}`;
/** "10:30 am"; in Hindi "10:30 बजे", and just "10:30" on a time pill. */
export const clock = (minute: number) => `${(Math.floor(minute / 60) + 11) % 12 + 1}:${String(minute % 60).padStart(2, "0")}`;
export const timeOn = (minute: number, lang: Lang) => (lang === "en" ? `${clock(minute)} ${minute < 720 ? "am" : "pm"}` : `${clock(minute)} बजे`);
export const pill = (minute: number, lang: Lang) => (lang === "en" ? timeOn(minute, "en") : clock(minute));
export const partTime = (minute: number, lang: Lang) => (lang === "en" ? timeOn(minute, "en") : `${PARTS.hi[partOf(minute)]} ${clock(minute)} बजे`);

export const bookButton = (day: string, minute: number, lang: Lang) => (lang === "en" ? `Book ${DAY.en[wd(day)]}, ${timeOn(minute, "en")}` : `${DAY.hi[wd(day)]} ${timeOn(minute, "hi")} book करें`);
export const moveButton = (day: string, minute: number, lang: Lang) => (lang === "en" ? `Move to ${DAY.en[wd(day)]!.slice(0, 3)}, ${timeOn(minute, "en")}` : `${DAY.hi[wd(day)]} ${timeOn(minute, "hi")} कर दें`);
export const nowLine = (day: string, minute: number, lang: Lang) =>
  lang === "en" ? `Your visit now: ${DAY.en[wd(day)]!.slice(0, 3)} ${Number(day.slice(8))} ${MONTH.en[Number(day.slice(5, 7)) - 1]!.slice(0, 3)}, ${timeOn(minute, "en")}` : `अभी की visit: ${longDay(day, "hi")}, ${timeOn(minute, "hi")}`;

export type Why = "taken" | "past" | "closed" | "clash";
/** Shown when a time could not be booked. */
export function whyNot(why: Why, minute: number, lang: Lang): string {
  const t = timeOn(minute, lang);
  if (lang === "en") return { taken: `${t} has just been taken. Please choose another time.`, past: `${t} has passed. Please choose another time.`, closed: "The centre is not open then. Please choose another time.", clash: `You already have a call or a visit at ${t}. Please choose another time.` }[why];
  return { taken: `${t} वाला time अभी-अभी किसी ने ले लिया। कोई और time चुनिए।`, past: `${t} वाला time निकल गया है। कोई और time चुनिए।`, closed: "उस time centre बंद रहता है। कोई और time चुनिए।", clash: `${t} पर आपकी पहले से एक call या visit है। कोई और time चुनिए।` }[why];
}

/* ---- What Kynex says ---- */
const spokenClock = (m: number) => (m % 60 ? clock(m) : String((Math.floor(m / 60) + 11) % 12 + 1));
/** "10:30 in the morning", "2 o'clock in the afternoon"; "सुबह 10:30 बजे" */
export const spokenTime = (m: number, lang: Lang) => (lang === "en" ? `${spokenClock(m)}${m % 60 ? "" : " o'clock"} in the ${PARTS.en[partOf(m)]!.toLowerCase()}` : `${PARTS.hi[partOf(m)]} ${spokenClock(m)} बजे`);
const shortTime = (m: number, lang: Lang) => (lang === "en" ? `${spokenClock(m)}${m % 60 ? "" : " o'clock"}` : `${spokenClock(m)} बजे`);

export const say = {
  when: (c: Centre, lang: Lang) =>
    lang === "en"
      ? `When would you like to come to ${c.name}? Tell me a day and a time, or tap one. The grey ones are not free.`
      : `आप ${c.nameHi} centre कब आना चाहेंगे? दिन और time बता दीजिए, या tap कीजिए। जो grey हैं, वो ख़ाली नहीं हैं।`,
  again: (day: string, minute: number, lang: Lang) =>
    lang === "en" ? `Your visit is on ${DAY.en[wd(day)]} at ${shortTime(minute, "en")}. When would you like to come instead?` : `आपकी visit ${DAY.hi[wd(day)]} ${shortTime(minute, "hi")} है। अब कब आना चाहेंगे?`,
  time: (day: string, lang: Lang) => (lang === "en" ? `${longDay(day, "en")}. What time would you like to come?` : `${longDay(day, "hi")}। कितने बजे आना चाहेंगे?`),
  confirm: (c: Centre, day: string, minute: number, lang: Lang) =>
    lang === "en" ? `${DAY.en[wd(day)]}, ${spokenTime(minute, "en")}, at ${c.name}. Shall I book it?` : `${DAY.hi[wd(day)]} ${spokenTime(minute, "hi")}, ${c.nameHi} में। Book कर दूँ?`,
  booked: (c: Centre, day: string, minute: number, lang: Lang, signup: boolean) =>
    lang === "en"
      ? `Your visit is booked. ${longDay(day, "en")}, ${spokenTime(minute, "en")}, at ${c.name}.${signup ? " Next, I have 12 short questions about your pain." : ""}`
      : `आपकी visit book हो गई है। ${longDay(day, "hi")}, ${spokenTime(minute, "hi")}, ${c.nameHi} में।${signup ? " अब दर्द के बारे में 12 छोटे सवाल हैं।" : ""}`,
  cancel: (day: string, minute: number, lang: Lang) => (lang === "en" ? `Do you want to cancel your visit on ${DAY.en[wd(day)]} at ${shortTime(minute, "en")}?` : `क्या ${DAY.hi[wd(day)]} ${shortTime(minute, "hi")} की visit cancel करनी है?`),
  cancelled: (lang: Lang) => (lang === "en" ? "Your visit is cancelled. You can choose another day and time whenever you like." : "आपकी visit cancel हो गई है। आप जब चाहें, दूसरा दिन और time चुन सकते हैं।"),
  /** Somebody took it a moment ago, or it was grey already: the nearest free time that day is offered. */
  taken: (minute: number, just: boolean, other: number | null, lang: Lang) =>
    lang === "en"
      ? `Sorry, ${shortTime(minute, "en")} ${just ? "has just been taken" : "is not free"}. ${other === null ? "Would another day suit you?" : `${shortTime(other, "en")} is free. Would you like that?`}`
      : `Sorry, ${shortTime(minute, "hi")} वाला time ${just ? "अभी-अभी किसी ने ले लिया" : "ख़ाली नहीं है"}। ${other === null ? "कोई और दिन चलेगा?" : `${shortTime(other, "hi")} ख़ाली है। वो चलेगा?`}`,
  dayGone: (day: string, lang: Lang) => (lang === "en" ? `Sorry, ${longDay(day, "en")} is not free. Would another day suit you?` : `Sorry, ${longDay(day, "hi")} ख़ाली नहीं है। कोई और दिन चलेगा?`),
};
export { nameOf };
