/**
 * "Where do you live?" as the patient reads and hears it, in English and in everyday Hinglish (drawings approved
 * 26 Dec 2026, with the project head's changes: nothing about work, one neutral "Check another location").
 */
import { agrees, yesOrNo } from "../assistant/yes-no.ts";
import type { Centre, CentreSearch, FoundNear, NearCentre, PlaceShown } from "./api.ts";

export type Lang = "en" | "hi";
type Words = { en: string; hi: string };

export const L = {
  about: { en: "About you", hi: "आपके बारे में" },
  where: { en: "Where do you live?", hi: "आप कहाँ रहते हैं?" },
  /** The project head's own line for the talk way. */
  whereAloud: { en: "Where do you live, so I can check for the centre nearest to you?", hi: "आप कहाँ रहते हैं? मैं आपके सबसे पास वाला centre देख लेता हूँ।" },
  field: { en: "City, area or PIN code", hi: "शहर, इलाक़ा या PIN code" },
  next: { en: "Next", hi: "आगे" },
  anotherCity: { en: "Another city? Say it, or type it above.", hi: "कोई और शहर? बोल दीजिए, या ऊपर लिखिए।" },
  /** The same in sign-up, where this page is by tapping only. */
  anotherCityTap: { en: "Another city? Type it above.", hi: "कोई और शहर? ऊपर लिखिए।" },
  visitOne: { en: "Would you like to visit one? Your area or PIN code finds the nearest.", hi: "क्या आप किसी centre पर आना चाहेंगे? इलाक़े या PIN code से सबसे पास वाला मिल जाएगा।" },
  area: { en: "Your area or PIN code", hi: "आपका इलाक़ा या PIN code" },
  find: { en: "Find my nearest", hi: "सबसे पास वाला ढूँढें" },
  only: { en: "I will use only the app", hi: "सिर्फ़ app से करना है" },
  visit: { en: "I’d like to visit", hi: "मुझे यहाँ आना है" },
  directions: { en: "Directions", hi: "रास्ता देखें" },
  tapOne: { en: "Tap a centre to see its address.", hi: "पता देखने के लिए centre पर टैप कीजिए।" },
  another: { en: "Check another location", hi: "कोई और जगह देखें" },
  change: { en: "Change", hi: "बदलें" },
  noneSub: { en: "You can do your whole therapy at home, with Kynex.", hi: "आप पूरी therapy घर पर कर सकते हैं, Kynex के साथ।" },
  plan: { en: "A plan set by a QI Spine specialist doctor", hi: "QI Spine के specialist doctor का बनाया plan" },
  camera: { en: "The camera checks each movement", hi: "कैमरा हर movement चेक करता है" },
  message: { en: "Your physio is a message away", hi: "फ़िज़ियो को कभी भी message करें" },
  carryOn: { en: "Continue with the app", hi: "App के साथ आगे बढ़ें" },
  otherCities: { en: "See our centres in other cities", hi: "दूसरे शहरों के centres देखें" },
  ours: { en: "Our centres", hi: "हमारे centres" },
  right: { en: "Have I got this right?", hi: "क्या मैंने सही समझा?" },
  youSaid: { en: "You said", hi: "आपने कहा" },
  yes: { en: "Yes, that’s right", hi: "हाँ, सही है" },
  which: { en: "Which one is yours?", hi: "इनमें से आपकी जगह कौन सी है?" },
  badPin: { en: "We cannot find this PIN code. Please check the 6 digits.", hi: "यह PIN code नहीं मिला। 6 digits एक बार चेक कर लीजिए।" },
  badPlace: { en: "We cannot find this place. Please try your PIN code.", hi: "यह जगह नहीं मिली। अपना PIN code लिखकर देखिए।" },
  showAll: { en: "I do not know it. Show all centres", hi: "मुझे नहीं पता। सारे centres दिखाइए" },
  close: { en: "Close", hi: "बंद करें" },
} satisfies Record<string, Words>;

export const nameOf = (c: Centre, lang: Lang) => (lang === "en" ? c.name : c.nameHi);
/** "Nagpur, 440001" reads better as "Nagpur" inside a sentence. */
export const shortPlace = (p: PlaceShown) => p.label.replace(/, \d{6}$/, "");

export const goodNews = (r: FoundNear, lang: Lang) =>
  lang === "en" ? `Good news. We have ${r.centres.length} centres in and around ${r.region.name}.` : `अच्छी ख़बर है। ${r.region.nameHi} और आसपास हमारे ${r.centres.length} centres हैं।`;
export const seeAll = (r: FoundNear, lang: Lang) => (lang === "en" ? `See all ${r.centres.length} centres` : `सारे ${r.centres.length} centres देखें`);
export const noneIn = (p: PlaceShown, lang: Lang) => (lang === "en" ? `We do not have a centre in ${shortPlace(p)} yet.` : `${shortPlace(p)} में अभी हमारा centre नहीं है।`);
/** Above the list. "Closest" only when it is really known. */
export const listTitle = (r: FoundNear, first: boolean, lang: Lang) =>
  r.centres[0]?.closest
    ? first
      ? { en: "Closest to you", hi: "आपके सबसे पास" }[lang]
      : lang === "en"
        ? `Closest to ${shortPlace(r.place)}`
        : `${shortPlace(r.place)} के सबसे पास`
    : r.centres.length === 1
      ? lang === "en"
        ? `Our centre in ${r.region.name}`
        : `${r.region.nameHi} में हमारा centre`
      : lang === "en"
        ? `Centres in and around ${r.region.name}`
        : `${r.region.nameHi} और आसपास के centres`;
export const alsoAround = (r: FoundNear, lang: Lang) => (lang === "en" ? `Also around ${r.region.name}` : `${r.region.nameHi} के बाक़ी centres`);
export const kmOf = (c: NearCentre, lang: Lang) => (c.near.by !== "km" ? null : lang === "en" ? `about ${c.near.km} km` : `क़रीब ${c.near.km} km`);
export const visitTitle = (c: Centre, lang: Lang) => (lang === "en" ? `Our ${c.name} centre` : `हमारा ${c.nameHi} centre`);

/** What Kynex says with the centres on the screen: what was found, then the project head's question. */
export function spokenList(r: FoundNear, lang: Lang): string {
  const c = r.centres[0]!;
  const found = c.closest
    ? lang === "en"
      ? `The ${c.name} centre is the nearest one.`
      : `सबसे पास ${c.nameHi} वाला centre है।`
    : r.centres.length === 1
      ? lang === "en"
        ? `We have one centre in ${r.region.name}, at ${c.name}.`
        : `${r.region.nameHi} में हमारा एक centre है, ${c.nameHi} में।`
      : lang === "en"
        ? `We have ${r.centres.length} centres in and around ${r.region.name}. They are on the screen.`
        : `${r.region.nameHi} और आसपास हमारे ${r.centres.length} centres हैं। Screen पर देख लीजिए।`;
  return `${found} ${lang === "en" ? "Is there any other location you'd like to check out as well?" : "क्या आप कोई और जगह भी देखना चाहेंगे?"}`;
}
/** About one centre it is a plain yes or no, never "this or that": a "yes" chooses it. */
export const askVisit = (c: Centre | null, lang: Lang) =>
  c
    ? lang === "en"
      ? `Would you like to visit our ${c.name} centre?`
      : `क्या आप हमारे ${c.nameHi} centre पर आना चाहेंगे?`
    : lang === "en"
      ? "Which centre would you like to visit? You can also use only the app."
      : "आप किस centre पर आना चाहेंगे? सिर्फ़ app से भी कर सकते हैं।";
export const spokenNone = (p: PlaceShown, lang: Lang) =>
  lang === "en"
    ? `We do not have a centre in ${shortPlace(p)} yet. But you can do your whole therapy at home, with Kynex and a plan set by a QI Spine specialist doctor. Shall we continue with the app?`
    : `${shortPlace(p)} में अभी हमारा centre नहीं है। पर आप पूरी therapy घर पर कर सकते हैं, Kynex और QI Spine के specialist doctor के plan के साथ। App के साथ आगे बढ़ें?`;
export const spokenRight = (p: PlaceShown, lang: Lang) => (lang === "en" ? `You live in ${shortPlace(p)}. Is that right?` : `आप ${shortPlace(p)} में रहते हैं। सही है?`);
export const problemOf = (r: CentreSearch, lang: Lang) => (r.found === "ask" && r.why === "unknown-pin" ? L.badPin[lang] : L.badPlace[lang]);

/** What someone means when centres or a yes-or-no question are on the screen. Anything else is a place to look for. */
export type Reply = { is: "app" } | { is: "centre"; centre: Centre } | { is: "visit" } | { is: "yes" } | { is: "no" } | { is: "place" };
const flat = (s: string) => ` ${s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim()} `;
const APP = / (app|ऐप|एप) /u;
const NOT_APP = / (no|not|don t|dont|nahi|nahin|नहीं|नही|ना) /u;
const VISIT = / (visit|book|aana|aaunga|aaungi|jaana|आना|आऊँगा|आऊंगा|आऊँगी|आऊंगी|जाना|विज़िट|विजिट) /u;

export function readReply(words: string, centres: Centre[]): Reply {
  const t = flat(words);
  if (APP.test(t) && !NOT_APP.test(t)) return { is: "app" };
  // The longest name first, so "Navi Mumbai" is not taken for another.
  const named = [...centres].sort((a, b) => b.name.length - a.name.length).find((c) => t.includes(flat(c.name)) || t.includes(flat(c.nameHi)));
  const yn = yesOrNo(words);
  if (named && !NOT_APP.test(t)) return { is: "centre", centre: named };
  if (yn !== "unclear") return { is: yn };
  // "No, I'd like to visit that one itself": the no answers "any other location?", and the rest asks for the visit.
  const rest = t.replace(/^ (no|nahi|nahin|नहीं|नही|ना) (?=(i|we|let|mujhe|main|hum|मुझे|मैं|हम) )/u, " ");
  if (VISIT.test(rest) && !NOT_APP.test(rest)) return { is: "visit" };
  // Everyday agreement: "Okay", "That works". A long reply is a place, whatever small words are in it.
  const fine = t.trim().split(" ").length <= 5 ? agrees(words) : "unclear";
  if (fine !== "unclear") return { is: fine };
  return { is: "place" };
}
