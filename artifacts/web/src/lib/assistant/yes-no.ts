/**
 * Reads ONE spoken answer to ONE sign-up safety line: a plain yes, a plain no, or neither.
 *
 * Project head's rule (23 Dec 2026): a "no" is never saved as a "yes". On the safety check Kynex presses Yes or No
 * for the patient, so the press is checked here, in code, against the patient's own words, and not left to the AI.
 *
 * It is strict on purpose. The safety lines are worded as losses ("Loss of balance", "loss of appetite"), so words
 * like "no appetite", "no balance" or "I can't control it" MEAN the symptom, and "I don't feel steady" is a yes.
 * Only an answer that is nothing but a denial reads as "no", only an answer with a yes word and no negative word at
 * all reads as "yes", and everything else is "unclear": nothing is pressed and Kynex reads the line again.
 */
export type YesNo = "yes" | "no" | "unclear";

const plain = (s: string) =>
  s
    .toLowerCase()
    .replace(/[\u2018\u2019\u02bc]/g, "'")
    .replace(/[^\p{L}\p{M}\p{N}']+/gu, " ")
    .trim();

/** Not sure, asking back, or did not catch it: never an answer. */
const UNSURE =
  /(^| )(maybe|perhaps|probably|possibly|unsure|sure|know|idea|think|guess|suppose|depends|what|which|why|how|mean|means|meaning|meant|understand|understood|repeat|again|pardon|sorry|shayad|shaayad|pata|maloom|malum|matlab|samajh|samjha|samjhi|samjhe|dobara|dubara|phir|fir|kya|kaisa|kaise|kaun|शायद|पता|मालूम|मतलब|समझ|समझा|समझी|दोबारा|फिर|क्या|कैसा|कैसे|कौन)( |$)/u;

/** Any negative word. One of these anywhere, and the answer can never read as "yes". */
const NEGATIVE =
  /(^| )(no|nope|nah|not|never|none|nothing|neither|nor|nobody|without|cannot|unable|hardly|barely|rarely|[a-z]+n't|dont|didnt|doesnt|havent|hasnt|hadnt|isnt|arent|wasnt|werent|wont|wouldnt|cant|couldnt|shouldnt|nahi|nahin|nahee|nahii|nhi|nai|na|naa|mat|bina|नहीं|नही|नहि|ना|न|मत|बिना)( |$)/u;

/** A yes word. */
const YES =
  /(^| )(yes|yeah|yea|yep|yup|haan|han|haa|hanji|haanji|ji|bilkul|zaroor|correct|definitely|absolutely|certainly|sometimes|often|always|occasionally|little|bit|slightly|thoda|thodi|thora|kabhi|kaafi|kafi|bahut|हाँ|हां|हा|हाँजी|हांजी|जी|बिल्कुल|बिलकुल|ज़रूर|जरूर|थोड़ा|थोड़ी|कभी|काफ़ी|काफी|बहुत)( |$)/u;
/** Small phrases that are a yes only as a short answer by themselves ("I have", "hota hai"), not inside a longer sentence. */
const SHORT_YES = /^(yes |haan |हाँ |हां )?(i have|i do|i did|i am|it does|it is|it has|of course|that's right|thats right|that is right|right|that's correct|thats correct|sahi hai|sahi|सही है|सही|hota hai|hoti hai|hua hai|hui hai|ho raha hai|ho rahi hai|hai|होता है|होती है|हुआ है|हुई है|हो रहा है|हो रही है|है)$/u;
const isYes = (t: string) => YES.test(t) || SHORT_YES.test(t);

/** The words a plain denial may be made of, and nothing else. At least one of the first group must be there. */
const DENIAL = /^(no|nope|nah|never|none|nothing|not|haven't|havent|don't|dont|didn't|didnt|nahi|nahin|nahee|nahii|nhi|nai|na|naa|नहीं|नही|नहि|ना|न)$/u;
const DENIAL_FILLER =
  /^(i|i've|ive|have|haven't|havent|had|hadn't|hadnt|do|don't|dont|did|didn't|didnt|am|is|it|isn't|isnt|that|this|these|those|them|at|all|really|like|such|thing|things|of|so|far|as|ever|that's|thats|right|correct|true|sahi|सही|sir|madam|ma'am|maam|doctor|thanks|thank|you|please|kynex|ji|hai|hain|hua|hui|hota|hoti|ho|raha|rahi|tha|thi|aisa|aisi|kuch|kuchh|koi|bhi|bilkul|kabhi|mujhe|mujhko|mere|ko|to|toh|abhi|tak|yaar|bhai|है|हैं|हुआ|हुई|होता|होती|हो|रहा|रही|था|थी|ऐसा|ऐसी|कुछ|कोई|भी|बिल्कुल|बिलकुल|कभी|मुझे|मुझको|मेरे|को|तो|अभी|तक|जी)$/u;

const TAG = /^(no|na|naa|ना|न)$/u;

export function yesOrNo(text: string): YesNo {
  const t = plain(text);
  if (!t || UNSURE.test(t)) return "unclear";
  const tokens = t.split(" ");
  if (NEGATIVE.test(t)) {
    // A plain denial: short, made only of denial words and small filler words, with nothing else named.
    const pure = tokens.length <= 10 && tokens.some((w) => DENIAL.test(w)) && tokens.every((w) => DENIAL.test(w) || DENIAL_FILLER.test(w));
    // "Hai na?", "I have, no?": a "no" tacked on the end of a yes is a yes asking to be agreed with, not a denial.
    const tag = tokens.length > 1 && TAG.test(tokens.at(-1)!) && !DENIAL.test(tokens[0]!);
    return pure && !tag ? "no" : "unclear";
  }
  return isYes(t) ? "yes" : "unclear";
}

/** True if the words hold any negative word at all. */
export const hasNegative = (text: string): boolean => NEGATIVE.test(plain(text));
/** True if the words hold a yes word. */
export const hasYes = (text: string): boolean => isYes(plain(text));

const YES_LABEL = /^(yes|हाँ|हां)$/iu;
const NO_LABEL = /^(no|नहीं|नही)$/iu;
/** Which answer a button on the safety check gives, or null if it is not an answer button. */
export const answerOf = (label: string): "yes" | "no" | null => (YES_LABEL.test(label.trim()) ? "yes" : NO_LABEL.test(label.trim()) ? "no" : null);

/** A button that begins with a yes or a no ("Yes, that's right", "No, change my answer"): the same check applies. */
export const leadOf = (label: string): "yes" | "no" | null => (/^(yes|हाँ|हां)(?![\p{L}\p{M}])/iu.test(label.trim()) ? "yes" : /^(no|नहीं|नही)(?![\p{L}\p{M}])/iu.test(label.trim()) ? "no" : null);

export const NOT_A_PLAIN_ANSWER =
  "Nothing was pressed: the patient's words were not a plain yes or a plain no to this line. Do not explain or reword the line and do not guess. Read the line once more exactly as written, and say they can answer yes or no, or press the answer on the screen.";
export const NO_WORDS_TO_CHECK =
  "Nothing was pressed: the app has not heard the patient answer this line. Say nothing at all now and do not read the line again. Wait for the patient to say yes or no, or to press the answer themselves.";

/**
 * May this answer be pressed? It rests on THE APP'S OWN RECORD of what the patient just said (`own`: its written
 * record of their speech, or an answer typed in place of speech), never on what the voice service says it heard
 * (28 Dec 2026: the app's record alone decides). The press goes ahead only if the app's record reads as that plain
 * answer and nothing in it says otherwise: for a Yes it may hold no negative word; for a No, no yes word. `quoted`,
 * the words the voice service quotes, can only stop a press, never allow one. `label`: the words on the button; a
 * patient who reads the button out ("No, change my answer") has given that answer. Returns why not, or null.
 */
export function mayPress(want: "yes" | "no", own: string[], quoted = "", label = ""): string | null {
  const button = plain(label);
  const mine = own.map((s) => s.trim()).filter(Boolean);
  if (!mine.length) return NO_WORDS_TO_CHECK;
  const all = [...mine, quoted.trim()].filter(Boolean);
  const said = all.filter((s) => !button || plain(s) !== button);
  if (want === "yes" ? said.some(hasNegative) : said.some((s) => hasYes(s) && yesOrNo(s) !== "no")) return NOT_A_PLAIN_ANSWER;
  if (said.some((s) => UNSURE.test(plain(s)))) return NOT_A_PLAIN_ANSWER;
  return mine.some((s) => (button && plain(s) === button) || yesOrNo(s) === want) ? null : NOT_A_PLAIN_ANSWER;
}

/**
 * Yes or no in ORDINARY talk (28 Dec 2026, after the phone test of 27 Dec: "Yeah, that works", "Okay" and "Fine"
 * were not taken as a yes to an offered visit time). Looser than `yesOrNo`: the everyday ways of agreeing count.
 * It is for choices that are easy to put right: where they live, an offered time, carrying on. It is NOT for the
 * safety lines, for "Shall I book it?" or for a cancel: those stay on the strict `yesOrNo`.
 * A negative word anywhere is never a yes ("No, that's fine" is unclear), and an unsure answer is unclear.
 */
const UNSURE_TALK =
  /(^| )(maybe|perhaps|probably|possibly|unsure|know|idea|think|guess|suppose|depends|what|which|why|how|mean|means|meaning|repeat|again|pardon|sorry|shayad|shaayad|pata|maloom|malum|matlab|samajh|samjha|samjhi|dobara|dubara|kya|kaisa|kaise|kaun|शायद|पता|मालूम|मतलब|समझ|दोबारा|क्या|कैसा|कैसे|कौन)( |$)/u;
const AGREE =
  /(^| )(yes|yeah|yea|yep|yup|ok|okay|okey|fine|sure|alright|perfect|great|good|works|correct|right|definitely|absolutely|certainly|haan|han|haa|hanji|haanji|ji|bilkul|zaroor|theek|thik|chalega|chalegi|sahi|हाँ|हां|हाँजी|हांजी|जी|बिल्कुल|बिलकुल|ज़रूर|जरूर|ठीक|चलेगा|चलेगी|सही)( |$)|(^| )(all right|go ahead|please do|that works|sounds good|of course|kar do|kar dijiye|कर दो|कर दीजिए)( |$)/u;
/** Small words a plain "no" in ordinary talk may also carry: "no thanks", "not now", "no need". */
const DECLINE_FILLER = /^(now|need|needed|required|want|chahiye|zaroorat|rehne|do|dijiye|abhi|चाहिए|ज़रूरत|रहने|दो|दीजिए|अभी)$/u;

export function agrees(text: string): YesNo {
  const t = plain(text);
  if (!t || UNSURE_TALK.test(t)) return "unclear";
  if (NEGATIVE.test(t)) {
    if (yesOrNo(text) === "no") return "no";
    const tokens = t.split(" ");
    const plainNo = tokens.length <= 8 && DENIAL.test(tokens[0]!) && tokens.every((w) => DENIAL.test(w) || DENIAL_FILLER.test(w) || DECLINE_FILLER.test(w));
    return plainNo ? "no" : "unclear";
  }
  return AGREE.test(t) || isYes(t) ? "yes" : "unclear";
}
