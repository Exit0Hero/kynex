/**
 * WHAT THE PATIENT MENTIONED THAT NO ANSWER OF THE 12 HOLDS (project head, 28 Dec 2026, after the phone test of 27 Dec):
 *
 * 1. `spreadIn`: which leg or arm, and how far down ("numbness through my left leg all the way to my foot"). Question 1
 *    has no choice for it, so it was lost. It is kept as it was said and read back on "Here's what I understood".
 * 2. `signsIn`: a warning sign named in passing. The safety line is then asked as "You told me you have leg numbness.
 *    Is that right?" NOTHING IS EVER ANSWERED FROM HERE: each line still needs the patient's own clear yes or no.
 *
 * Plain rules on the Kynex server only; no AI service reads these words. A piece that is a denial, about somebody else
 * or unsure counts for nothing. Nothing here names a condition or says what a sign may mean.
 */
import { BLADDER, NUMB } from "./twelve.ts";
import { clauses, type Piece } from "./understand.ts";

const LEG = "\\b(?:legs?|foot|feet|thighs?|calf|calves|shins?|toes?|taang\\w*|(?:pair|pairon|pairo) (?:me|mein|tak|ka|ki|ke))\\b|पैर|टाँग|टांग|जाँघ|पिंडल";
const ARM = "\\b(?:arms?|hands?(?! side)|fingers?|(?:haath|haathon|baanh) (?:me|mein|tak|ka|ki|ke))\\b|बाँह|बांह|हाथ";
const FEEL = {
  numb: "\\bnumb\\w*|\\bsunn\\w*|सुन्न",
  tingling: "\\btingl\\w*|\\bpins and needles\\b|\\bjh[au]njh[au]n\\w*|झनझन|झुनझुन",
  weak: "\\bweak\\w*|\\bkamzor\\w*|कमज़ोर|कमजोर",
  pain: "\\bpain\\w*|\\bach(?:e|es|ing)\\b|\\bhurt\\w*|\\bdard\\b|दर्द",
} as const;
export type Feel = keyof typeof FEEL;
const FEELS = Object.keys(FEEL) as Feel[];

/**
 * The feeling and the place belong together: close by, with no other feeling and no other part of the body between.
 * "Pain in my back and numbness in my leg" is not leg pain.
 */
function near(l: string, feel: Feel, part: string): boolean {
  const others = FEELS.filter((f) => f !== feel).map((f) => FEEL[f]);
  const gap = `(?:(?!${[...others, "\\b(?:back|neck|shoulders?|knees?|hips?|kamar|gardan)\\b|कमर|गर्दन|कंध|घुटन"].join("|")})[^.;])`;
  return new RegExp(`(?:${FEEL[feel]})${gap}{0,45}?(?:${part})|(?:${part})${gap}{0,25}?(?:${FEEL[feel]})`).test(l);
}
/** A list shares its place: "pain and numbness in my leg". */
const listed = (l: string, feel: Feel, part: string) => new RegExp(`(?:${FEEL[feel]})\\s*(?:,|and|or|as well as|aur|और)\\s*(?:${FEELS.map((f) => FEEL[f]).join("|")})\\s+(?:in|down|through\\w*|all over) (?:\\w+ ){0,3}?(?:${part})`).test(l);
const has = (l: string, feel: Feel, part: string) => near(l, feel, part) || listed(l, feel, part);

/** Said plainly, by the patient, about the patient, now. */
const plain = (c: Piece) => !c.denied && !c.other && !c.unsure && !c.ceased && !c.advised;

/** How far down the leg, as the leg question offers it. */
export type Far = "buttock" | "thigh" | "knee" | "foot";

export interface Spread {
  limb: "leg" | "arm";
  side: "left" | "right" | "both" | null;
  /** The leg or the arm itself was named. False: only the foot, or only the hand. */
  whole: boolean;
  /** The foot, or the hand, was named: how far down it goes. */
  end: boolean;
  /** How far down a leg, when it was named and is not the foot. */
  far?: Exclude<Far, "foot">;
  feels: Feel[];
}
const isSpread = (v: unknown): v is Spread => typeof v === "object" && v !== null && ((v as Spread).limb === "leg" || (v as Spread).limb === "arm") && Array.isArray((v as Spread).feels);

function sideOf(l: string, part: string): Spread["side"] {
  const beside = (w: string) => new RegExp(`(?:${w})\\s+(?:(?:left|right|one|the|my|wale|waale)\\s+)?(?:${part})`).test(l);
  const left = beside("\\bleft\\b|\\bbaa?y[ae]n?\\b|बाएँ|बाएं|बायाँ|बाईं");
  const right = beside("\\bright\\b|\\bdaa?y[ae]n?\\b|दाएँ|दाएं|दायाँ|दाईं");
  if (beside("\\bboth(?: (?:of )?my| the)?\\b|\\bdono[n]?\\b|दोनों") || (left && right) || new RegExp(`\\b(?:left and right|right and left)\\s+(?:${part})`).test(l)) return "both";
  return left ? "left" : right ? "right" : null;
}

/** Which leg or arm, and how far down. What was known before is added to; a side said again replaces the one before. */
export function spreadIn(text: string, before: Spread | null = null): Spread | null {
  let known = before;
  for (const c of clauses(text.trim().slice(0, 1500))) {
    if (!plain(c)) continue;
    const l = c.lower;
    for (const limb of ["leg", "arm"] as const) {
      const part = limb === "leg" ? LEG : ARM;
      if (!new RegExp(part).test(l)) continue;
      const feels = FEELS.filter((f) => has(l, f, part));
      const goes = /\b(goes|going|go|travels?|spreads?|shoots?|shooting|radiat\w*|runs?|running) (?:\w+ ){0,3}?(down|into|to|till|through|along)\b|\ball the way\b|\b(tak|mein) (jaata|jaati|jata|jati)\b|तक जात/.test(l);
      const same = known?.limb === limb ? known : null;
      const side = sideOf(l, part);
      if (!feels.length && !goes && !(same && side)) continue;
      // One limb is kept. The one said first stays, unless nothing was said of it.
      if (known && !same) continue;
      const end = limb === "leg" ? /\b(foot|feet|toes?)\b|पंजे|पैर की उ[ँं]गल/.test(l) : /\b(hands?(?! side)|fingers?)\b|हाथ की उ[ँं]गल/.test(l);
      const whole = limb === "leg" ? /\b(legs?|thighs?|calf|calves|shins?|taang\w*|pair\w*)\b|पैर|टाँग|टांग|जाँघ|पिंडल/.test(l) : /\b(arms?|haath\w*|baanh)\b|बाँह|बांह|हाथ/.test(l);
      const far = limb === "leg" && !end ? farIn(l) : null;
      const reach = (far && far !== "foot" ? far : null) ?? (end ? null : same?.far);
      known = { limb, side: side ?? same?.side ?? null, whole: whole || !!same?.whole, end: end || !!same?.end, feels: FEELS.filter((f) => feels.includes(f) || !!same?.feels.includes(f)), ...(reach ? { far: reach } : {}) };
    }
  }
  return known;
}

/**
 * THE LEG QUESTION (drawings approved 28 Dec 2026): "Does it go down your leg?", asked once question 1 is answered and
 * the pain is in the back. What was already said is chosen for them, and they confirm it. Its wording, its distances
 * and when it is asked are still to be checked by a physio.
 */
export interface Leg {
  which: "left" | "right" | "both" | "none" | null;
  far: Far | null;
  /** The patient has confirmed it. Until then it is only what was heard. */
  done: boolean;
}
export const LEG_WHICH = ["left", "right", "both", "none"] as const;
export const LEG_FAR = ["buttock", "thigh", "knee", "foot"] as const;
const BACK = ["Upper back", "Lower back"];
export const legWhole = (l: Pick<Leg, "which" | "far">) => l.which === "none" || (!!l.which && !!l.far);
/** The furthest place named in these words. */
function farIn(l: string): Far | null {
  if (/\b(foot|feet|toes?|ankles?|panj\w*|eedi)\b|पंज|एड़ी|उ[ँं]गल|टखन/.test(l)) return "foot";
  if (/\b(below|under|beneath|past) (?:(?:my|the|both) )*knees?\b|\b(calf|calves|shins?|pindl\w*)\b|\bghutn\w* (ke|se) (neeche|niche)\b|घुटन\S* (के|से) नीचे|पिंडल/.test(l)) return "knee";
  if (/\bthighs?\b|\babove (?:(?:my|the|both) )*knees?\b|\bjaa?ngh\w*|जाँघ|जांघ/.test(l)) return "thigh";
  if (/\b(buttocks?|bum|hips?|koo?lh\w*)\b|कूल्ह/.test(l)) return "buttock";
  return null;
}
/** The answer to the leg question in the patient's own words. Null for what they did not say, or said unclearly. */
export function legIn(text: string): Pick<Leg, "which" | "far"> {
  const l = text.toLowerCase().replace(/[’‘]/g, "'").replace(/\b(that's|thats|that is|you're|you are|all) right\b/g, " ");
  const unclear = { which: null, far: null };
  if (/\b(maybe|perhaps|not sure|unsure|don't know|dont know|shayad|pata nahi)\b|शायद|पता नहीं/.test(l)) return unclear;
  const left = /\bleft\b|\bbaa?y[aei]*n?\b|बाएँ|बाएं|बायाँ|बायां|बाईं/.test(l);
  const right = /\bright\b|\bdaa?y[aei]*n?\b|दाएँ|दाएं|दायाँ|दायां|दाईं/.test(l);
  const both = /\bboth\b|\bdono[n]?\b|दोनों/.test(l) || (left && right);
  const far = farIn(l);
  const no = /\b(no|not|nope|never|doesn't|doesnt|don't|dont|isn't|nahi|nahin|nahii)\b|नहीं|नही/.test(l);
  if (no) {
    // "No" alone is no. "No, it is the right leg" puts the side right. "Not the left, the right" is not guessed at.
    if (!left && !right && !both) return far ? unclear : { which: "none", far: null };
    if (both) return unclear;
    return /\b(not|isn't|doesn't|doesnt) (?:\w+ ){0,4}?(left|right)\b/.test(l) || /(left|right)\b.{0,12}\b(nahi|nahin)\b|(बा|दा)\S+ .{0,12}नहीं/.test(l) ? unclear : { which: left ? "left" : "right", far };
  }
  return { which: both ? "both" : left ? "left" : right ? "right" : null, far };
}
/** What the leg question shows: the patient's confirmed answer, or else what they have already said. Null: not asked. */
export function legOf(hurts: { place: string; spot?: string; level?: string }[], saved: Leg | null, spread: Spread | null): Leg | null {
  const back = hurts.filter((h) => BACK.includes(h.place));
  if (!back.length) return null;
  if (saved?.done) return saved;
  const said = spread?.limb === "leg" ? spread : null;
  const spots = back.map((h) => h.spot);
  const spot: Far | null = spots.includes("Spreads below the knee") ? "knee" : spots.includes("Spreads to the buttock") ? "buttock" : null;
  return { which: saved?.which ?? said?.side ?? null, far: saved?.far ?? (said?.end ? "foot" : said?.far) ?? spot, done: false };
}
export const isLeg = (v: unknown): v is Leg => {
  const x = v as Leg | null;
  return typeof x === "object" && x !== null && (x.which === null || LEG_WHICH.includes(x.which)) && (x.far === null || LEG_FAR.includes(x.far)) && typeof x.done === "boolean";
};

/** The signs the app can say back, each with the one safety line it belongs to. Their words are in the app (words.ts). */
export const SIGNS = {
  "leg-pain": "Leg pain",
  "leg-numb": "Leg numbness or tingling",
  "leg-tingling": "Leg numbness or tingling",
  "leg-weak": "Leg weakness",
  walking: "Difficulty walking distances",
  "arm-pain": "Arm pain, numbness or tingling",
  "arm-numb": "Arm pain, numbness or tingling",
  "arm-tingling": "Arm pain, numbness or tingling",
  headaches: "Headaches",
  "weak-hands": "Clumsy or weak hands",
  "weight-loss": "Weight loss, or loss of appetite",
  appetite: "Weight loss, or loss of appetite",
  fever: "Fever, chills or night sweats",
  chills: "Fever, chills or night sweats",
  "night-sweats": "Fever, chills or night sweats",
  fall: "A recent bad fall, accident or injury",
  bladder: BLADDER,
  "private-numb": NUMB,
  "weak-worse": "Weakness in arms or legs that is getting worse",
  balance: "Loss of balance",
  dizzy: "Feeling dizzy or unsteady",
} as const;
export type Sign = keyof typeof SIGNS;

const PRIVATE = "\\bprivate (?:parts?|area)\\b|\\bgroin\\b|\\bbuttocks?\\b|\\bbum\\b|\\binner thighs?\\b|\\bbetween my legs\\b|गुप्तांग";
/** `own`: words that hold their own "no" or "can't" ("I can't walk far"), so a denial there is the sign itself. */
const SAID: { sign: Sign; is?: (l: string) => boolean; own?: RegExp }[] = [
  { sign: "private-numb", is: (l) => new RegExp(`(?:${FEEL.numb})[^.;]{0,40}(?:${PRIVATE})|(?:${PRIVATE})[^.;]{0,20}(?:${FEEL.numb})`).test(l) },
  { sign: "leg-pain", is: (l) => has(l, "pain", LEG) },
  { sign: "leg-numb", is: (l) => has(l, "numb", LEG) && !new RegExp(PRIVATE).test(l) },
  { sign: "leg-tingling", is: (l) => has(l, "tingling", LEG) },
  { sign: "weak-worse", is: (l) => (has(l, "weak", LEG) || has(l, "weak", ARM)) && /\b(getting|become|becoming|got) (worse|weaker)\b|\bincreas\w*|badh rah|बढ़ रह/.test(l) },
  { sign: "leg-weak", is: (l) => has(l, "weak", LEG) },
  { sign: "arm-pain", is: (l) => has(l, "pain", ARM) },
  { sign: "arm-numb", is: (l) => has(l, "numb", ARM) },
  { sign: "arm-tingling", is: (l) => has(l, "tingling", ARM) },
  { sign: "weak-hands", is: (l) => has(l, "weak", "\\bhands?(?! side)\\b|\\bhaath\\w*|हाथ") || /\b(keep |i )?drop(ping)? things\b/.test(l) },
  {
    sign: "walking",
    is: (l) => /\b(difficult\w*|trouble|hard|problem\w*)\b.{0,14}\bwalk\w*\b|\bwalk\w*\b.{0,24}\b(is|gets|has become) (very |really |so )?(difficult|hard)\b|chal(na|ne) (mein |me )?mushkil|चलने में (मुश्किल|दिक़्क़त|दिक्कत|परेशानी)/.test(l),
    own: /\b(can['’]?t|cannot|can not|unable to|not able to) walk (very )?(far|long|for long|much|more than|too (far|long|much))\b|\b(door|zyada) (tak )?(nahi chal|chal nahi)|दूर तक (नहीं चल|चल नहीं)/,
  },
  { sign: "headaches", is: (l) => /\bhead ?aches?\b|\bs[ai]r ?dard\b|सिर ?दर्द|सरदर्द/.test(l) },
  { sign: "weight-loss", is: (l) => /\b(lost|losing|loss of) (?:\S+ ){0,3}?weight\b|\bweight loss\b|\bwazan kam (ho|hua)|वज़न कम (हो|हुआ)/.test(l) && !/\b(want|try\w*|diet\w*|gym|plan\w*|goal|target|exercis\w*)\b/.test(l) },
  { sign: "appetite", is: (l) => /\b(loss of|lost (my )?) ?appetite\b|\bbhook?h kam\b|भूख कम/.test(l), own: /\b(no|don['’]?t have (any |an )?) ?appetite\b|\bbhook?h nahi|भूख नहीं/ },
  { sign: "fever", is: (l) => /\bfever\b|\bbukhaa?r\b|बुखार|बुख़ार/.test(l) },
  { sign: "chills", is: (l) => /\bchills\b|ठंड लग/.test(l) },
  { sign: "night-sweats", is: (l) => /\bnight sweats?\b|\bsweat\w* at night\b|रात को पसीन/.test(l) },
  { sign: "fall", is: (l) => /\b(fell|fall|slipped|accident|injur\w*|gir gay[ai])\b|गिर गय|accident हु/.test(l) && /\b(yesterday|today|recent\w*|(last|this) (week|month)|(a )?(few|couple of|\d{1,2}) (days?|weeks?) (ago|back)|kal|pichhle (hafte|mahine))\b|कल |पिछले (हफ़्ते|हफ्ते|महीने)|हाल (में|ही)/.test(l) },
  {
    sign: "bladder",
    is: (l) => /\b(lost|losing|loss of|trouble|difficulty|problems?)\b.{0,24}\b(bladder|bowels?|urin\w*|toilet)\b|\bleak\w* (of )?urine\b/.test(l),
    own: /\b(can['’]?t|cannot|can not|unable to|not able to) (control|hold)\b.{0,16}\b(bladder|bowels?|urin\w*|pee|motions?)\b|\bno (control (over|of) (my )?(bladder|bowels?)|(bladder|bowel) control)\b/,
  },
  { sign: "balance", is: (l) => /\b(lose|losing|lost|loss of) (my )?balance\b|\bbalance (bigad|kho)|balance बिगड़/.test(l) },
  { sign: "dizzy", is: (l) => /\b(dizz\w*|light ?headed\w*|unsteady)\b|\bchakkar\b|चक्कर/.test(l) },
];

/** The safety signs named in these words, one for each line, in the order of the list above. */
export function signsIn(text: string): { line: string; sign: Sign }[] {
  const out = new Map<string, Sign>();
  for (const c of clauses(text.trim().slice(0, 1500))) {
    for (const s of SAID) {
      const yes = (plain(c) && s.is?.(c.lower)) || (!!s.own?.test(c.lower) && !c.other && !c.unsure && !c.tangled && !c.advised && !c.ceased);
      if (yes && !out.has(SIGNS[s.sign])) out.set(SIGNS[s.sign], s.sign);
    }
  }
  return [...out].map(([line, sign]) => ({ line, sign }));
}

const parse = (t: string | undefined): unknown => {
  try {
    return t ? JSON.parse(t) : null;
  } catch {
    return null;
  }
};
/** Read back from where they are kept (signup_said, as JSON). Anything that does not read right counts as nothing. */
export const spreadFrom = (t: string | undefined): Spread | null => {
  const v = parse(t);
  return isSpread(v) ? v : null;
};
export const legFrom = (t: string | undefined): Leg | null => {
  const v = parse(t);
  return isLeg(v) ? v : null;
};
export const toldFrom = (t: string | undefined): Record<string, Sign> => {
  const v = parse(t);
  return v && typeof v === "object" ? Object.fromEntries(Object.entries(v as Record<string, unknown>).filter((e): e is [string, Sign] => typeof e[1] === "string" && e[1] in SIGNS && SIGNS[e[1] as Sign] === e[0])) : {};
};
export const listFrom = (t: string | undefined): string[] => {
  const v = parse(t);
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
};
