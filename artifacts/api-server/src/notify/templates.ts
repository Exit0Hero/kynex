import { addDays, clock, dayOf, minuteOf } from "../care/time.ts";

/**
 * The words of every notification, English and everyday Hinglish.
 *
 * `lock` is what a phone shows, also on a locked screen that anyone can see. It must never hint at a health
 * condition, treatment, a physio, a clinic, a report or a product, and never carries a name. The test
 * notify.test.ts checks every line against a list of such words.
 * `list` is the fuller line inside the app, after sign-in.
 */
export type Lang = "en" | "hi";
type Params = Record<string, string>;
type Words = { title: string; body: string };

export interface Template {
  /**
   * care = about their own recovery. updates = the app itself has changed, with its own switch.
   * offers = promotion, only with the separate Offers switch on.
   */
  group: "care" | "updates" | "offers";
  /** Stays in the list inside the app. Daily nudges don't: they would pile up. */
  listed: boolean;
  /** Always gets through the daily limit (someone is waiting for them). Quiet hours still hold it. */
  important: boolean;
  /** How long it is still worth sending. */
  hours: number;
  needs: string[];
  lock: Record<Lang, (p: Params) => Words>;
  list: Record<Lang, (p: Params) => Words>;
}

const MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MONTH_HI = ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"];

/**
 * "Tomorrow, 10:30 am" / "कल सुबह 10:30 बजे", worked out when it is shown, so a message held overnight never says
 * the wrong day. A day and a time are fine on a locked screen: they say nothing about health.
 */
export function whenText(startsAt: Date, now: Date, lang: Lang): string {
  const day = dayOf(startsAt);
  const m = minuteOf(startsAt);
  const time = `${((Math.floor(m / 60) + 11) % 12) + 1}:${String(m % 60).padStart(2, "0")}`;
  const [, mo, dd] = day.split("-").map(Number) as [number, number, number];
  const which = day === dayOf(now) ? 0 : day === addDays(dayOf(now), 1) ? 1 : 2;
  if (lang === "en") return `${["Today", "Tomorrow", `${dd} ${MONTH[mo - 1]}`][which]}, ${time} ${m < 720 ? "am" : "pm"}`;
  const part = m < 12 * 60 ? "सुबह" : m < 16 * 60 ? "दोपहर" : m < 20 * 60 ? "शाम" : "रात";
  return `${["आज", "कल", `${dd} ${MONTH_HI[mo - 1]}`][which]} ${part} ${time} बजे`;
}
const visitWhen = (p: Params, lang: Lang) => whenText(new Date(p.startsAt!), clock.now(), lang);

const same = (title: string, body: string) => () => ({ title, body });

export const TEMPLATES = {
  exercise_reminder: {
    group: "care", listed: false, important: false, hours: 3, needs: [],
    lock: { en: same("Your session is ready", "Tap to begin when it suits you."), hi: same("आपका सेशन तैयार है", "जब ठीक लगे, टैप करके शुरू कीजिए।") },
    list: { en: same("Your session is ready", "Tap to begin when it suits you."), hi: same("आपका सेशन तैयार है", "जब ठीक लगे, टैप करके शुरू कीजिए।") },
  },
  missed_session: {
    group: "care", listed: false, important: false, hours: 3, needs: [],
    lock: { en: same("There is still time today", "Even a few minutes count."), hi: same("आज अभी भी टाइम है", "थोड़े से मिनट भी काफ़ी हैं।") },
    list: { en: same("There is still time today", "Even a few minutes count."), hi: same("आज अभी भी टाइम है", "थोड़े से मिनट भी काफ़ी हैं।") },
  },
  physio_message: {
    group: "care", listed: true, important: true, hours: 48, needs: [],
    lock: { en: same("You have a new message", "Open Kynex to read it."), hi: same("आपके लिए नया मैसेज है", "पढ़ने के लिए Kynex खोलिए।") },
    list: { en: same("Your physio wrote to you", "Tap to read the message."), hi: same("आपके फ़िज़ियो का मैसेज आया है", "पढ़ने के लिए टैप कीजिए।") },
  },
  family_cheer: {
    group: "care", listed: true, important: false, hours: 24, needs: ["name", "text"],
    lock: { en: same("Someone is cheering for you", "Open Kynex to see who."), hi: same("कोई आपका हौसला बढ़ा रहा है", "कौन है, Kynex में देखिए।") },
    list: {
      en: (p) => ({ title: `${p.name} sent you a cheer`, body: `${p.text}` }),
      hi: (p) => ({ title: `${p.name} ने आपका हौसला बढ़ाया`, body: CHEER_HI[p.text ?? ""] ?? `${p.text}` }),
    },
  },
  visit_reminder: {
    group: "care", listed: true, important: true, hours: 14, needs: ["startsAt"],
    lock: { en: (p) => ({ title: "A reminder from Kynex", body: `${visitWhen(p, "en")}. Open Kynex for details.` }), hi: (p) => ({ title: "Kynex की तरफ़ से याद", body: `${visitWhen(p, "hi")}। डिटेल Kynex में देखिए।` }) },
    list: { en: (p) => ({ title: "Your visit", body: `${visitWhen(p, "en")}` }), hi: (p) => ({ title: "आपकी विज़िट", body: `${visitWhen(p, "hi")}` }) },
  },
  report_ready: {
    group: "care", listed: true, important: false, hours: 48, needs: [],
    lock: { en: same("Something new for you", "Open Kynex to see it."), hi: same("आपके लिए कुछ नया है", "देखने के लिए Kynex खोलिए।") },
    list: { en: same("Your session report is ready", "Your physio has looked at it."), hi: same("आपकी सेशन रिपोर्ट तैयार है", "आपके फ़िज़ियो ने इसे देख लिया है।") },
  },
  // Suggested by a physio, but still something to buy: the phone alert follows the Offers switch.
  product_suggested: {
    group: "offers", listed: true, important: false, hours: 72, needs: ["product"],
    lock: { en: same("A suggestion for you", "Open Kynex to see it."), hi: same("आपके लिए एक सुझाव है", "देखने के लिए Kynex खोलिए।") },
    list: {
      en: (p) => ({ title: "Suggested by your physio", body: `${p.product}. Buying it is your choice.` }),
      hi: (p) => ({ title: "आपके फ़िज़ियो का सुझाव", body: `${p.productHi ?? p.product}। लेना या न लेना, आपकी मर्ज़ी।` }),
    },
  },
  service_offer: {
    group: "offers", listed: true, important: false, hours: 72, needs: ["title", "titleHi"],
    lock: { en: same("An offer from Kynex", "Open Kynex to see it."), hi: same("Kynex की तरफ़ से एक ऑफ़र", "देखने के लिए Kynex खोलिए।") },
    list: { en: (p) => ({ title: `${p.title}`, body: "Offer from QI Spine" }), hi: (p) => ({ title: `${p.titleHi}`, body: "QI Spine का ऑफ़र" }) },
  },
  product_offer: {
    group: "offers", listed: true, important: false, hours: 72, needs: ["title", "titleHi"],
    lock: { en: same("An offer from Kynex", "Open Kynex to see it."), hi: same("Kynex की तरफ़ से एक ऑफ़र", "देखने के लिए Kynex खोलिए।") },
    list: { en: (p) => ({ title: `${p.title}`, body: "Offer from the Kynex shop" }), hi: (p) => ({ title: `${p.titleHi}`, body: "Kynex शॉप का ऑफ़र" }) },
  },
  /** The app itself has a new version (drawings approved 28 Dec 2026). The points are in the pop-up on Home, never here. */
  app_update: {
    group: "updates", listed: false, important: false, hours: 48, needs: ["version"],
    lock: { en: same("The app has been updated", "Open Kynex to see what is new."), hi: same("ऐप अपडेट हो गया है", "नया क्या है, Kynex में देखिए।") },
    list: { en: same("The app has been updated", "Open Kynex to see what is new."), hi: same("ऐप अपडेट हो गया है", "नया क्या है, Kynex में देखिए।") },
  },
  /** Only sent by the patient to their own phone, from "Send me a test". */
  test: {
    group: "care", listed: false, important: true, hours: 1, needs: [],
    lock: { en: same("Notifications are on", "This is how Kynex will reach you."), hi: same("नोटिफ़िकेशन चालू हैं", "Kynex आपको ऐसे ही बताएगा।") },
    list: { en: same("Notifications are on", "This is how Kynex will reach you."), hi: same("नोटिफ़िकेशन चालू हैं", "Kynex आपको ऐसे ही बताएगा।") },
  },
} satisfies Record<string, Template>;

const CHEER_HI: Record<string, string> = { "Proud of you": "आप पर गर्व है", "Keep going": "लगे रहिए", "Well done today": "आज बहुत अच्छा किया" };

export type NotificationKind = keyof typeof TEMPLATES;
export const isKind = (kind: string): kind is NotificationKind => Object.hasOwn(TEMPLATES, kind);
export const templateOf = (kind: NotificationKind): Template => TEMPLATES[kind];
export const langOf = (language: string): Lang => (language === "hi" ? "hi" : "en");
