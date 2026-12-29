import type { Address, Plan } from "./api.ts";

/** The words of the shop, the physio's suggestion and the plan (drawings approved 26 Dec 2026), in English and everyday Hinglish (D-100). */
export type Lang = "en" | "hi";
const W = (en: string, hi: string) => ({ en, hi });

export const T = {
  // The shop
  shop: W("Shop", "शॉप"),
  shopNote: W("Cushions, bands and more", "कुशन, बैंड और भी बहुत कुछ"),
  forHome: W("For your home", "आपके घर के लिए"),
  care: W("Care", "देखभाल"),
  myOrders: W("My orders", "मेरे ऑर्डर"),
  samplePrice: W("Sample price", "सैंपल दाम"),
  samplePicture: W("Sample picture", "सैंपल तस्वीर"),
  basket: W("Basket", "बास्केट"),
  delivery: W("Delivery", "डिलीवरी"),
  notDecided: W("Not decided", "अभी तय नहीं"),
  deliveryReturns: W("Delivery and returns", "डिलीवरी और रिटर्न"),
  toConfirm: W("To be confirmed by QI Spine", "QI Spine जल्द बताएगा"),
  add: W("Add to basket", "बास्केट में डालें"),
  products: W("Products", "सामान"),
  total: W("Total", "कुल"),
  goOn: W("Continue", "आगे बढ़ें"),
  keepLooking: W("Keep looking", "और देखें"),
  empty: W("Your basket is empty", "आपकी बास्केट खाली है"),
  seeShop: W("See the shop", "शॉप देखें"),
  gone: W("That product is not in the shop any more.", "यह सामान अब शॉप में नहीं है।"),
  closed: W("Buying is not open yet.", "अभी यहाँ से ख़रीद नहीं सकते।"),
  // Address and order
  where: W("Where should it go?", "कहाँ भेजना है?"),
  steps: { en: ["Address", "Check", "Done"], hi: ["पता", "जाँच", "हो गया"] },
  check: W("Check your order", "अपना ऑर्डर देख लें"),
  quantity: W("Quantity", "संख्या"),
  change: W("Change", "बदलें"),
  placeTest: W("Place test order", "टेस्ट ऑर्डर करें"),
  tryRefused: W("Test: see a payment that fails", "टेस्ट: पेमेंट न होने पर क्या दिखेगा"),
  refused: W("The payment did not go through", "पेमेंट नहीं हुआ"),
  basketKept: W("Your basket is kept.", "आपकी बास्केट वैसी ही है।"),
  notCharged: W("Nothing was taken.", "कोई पैसा नहीं कटा।"),
  tryAgain: W("Try again", "फिर कोशिश करें"),
  backToBasket: W("Back to basket", "बास्केट पर वापस"),
  placed: W("Order placed", "ऑर्डर हो गया"),
  backToPlan: W("Back to my plan", "मेरे प्लान पर वापस"),
  seeOrders: W("See my orders", "मेरे ऑर्डर देखें"),
  noOrders: W("No orders yet", "अभी कोई ऑर्डर नहीं"),
  seeOrder: W("See order", "ऑर्डर देखें"),
  order: W("Order", "ऑर्डर"),
  cancelOrder: W("Cancel order", "ऑर्डर कैंसल करें"),
  cancelOrderQ: W("Cancel this order?", "यह ऑर्डर कैंसल करें?"),
  cancelOrderNote: W("It was a test order, so nothing was sent and no money was taken.", "यह टेस्ट ऑर्डर था, इसलिए न कुछ भेजा गया, न कोई पैसा कटा।"),
  yesCancel: W("Yes, cancel", "हाँ, कैंसल करें"),
  keepOrder: W("Keep my order", "ऑर्डर रहने दें"),
  cancelled: W("Cancelled", "कैंसल हुआ"),
  track: { en: ["Placed", "Sent", "Delivered"], hi: ["ऑर्डर हुआ", "भेजा गया", "पहुँच गया"] },
  goesTo: W("Going to", "कहाँ जाएगा"),
  // Suggested by the physio
  suggested: W("Suggested by your physio", "आपके फ़िज़ियो का सुझाव"),
  yourChoice: W("Buying is your choice. Your treatment stays the same.", "ख़रीदना आपकी मर्ज़ी है। आपका ट्रीटमेंट वही रहेगा।"),
  seeIt: W("See it", "देखें"),
  notNow: W("Not now", "अभी नहीं"),
  fine: W("That is fine. Your treatment stays the same.", "कोई बात नहीं। आपका ट्रीटमेंट वही रहेगा।"),
  findLater: W("You can find it in the shop at any time.", "यह आपको शॉप में कभी भी मिल जाएगा।"),
  ordered: W("You ordered this.", "आपने यह ऑर्डर किया है।"),
  backToReport: W("Back to report", "रिपोर्ट पर वापस"),
  // The plan
  atHome: W("Kynex at home", "घर पर Kynex"),
  yourPlanAtHome: W("Your therapy plan,\nat home", "आपका थेरेपी प्लान,\nघर पर"),
  seePlans: W("See the plans", "प्लान देखें"),
  choosePlan: W("Choose a plan", "प्लान चुनें"),
  howPay: W("How would you like to pay?", "आप कैसे पे करना चाहेंगे?"),
  cancelAnytime: W("Cancel at any time in Account.", "जब चाहें, अकाउंट में कैंसल करें।"),
  keepUntil: W("You keep Kynex until the day you have paid for.", "जितने दिन का पैसा दिया है, उतने दिन Kynex चलेगा।"),
  checkPlan: W("Check your plan", "अपना प्लान देख लें"),
  today: W("Today", "आज"),
  nextPayment: W("Next payment", "अगला पेमेंट"),
  startTest: W("Start test plan", "टेस्ट प्लान शुरू करें"),
  backToPlans: W("Back to the plans", "प्लान पर वापस"),
  start: W("Continue", "आगे बढ़ें"),
  myPlan: W("My plan", "मेरा प्लान"),
  active: W("Active", "चालू"),
  ended: W("Ended", "ख़त्म हो गया"),
  amount: W("Amount", "रकम"),
  openUntil: W("Open until", "इस दिन तक खुला"),
  payments: W("Payments", "पेमेंट"),
  askPlan: W("Ask about my plan", "प्लान के बारे में पूछें"),
  askPlanNote: W("Message the care team", "देखभाल टीम को संदेश भेजें"),
  cancelPlan: W("Cancel my plan", "मेरा प्लान कैंसल करें"),
  cancelPlanQ: W("Cancel your plan?", "प्लान कैंसल करें?"),
  keepPlan: W("Keep my plan", "प्लान रखें"),
  noMore: W("No more payments will be taken.", "अब कोई पेमेंट नहीं कटेगा।"),
  noPlan: W("You have no plan", "आपका कोई प्लान नहीं है"),
  openInTest: W("In the test app, everything stays open without one.", "टेस्ट ऐप में, प्लान के बिना भी सब कुछ खुला रहता है।"),
  report112: W("Report pain or a new symptom at any time.", "दर्द या नया लक्षण कभी भी बताएँ।"),
  emergency: W("In an emergency, call 112.", "इमरजेंसी में 112 पर कॉल करें।"),
  back: W("Back", "पीछे"),
  close: W("Close", "बंद करें"),
};

/** What the plan holds. A sample list until the company confirms it. */
export const GETS = [
  { icon: "heart", ...W("A therapy plan set by your QI Spine physio", "आपके QI Spine फ़िज़ियो का बनाया थेरेपी प्लान") },
  { icon: "video", ...W("Video calls with your physio", "आपके फ़िज़ियो के साथ वीडियो कॉल") },
  { icon: "cam", ...W("Every exercise guided by the camera", "हर एक्सरसाइज़ कैमरे की मदद से") },
  { icon: "chart", ...W("Your progress and session reports", "आपकी प्रगति और सेशन रिपोर्ट") },
  { icon: "users", ...W("Your family can follow, if you allow it", "परिवार भी देख सकता है, अगर आप इजाज़त दें") },
] as const;

export const FIELDS: { key: keyof Address; label: { en: string; hi: string }; half?: boolean; auto: string; mode?: "tel" | "numeric"; max: number }[] = [
  { key: "name", label: W("Name", "नाम"), auto: "name", max: 80 },
  { key: "mobile", label: W("Mobile number", "मोबाइल नंबर"), auto: "tel-national", mode: "tel", max: 16 },
  { key: "pincode", label: W("PIN code", "पिन कोड"), half: true, auto: "postal-code", mode: "numeric", max: 7 },
  { key: "city", label: W("City", "शहर"), half: true, auto: "address-level2", max: 60 },
  { key: "line1", label: W("House or flat, and street", "घर या फ़्लैट, और गली"), auto: "address-line1", max: 120 },
  { key: "line2", label: W("Landmark (if you like)", "पास की कोई जगह (चाहें तो)"), auto: "address-line2", max: 120 },
  { key: "state", label: W("State", "राज्य"), auto: "address-level1", max: 60 },
];
/** What to say under the line to fix. The server decides which one it is. */
export const FIX: Record<keyof Address, { en: string; hi: string }> = {
  name: W("Who should it be delivered to?", "किसके नाम पर भेजना है?"),
  mobile: W("Please check the mobile number. It has 10 digits.", "मोबाइल नंबर देख लें। इसमें 10 अंक होते हैं।"),
  pincode: W("Please check the PIN code. It has 6 digits.", "पिन कोड देख लें। इसमें 6 अंक होते हैं।"),
  line1: W("Please add the house or flat, and the street.", "घर या फ़्लैट और गली लिखें।"),
  line2: W("Please make this shorter.", "इसे थोड़ा छोटा लिखें।"),
  city: W("Please add the city.", "शहर का नाम लिखें।"),
  state: W("Please add the state.", "राज्य का नाम लिखें।"),
};

/** "₹1,250". Null when it is not decided: a sum is never made up. */
export function rupees(paise: number | null): string | null {
  if (paise === null) return null;
  return `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
}

/** "26 January 2027", in Indian time. */
export const longDate = (iso: string | Date, lang: Lang, year = true) =>
  new Date(iso).toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long", ...(year ? { year: "numeric" } : {}) });

/** The day after `months` more months, the way the server counts it (31 January + 1 = 28 February). */
export function addMonths(from: Date, months: number): Date {
  const d = new Date(from);
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  d.setUTCDate(Math.min(from.getUTCDate(), new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  return d;
}

export const renews = (p: Plan, lang: Lang) =>
  p.months === 1 ? (lang === "en" ? "Renews each month" : "हर महीने रिन्यू होगा") : lang === "en" ? `Renews every ${p.months} months` : `हर ${p.months} महीने में रिन्यू होगा`;
export const thenEvery = (p: Plan, lang: Lang) => (p.months === 1 ? (lang === "en" ? "Then every month" : "फिर हर महीने") : lang === "en" ? `Then every ${p.months} months` : `फिर हर ${p.months} महीने`);
export const planOpenUntil = (iso: string, lang: Lang) => (lang === "en" ? `Your plan is open until ${longDate(iso, lang)}.` : `आपका प्लान ${longDate(iso, lang)} तक चालू है।`);
export const allSet = (name: string, lang: Lang) => (lang === "en" ? `You are all set, ${name}` : `सब तैयार है, ${name}`);

/** Before cancelling. Says what closes only when something really will. */
export function cancelNote(paidUntil: string, everythingOpen: boolean, lang: Lang): string {
  const day = longDate(paidUntil, lang);
  if (lang === "en") return `Your plan stays open until ${day}. ${everythingOpen ? "In the test app, everything stays open after that too." : "Then your exercises close."} Your reports stay yours.`;
  return `आपका प्लान ${day} तक चलेगा। ${everythingOpen ? "टेस्ट ऐप में उसके बाद भी सब कुछ खुला रहेगा।" : "उसके बाद एक्सरसाइज़ बंद हो जाएँगी।"} रिपोर्ट आपकी ही रहेंगी।`;
}
export function andOthers(n: number, lang: Lang): string {
  if (lang === "en") return `and ${n} other ${n === 1 ? "product" : "products"}`;
  return `और ${n} और सामान`;
}
export const countOrders = (n: number, lang: Lang) => (lang === "en" ? `${n} ${n === 1 ? "order" : "orders"}` : `${n} ऑर्डर`);
export const countPayments = (n: number, test: boolean, lang: Lang) => (lang === "en" ? `${n} ${test ? "test " : ""}${n === 1 ? "payment" : "payments"}` : `${n} ${test ? "टेस्ट " : ""}पेमेंट`);
