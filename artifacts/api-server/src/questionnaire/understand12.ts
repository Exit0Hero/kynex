/**
 * The 12 sign-up questions, answered by talking (approved 23 Dec 2026). Working out what the patient's own words
 * answer, by plain rules that run on the Kynex server only. No AI service reads these words.
 *
 * A "NO" IS NEVER SAVED AS A "YES". This file uses the same pieces and the same doors as understand.ts: the words
 * are split into short pieces, each piece is marked as a denial, as being about somebody else, as unsure, as only
 * advised, or as something stopped, and a piece of any of those kinds can never file a choice that says yes to
 * something. When the words are not clear nothing is saved, and Kynex asks.
 *
 * THE SAFETY QUESTIONS (2 and 3) ARE NEVER FILLED FROM HERE. Each of their lines is read aloud as written and
 * answered by a clear yes or no on the screen, and "None of these" is only ever pressed by hand.
 */
import { AREA_WORDS, clauses, DENIAL, directAnswer, negated, NUM, toNumber, type Lang, type Piece } from "./understand.ts";
import { asQuestion, check12, isOwn, LEVELS, NO_MEDICINE, NONE, OWN_MAX, PLACES, Q4, SPINE, SPOTS, twelveFor, type Answers12, type ClashAnswer, type Hurt, type Id12, type Q12 } from "./twelve.ts";

export interface Found12 {
  id: Id12;
  value: unknown;
  /** The patient's own words it was taken from. */
  words: string;
  /** How it reads in the patient's words, where that is worth keeping ("6 years"). */
  text: string;
}

/** The app's body-picture names for the places question 1 offers. */
const PLACE_OF: Record<string, string> = { "Lower back": "Lower back", "Upper back": "Upper back", Neck: "Neck", Shoulder: "Shoulder", Knee: "Knee", Hip: "Hip", Elbow: "Elbow", "Wrist or hand": "Wrist", "Ankle or foot": "Ankle" };

/** Words for the things that make pain worse or better, each with the choices it can stand for. */
const MOVE_WORDS: [RegExp, string[]][] = [
  [/\b(sit|sits|sitting|seated|baith\w*)\b|बैठ/, ["Sitting", "Sitting for long"]],
  [/\b(bend|bends|bending|bent|jhuk\w*)\b|झुक/, ["Bending", "Bending forward"]],
  [/\b(stand|stands|standing|khad[aei]\w*)\b|खड़/, ["Standing"]],
  [/\b(walk|walks|walking|chal(na|ne|ta|ti|te)\w*)\b|चलन|चलत/, ["Walking"]],
  [/\b(lying down|lie down|lies? down|lying|sleeping|let(na|ne|ta|ti)\w*|let(e)? (ja|jaa|reh)\w*|so(na|ne|ta|ti)\b)|लेट|सोन|सोत/, ["Lying down", "Lying down or sleeping"]],
  [/\b(carry\w*|lift\w*|uthat\w*|uthan\w*|utha(na|ne))\b|उठा/, ["Carrying weight"]],
  [/\blook\w* (up|upward\w*)\b|upar dekh\w*|ऊपर देख/, ["Looking up"]],
  [/\blook\w* (down|downward\w*)\b|neeche dekh\w*|नीचे देख/, ["Looking down"]],
  [/\bturn\w* (my |the )?(head|neck)\b|(sar|gardan) ghuma\w*|गर्दन घुमा|सिर घुमा/, ["Turning my head"]],
  [/\b(same|one) (position|posture)\b|ek hi (position|jagah)|एक ही position/, ["Staying in one position for long"]],
  [/\btwist\w*\b|mud(na|ne|ta|ti)\b|मुड़/, ["Twisting"]],
  [/\b(deep breath\w*|breath\w* deep\w*|gehri saans)\b|गहरी साँस|गहरी सांस/, ["Deep breathing"]],
];

/** The exact spot, for each spine place: said in the patient's words. Read only while that spot is being asked. */
const SPOT_WORDS: Record<string, [RegExp, string][]> = {
  Neck: [
    [/\b(hands?|fingers?|below (the |my )?elbow)\b|हाथ की उँगल|कोहनी के नीचे/, "Spreads to the hand, below the elbow"],
    [/\b(arms?|above (the |my )?elbow|upper arm)\b|बाँह|बांह|कोहनी के ऊपर/, "Spreads to the arm, above the elbow"],
    [/\b(head|face)\b|सिर|चेहर/, "Head or face"],
    [/\b(one|left|right) side\b|\bek (taraf|side)\b|एक तरफ़|एक तरफ/, "One side"],
    [/\b(cent(re|er)|middle|beech)\b|बीच/, "Centre of the neck"],
  ],
  "Upper back": [
    [/\b(shoulder blades?|blades)\b/, "Between the shoulder blades"],
    [/\bchest\b|छाती|सीन/, "Spreads to the chest"],
    [/\b(one|left|right) side\b|\bek (taraf|side)\b|एक तरफ़|एक तरफ/, "One side of the spine"],
    [/\b(whole|entire|all over|poor[ai])\b|पूर[ाी]/, "The whole upper back"],
  ],
  "Lower back": [
    [/\bbelow (the |my )?knees?\b|ghutne (ke |se )?neeche|घुटने (के |से )?नीचे/, "Spreads below the knee"],
    [/\b(buttocks?|bum|hips?|kulh[ae])\b|कूल्ह/, "Spreads to the buttock"],
    [/\b(one|left|right) side\b|\bek (taraf|side)\b|एक तरफ़|एक तरफ/, "One side"],
    [/\b(cent(re|er)|middle|whole|entire|all over|beech|poor[ai])\b|बीच|पूर[ाी]/, "Centre, or the whole lower back"],
  ],
};

/** The exact spot said in the same breath as the place: only wordings that cannot be about anything else. */
const SAME_BREATH_SPOT: Record<string, [RegExp, string][]> = {
  Neck: [
    [/\b(down|into|to|till) (my |the )?(hand|fingers)\b|\bbelow (the |my )?elbow\b/, "Spreads to the hand, below the elbow"],
    [/\b(down|into|to|till) (my |the )?(arm|upper arm)\b|\babove (the |my )?elbow\b/, "Spreads to the arm, above the elbow"],
    [/\b(in|at|right in) the (cent(re|er)|middle)\b/, "Centre of the neck"],
    [/\b(on|only) (one|the left|the right|my left|my right) side\b|\bek taraf\b|एक तरफ/, "One side"],
  ],
  "Upper back": [
    [/\bbetween (my |the )?shoulder blades\b/, "Between the shoulder blades"],
    [/\b(the )?(whole|entire) upper back\b/, "The whole upper back"],
  ],
  "Lower back": [
    [/\bbelow (the |my )?knees?\b|ghutne (ke |se )?neeche|घुटने (के |से )?नीचे/, "Spreads below the knee"],
    [/\b(to|into|down to) (my |the )?buttocks?\b/, "Spreads to the buttock"],
    [/\b(in|at|right in) the (cent(re|er)|middle)\b|\b(the )?(whole|entire) lower back\b/, "Centre, or the whole lower back"],
    [/\b(on|only) (one|the left|the right|my left|my right) side\b|\bek taraf\b|एक तरफ/, "One side"],
  ],
};

/** How long, in the words of question 4. "A couple of years" is two. */
const LENGTH = `\\b${NUM}\\s*\\+?\\s*(years?|yrs?|saal|sal|months?|mahine|mahina|weeks?|hafte|hafta|days?|din)\\b(?!\\s*(?:old|a week|per week|ka |ki |hafte mein))|${NUM}\\s*(साल|महीने|महीना|हफ़्ते|हफ्ते|दिन)`;
/** A choice of question 4 said just as it is written, in English or in the patient's own language on the screen. */
const bandSaid = (lower: string, labels: Record<string, string>) => Q4.find((o) => lower.includes(o.toLowerCase()) || (!!labels[o] && lower.normalize("NFC").includes(labels[o]!.toLowerCase().normalize("NFC"))));
interface Length {
  band: string;
  n: number;
  unit: "year" | "month" | "week" | "day";
  /** "More than six years". */
  more: boolean;
}
/** Every length of time in a piece that can be how long it has hurt. "3 days a week" and "52 years old" are not. */
function lengthsIn(c: Piece, asked: boolean): Length[] {
  const l = c.lower.replace(/\b(a )?couple of\b/g, "two");
  const about = /\b(back|ago|since|for|start\w*|began|hurt\w*|pain\w*|troubl\w*|problem|pehle|shuru|dard|se)\b|पहले|शुरू|दर्द|से/.test(l);
  if (!about && !asked) return [];
  const out: Length[] = [];
  for (const m of l.matchAll(new RegExp(LENGTH, "gi"))) {
    const before = l.slice(0, m.index);
    if (/\b(i am|i'm|im|age|aged)\b/.test(before) || /\b(days?|times?|din|(?<!pehli )baar|once|twice)\s*$/.test(before) || /\b(surgery|operation|operated)\b|ऑपरेशन|सर्जरी/.test(l)) continue;
    const n = toNumber(m[1] ?? m[3] ?? "");
    const word = (m[2] ?? m[4] ?? "").toLowerCase();
    const unit = /year|yr|saal|sal|साल/.test(word) ? "year" : /month|mahin|मही/.test(word) ? "month" : /week|haft|हफ़्ते|हफ्ते/.test(word) ? "week" : "day";
    const days = n * { year: 365, month: 30, week: 7, day: 1 }[unit];
    if (!Number.isFinite(days) || days <= 0) continue;
    // "More than a year", "over a year", "ek saal se zyada": longer than the length itself.
    const more = /\b(more than|over|above)\s*$/.test(before) || /^\s*(se (zyada|upar|adhik)|से (ज़्यादा|ज्यादा|ऊपर|अधिक)|plus\b|\+)/.test(l.slice(m.index + m[0].length));
    const d = days + (more ? 0.5 : 0);
    out.push({ band: d < 14 ? Q4[0]! : d <= 42 ? Q4[1]! : d <= 91 ? Q4[2]! : d <= 365 ? Q4[3]! : Q4[4]!, n, unit, more });
  }
  return out;
}

const BETTER_WORSE = {
  same: /\b(the )?same\b|\bno change\b|\bunchanged\b|\bnot changed\b|\b(waisa|vaisa|jaisa) (hi|ka)\b|\bwaise hi\b|वैसा ही|वैसी ही|कोई फ़र्क़ नहीं|कोई फर्क नहीं/,
  worse: /\b(worse|worsen\w*|deteriorat\w*|badh (gaya|gayi|raha|rahi)|badht[ai] (hi )?ja rah[ai]|bigad\w*|zyada ho (gaya|gayi))\b|बढ़ गया|बढ़ गई|बढ़ता (ही )?जा रहा|बिगड़/,
  better: /\b(better|improv\w*|kam ho (gaya|gayi)|sudhar\w*|behtar)\b|कम हो गया|सुधर|बेहतर/,
};
const COMES = /\bcomes? and goes?\b|\bon and off\b|\boff and on\b|\bnow and then\b|\b(aata|aati) (jaata|jaati)\b|\b(sometimes|occasionally|kabhi[- ]kabhi)\b|आता-?\s?जाता|कभी-?\s?कभी/;
const ALWAYS = /\balways( there)?\b|\ball the time\b|\bconstant\w*\b|\bcontinuous\w*\b|\bnever (goes|stops|leaves)\b|\b24 ?(hours|x ?7)\b|\b(har waqt|hamesha|lagatar)\b|हर वक़्त|हर वक्त|हमेशा|लगातार/;

/**
 * TWO ANSWERS WHERE ONLY ONE FITS (approved 24 Dec 2026). "It started three weeks ago, but I first had it two years
 * ago": Kynex does not guess. It shows the two and asks which is closer. Only for the question just asked, and only
 * for how long, better or worse, and comes and goes. Null: the words hold one answer, or none.
 */
export function closer12(input: string, focus: Id12 | undefined, labels: Record<string, string> = {}): [string, string] | null {
  if (focus !== "s4" && focus !== "s8" && focus !== "s9") return null;
  const text = input.trim().slice(0, 1500);
  const pieces = clauses(text).filter((c) => !c.other && !c.unsure);
  if (focus === "s4") {
    // A choice said in its own words ("6 weeks to 3 months") is one answer, though it holds two lengths.
    if (bandSaid(text.toLowerCase(), labels)) return null;
    const bands = new Set(pieces.filter((c) => !c.denied).flatMap((c) => lengthsIn(c, true).map((x) => x.band)));
    const two = Q4.filter((o) => bands.has(o));
    return two.length === 2 ? [two[0]!, two[1]!] : null;
  }
  const has = (re: RegExp) =>
    pieces.some((c) => {
      const m = re.exec(c.lower);
      return !!m && !negated(c.lower, m.index) && (!c.denied || /never/.test(m[0]));
    });
  if (focus === "s8") return has(BETTER_WORSE.better) && has(BETTER_WORSE.worse) && !pieces.some((c) => c.advised || /\b(will|would|should|hope\w*)\b/.test(c.lower)) ? ["Got better", "Got worse"] : null;
  return has(COMES) && has(ALWAYS) ? ["Comes and goes", "Always there"] : null;
}

/** The part of those words that looks back at what was said before. */
const ENDS_LIST = /\b(that['’]?s|that is) (all|it)\b|\b(nothing|no) (else|more)\b|\b(itna|bas|done|finished)\b|\baur (kuch )?nah[i]|इतना ही|बस|और (कुछ )?नहीं/;
/** "That's all", "no, nothing else", "bas itna hi": the patient has nothing to add to the list they gave. */
export const nothingMore = (text: string): boolean =>
  /^\W*((no|nope|nah|none|nothing|that['’]?s (all|it)|that is (all|it)|only (that|this|these|those)|just (that|this|these|those)|i(['’]?m| am) done|done|finished|nahi|nahin|nhi|ji nahi|ji nahin|bas|bus|aur (kuch )?nahi|itna hi|नहीं|जी नहीं|बस|और (कुछ )?नहीं|इतना ही)([\s,.!।]+|$)(else|more|thanks|thank you|ji|hai|kuch|nahi|nahin|aur|itna|hi|no|nothing|that['’]?s|that is|all|it|for now|really|है|कुछ|नहीं|और|इतना|ही|जी)*[\s,.!।]*)+$/i.test(text.trim());

/** Things people name that end in no "-ing": taken as they are when the question asks for them. */
const THINGS = /^(the )?(stairs|stress|tension|cold weather|cold|winter|travel|long drives?|long flights?|rest|massage|yoga|stretches|exercise|high heels|a (bad|soft) (mattress|bed)|housework|gym|cricket|badminton|football|tennis)$/;
/** Words ending in "-ing" that name no movement or habit. */
const NOT_THINGS = /^(nothing|anything|something|everything|morning|evening|feeling|getting|going|doing|being|having|hurting|paining|aching|burning|tingling|increasing|worsening|killing|thinking|trying|saying|starting|becoming|making|helping|coming|happening|swelling|using|taking)\b/;
const LEAD = /^(?:(?:and|also|or|mostly|mainly|even|sometimes|especially|like|maybe|when|whenever|while|after|by|from|with|if|because of|i|i['’]?m|i am|i was|it is|it['’]?s|my|the|a lot of|too much|lots of|aur|phir|jab|mujhe|bhi|और|फिर|जब|मुझे|भी)\s+)+/;
/** What a question about worse, better or the cause was told that its list does not have ("climbing stairs"). */
function thingsIn(l: string): string[] {
  const out: string[] = [];
  for (const part of l.split(/,|;|\.\s|\b(?:and|or|as well as|plus|aur|ya)\b|(?:^|\s)(?:और|या)(?=\s)/)) {
    // "It gets worse when I ...", "... makes it worse": the thing itself is what stands on the other side.
    const p = part
      .replace(/^.*\b(?:worse|better|more|hurts?|pain|pains|painful|helps?|increases?|relief|eases?|started|began)\s+(?=(?:when|whenever|while|with|after|by|from|if)\b)/, "")
      .replace(/\s+(?:(?:also |always |really |usually |only )*(?:makes?|hurts?|helps?|is|are|gives?|eases?|relieves?|increases?|aggravates?|causes?|brings?|too|as well|also|a lot|badly)\b.*)$/, "")
      .replace(/[.!?।\s]+$/, "")
      .trim();
    const hi = /((?:\S+\s+){0,4}\S*(?:ने|ना))(?:\s+(?:से|पर|में)(?=\s|$)|$)/.exec(p) ?? /((?:[a-z]+\s+){0,4}[a-z]+n[ea])\s+(?:se|par|pe|mein|me)\b/.exec(p);
    if (hi) {
      const words = hi[0].replace(LEAD, "").trim();
      if (words.length > 3) out.push(words);
      continue;
    }
    const whenI = /\b(?:when|whenever|while|if) i\s+(?!was\b|am\b|have\b|had\b|feel\b|do\b|did\b|get\b|got\b)[a-z]+(?:\s+[a-z'’-]+){0,4}$/.test(p);
    const words = p.replace(LEAD, "").trim();
    if (words.length < 3 || words.length > 60 || NOT_THINGS.test(words)) continue;
    if (whenI || THINGS.test(words) || /^[a-z]{2,}ing(?:\s+[a-z'’-]+){0,4}$/.test(words)) out.push(words);
  }
  return out;
}

/** What the patient says they can't do, as the thing that hurts: only movements, so "I can't say" is never one. */
const CANT_DO: Record<string, string> = { sit: "sitting", stand: "standing", walk: "walking", bend: "bending", lie: "lying", lay: "lying", sleep: "sleeping", lift: "lifting", carry: "carrying", turn: "turning", twist: "twisting", climb: "climbing", run: "running", squat: "squatting", kneel: "kneeling", drive: "driving", jump: "jumping" };

const MED_WORD = "(?:medicines?|medication|tablets?|pills?|drugs?|dawa\\w*|goli\\w*|दवा\\w*|गोली\\w*)";
const END = "(?=$|[\\s,.!?।])";

/**
 * What these words answer among the 12. `focus` is the question Kynex has just asked, so a short reply is taken as
 * its answer. `labels` are that question's choices as the patient sees them (the Hindi wording).
 */
export function understand12(input: string, lang: Lang, answers: Answers12, focus?: Id12, labels: Record<string, string> = {}): Found12[] {
  const text = input.trim().slice(0, 1500);
  const qs = twelveFor(answers);
  const byId = new Map(qs.map((q) => [q.id, q]));
  const found = new Map<Id12, Found12>();
  const en = lang === "en";
  const hurts: Hurt[] = Array.isArray(answers.s1) ? (answers.s1 as Hurt[]).map((h) => ({ ...h })) : [];
  /** The part of question 1 Kynex is asking for right now: the first place that still lacks its spot, or its level. */
  const pending = (): { place: string; part: "spot" | "level" } | null => {
    for (const h of hurts) {
      if ((SPINE as readonly string[]).includes(h.place) && !h.spot) return { place: h.place, part: "spot" };
      if (!h.level) return { place: h.place, part: "level" };
    }
    return null;
  };
  const asked = focus === "s1" ? pending() : null;
  let touched1 = false;

  const put = (id: Id12, value: unknown, words: string, display = "") => {
    if (!found.has(id)) found.set(id, { id, value, words, text: display });
  };
  const putTo = (id: Id12, options: (string | undefined)[], words: string) => {
    const q = byId.get(id);
    const add = options.filter((o): o is string => !!o && !!q && q.options.includes(o));
    if (!add.length) return;
    const have = found.get(id);
    const list = Array.isArray(have?.value) ? [...(have!.value as unknown[])] : [];
    for (const o of add) if (!list.includes(o)) list.push(o);
    found.set(id, { id, value: list, words: have?.words || words, text: "" });
  };

  for (const c of clauses(text)) {
    const l = c.lower;
    // THE DOORS, as in understand.ts. Every rule below files through one of them.
    const clean = !c.denied && !c.other && !c.unsure;
    const own = !c.other && !c.unsure;
    /** Says yes to something: only from a piece with no denial, about the patient, said plainly. */
    const set: typeof put = (...a) => void (clean && put(...a));
    const addTo: typeof putTo = (...a) => void (clean && putTo(...a));
    /** What a denial itself answers ("I take no medicines"): only from a piece that holds the denial. */
    const setNo: typeof put = (...a) => void (own && c.denied && !c.tangled && put(...a));
    /** A choice whose own words hold the "not" ("I can't do my regular activities", "it never goes away"). */
    const setAny: typeof put = (...a) => void (own && !c.tangled && put(...a));
    /** A length of time: not from a denial, not about somebody else. */
    const setNum: typeof put = (...a) => void (!c.denied && !c.other && put(...a));

    // Question 1. Where it hurts: only while question 1 is still being answered, so "bending hurts my knee" said
    // later does not add a place. A bare "back" is left alone ("6 years back" means "ago").
    if (clean && !asked && (focus === "s1" || hurts.length === 0)) {
      for (const [re, area] of AREA_WORDS) {
        const m = re.exec(l);
        const place = PLACE_OF[area];
        if (!m || !place) continue;
        // The shoulder blades are part of the upper back, not the shoulder joint.
        if (place === "Shoulder" && /^\s*blades?\b/.test(l.slice(m.index + m[0].length))) continue;
        const fine = /^\s*(is|are|feels?|seems?)?\s*(fine|ok|okay|good|alright|all right|normal|theek|thik)\b|^\s*ठीक/.test(l.slice(m.index + m[0].length));
        if (!fine && !negated(l, m.index) && !hurts.some((h) => h.place === place)) {
          hurts.push({ place });
          touched1 = true;
        }
      }
    }
    // The exact spot and the level, only for the place Kynex has just asked about.
    if (asked && own && !c.tangled) {
      const h = hurts.find((x) => x.place === asked.place)!;
      if (asked.part === "spot" && clean) {
        const hit = (SPOT_WORDS[asked.place] ?? []).find(([re]) => {
          const m = re.exec(l);
          return m && !negated(l, m.index);
        });
        if (hit) {
          h.spot = hit[1];
          touched1 = true;
        }
      }
      if (asked.part === "level" && !h.level) {
        const level = levelIn(c);
        if (level) {
          h.level = level;
          touched1 = true;
        }
      }
    }

    // Question 4. How long. "3 days a week" (exercise) and "52 years old" (age) are not this.
    {
      const exact = focus === "s4" ? bandSaid(l, labels) : undefined;
      const [first] = lengthsIn(c, focus === "s4");
      if (exact) setNum("s4", exact, c.text);
      else if (first) {
        const { n, unit, more } = first;
        const word = en ? `${unit}${n === 1 ? "" : "s"}` : { year: "साल", month: "महीने", week: "हफ़्ते", day: "दिन" }[unit];
        setNum("s4", first.band, c.text, more ? (en ? `more than ${n} ${word}` : `${n} ${word} से ज़्यादा`) : `${n} ${word}`);
      } else if (/\b(for|since) (many |several |so many )?years\b|\bsaalon se\b|सालों से/.test(l)) setNum("s4", "More than a year", c.text);
    }

    // Questions 5 and 6. What makes it worse, and what makes it better.
    // "The numbness starts to feel a lot once I'm standing for too long": what brings it on now, not how it began.
    const bringsOn = /\b(starts?|begins?|comes? on|acts? up|gets? bad|(feel|feels|feeling) (it )?(a lot|more))\b.{0,30}\b(when|whenever|once|if|after|while)\b/.test(l);
    const worseTalk = bringsOn || /worse|more pain|pain(s)? (a lot )?more|hurts?|painful|aggravat|increas|flares?|badh\w*|zyada|बढ़|ज़्यादा|ज्यादा/.test(l);
    const easeTalk = /\b(helps?|better|relief|eases?|relieves?|comfortable|aaram|theek (lagta|lagti|rehta|rehti|ho jata|ho jati))\b|आराम|ठीक (लगता|रहता)/.test(l);
    const movesIn = (part: string) =>
      MOVE_WORDS.filter(([re]) => {
        const m = re.exec(part);
        return m && !negated(part, m.index);
      }).flatMap(([, options]) => options);
    const moves = movesIn(l);
    // "It started when I was lifting" is how it began, not what makes it worse.
    const startTalk = !bringsOn && /\b(start\w*|began|begin|first time|happen\w*|when i (was|bent|lifted|fell)|i was (lifting|bending|carrying|picking)|(i|maine) (lifted|bent|fell|slipped|picked up)|while (lifting|bending)|pulled|strain\w*|crank\w*|shuru|tab se)\b|शुरू|हुआ था/.test(l);
    if (moves.length && !(startTalk && focus !== "s5" && focus !== "s6")) {
      if (worseTalk && easeTalk) {
        // "Sitting makes it worse, walking makes it better": each half goes to its own question.
        let waiting: string[] = [];
        for (const part of l.split(/,|;|\b(?:and|aur|but|while|whereas|lekin|par|magar)\b/)) {
          const w = /worse|more pain|hurts?|painful|aggravat|increas|flares?|badh\w*|zyada|बढ़|ज़्यादा|ज्यादा/.test(part);
          const b = /\b(helps?|better|relief|eases?|relieves?|comfortable|aaram|theek (lagta|lagti|rehta|rehti))\b|आराम|ठीक (लगता|रहता)/.test(part);
          waiting = [...waiting, ...movesIn(part)];
          if (w === b) continue; // "sitting and bending make it worse": the first half waits for the second to say which
          addTo(w ? "s5" : "s6", waiting, c.text);
          waiting = [];
        }
      } else {
        const to: Id12 | null = worseTalk ? "s5" : easeTalk ? "s6" : focus === "s5" || focus === "s6" ? focus : null;
        if (to) addTo(to, moves, c.text);
      }
    }
    // Something its list does not have ("climbing stairs"), only as the answer to the question just asked.
    if ((focus === "s5" || focus === "s6" || focus === "s7") && clean && !c.ceased && !c.advised && !(focus === "s5" && easeTalk && !worseTalk) && !(focus === "s6" && worseTalk && !easeTalk) && !(worseTalk && easeTalk)) {
      for (const thing of thingsIn(l)) {
        // On the list already, or a known movement this patient's list does have.
        const known = movesIn(thing);
        if (focus === "s7" ? /\b(lift\w*|bend\w*|bent|f[ae]ll\w*|slipp\w*|accident|weights?|picking)\b|उठा|झुक|गिर|\b(uthat?n\w*|jhukn\w*|girn\w*)\b/.test(thing) : known.some((o) => byId.get(focus)!.options.includes(o))) continue;
        const said = thing.charAt(0).toUpperCase() + thing.slice(1);
        const have = found.get(focus);
        const list: unknown[] = Array.isArray(have?.value) ? [...(have!.value as unknown[])] : [];
        found.set(focus, { id: focus, value: addOwn(list, said), words: have?.words || c.text, text: "" });
      }
    }
    // "I can't lie on my stomach", said to "What makes it worse?": the "can't" is the answer itself.
    if (focus === "s5" && own && !c.tangled && !c.ceased && !c.advised) {
      const m = /\b(?:can['’]?t|cannot|can not|unable to|not able to) (?:even |really )?([a-z]+)\b([^,.;]*)/.exec(l);
      const doing = m && CANT_DO[m[1]!];
      if (m && doing) {
        const rest = m[2]!.replace(/\s+(?:as well|also|too|either|at all|properly|anymore|any more|now)\b.*$/, "").trim();
        const move = `${doing}${rest ? ` ${rest}` : ""}`;
        // "On my stomach" is more than "Lying down", so it is kept in the patient's own words.
        const listed = /^(on|down on) my\b/.test(rest) ? [] : movesIn(move).filter((o) => byId.get("s5")!.options.includes(o));
        const have = found.get("s5");
        const list: unknown[] = Array.isArray(have?.value) ? [...(have!.value as unknown[])] : [];
        const said = move.charAt(0).toUpperCase() + move.slice(1);
        const value = listed.length ? [...list, ...listed.filter((o) => !list.includes(o))] : move.length <= 60 ? addOwn(list, said) : list;
        if (value.length) found.set("s5", { id: "s5", value, words: have?.words || c.text, text: "" });
      }
    }
    if (/\b(nothing|no particular thing|nothing (in particular|special|specific))\b.{0,30}\b(makes? it worse|worse|aggravat\w*|increases?)\b|kuch (bhi |khaas )?nahi.{0,12}(badh|zyada)/.test(l)) setNo("s5", [NONE], c.text);
    if (/\b(nothing|no position|no posture)\b.{0,30}\b(helps?|eases?|relieves?|makes? it better|better|relief)\b|\b(kuch (bhi )?|kisi se )(aaram )?nahi.{0,12}(aaram|theek|kam)|\bkuch bhi karo\b.{0,10}aaram nahi|कुछ भी आराम नहीं|किसी से आराम नहीं/.test(l)) setNo("s6", [NONE], c.text);

    // Question 7. What brought it on the first time.
    if (startTalk || focus === "s7") {
      const lifted = /\b(lift\w*|picked? up|weights?|gym|uthat\w*|uthay[aie]|uthai|uthate)\b|उठा/.exec(l);
      const bent = /\b(bend\w*|bent|jhuk\w*)\b|झुक/.exec(l);
      const fell = /\b(fall|fell|fallen|slipp\w*|accident|gir\w*)\b|गिर|एक्सीडेंट/.exec(l);
      if (lifted && !negated(l, lifted.index)) addTo("s7", ["Lifting"], c.text);
      if (bent && !negated(l, bent.index)) addTo("s7", ["Bending"], c.text);
      if (fell && !negated(l, fell.index)) addTo("s7", ["A fall or an accident"], c.text);
      if (focus === "s7" && !lifted && !bent && !fell && /\b(by itself|on its own|slowly|gradual\w*|no reason|for no reason|nothing (in particular|special)|apne aap|dheere)\b|अपने आप|धीरे/.test(l)) setAny("s7", [NONE], c.text);
    }

    // Question 8. Better or worse since it started. "Sitting makes it worse" is question 5, so this needs the patient
    // to be speaking of how it has gone over time, or to be answering this very question.
    const trendTalk = /\b(has|have|is|it['’]?s|its|been)\s+(got|gotten|been getting|become|becoming|getting|kept getting|only got|slowly|steadily|gradually|much|a lot)\b|\bgetting (worse|better)\b|\bover (the )?(years|months|weeks|time)\b|\bsince (it|then|that)\b|din ba din|pehle se|shuru se|ab tak|पहले से|दिन ब दिन/.test(l);
    // "The doctor said it will get better" is a hope, not what has happened.
    const hoped = c.advised || /\b(will|would|should|hope\w*|going to|ho ja[ya]ega|ho ja[ya]egi|hoga|hogi)\b|हो जाएगा|होगा/.test(l);
    if ((focus === "s8" || trendTalk) && !moves.length && !hoped) {
      const same = BETTER_WORSE.same.exec(l);
      const worse = BETTER_WORSE.worse.exec(l);
      const better = BETTER_WORSE.better.exec(l);
      // "No change" holds its own "no"; "not better" and "not worse" say neither, so Kynex asks.
      if (same && !better && !worse) setAny("s8", "Stayed the same", c.text);
      else if (worse && !better && !negated(l, worse.index)) set("s8", "Got worse", c.text);
      else if (better && !worse && !negated(l, better.index)) set("s8", "Got better", c.text);
    }

    // Question 9. Comes and goes, or always there.
    {
      const goes = /\bcomes? and goes?\b|\bon and off\b|\boff and on\b|\bnow and then\b|\b(aata|aati) (jaata|jaati)\b|आता-?\s?जाता/.exec(l) ?? (focus === "s9" ? /\b(sometimes|occasionally|kabhi[- ]kabhi)\b|कभी-?\s?कभी/.exec(l) : null);
      const always = /\balways there\b|\ball the time\b|\bconstant\w*\b|\bcontinuous\w*\b|\bnever (goes|stops|leaves)\b|\b24 ?(hours|x ?7)\b|\b(har waqt|hamesha|lagatar)\b|हर वक़्त|हर वक्त|हमेशा|लगातार/.exec(l) ?? (focus === "s9" ? /\b(always|stays)\b/.exec(l) : null);
      const ofPain = focus === "s9" || /\b(pain|it|dard|hurts?)\b|दर्द/.test(l);
      if (ofPain && goes && !always && !negated(l, goes.index)) set("s9", "Comes and goes", c.text);
      // "It never goes away" holds its own "never". "It is not constant" is a denial and files nothing.
      // In Hindi the "not" follows the word ("hamesha nahi rehta"), so from a denial only "never goes away" counts.
      else if (ofPain && always && !goes && !negated(l, always.index) && (!c.denied || /\bnever (goes|stops|leaves)\b/.test(always[0]))) setAny("s9", "Always there", c.text);
    }

    // Question 10. Medicines taken at present. "I tried painkillers" is the past, and "the doctor prescribed" is not
    // the same as taking them, so neither is filed.
    {
      const now = focus === "s10" || /\b(take|taking|am on|i['’]?m on|on (heart|bp|pain|thyroid|sugar)|leta|leti|le raha|le rahi|khata|khati|kha raha|kha rahi)\b|लेता|लेती|ले रहा|ले रही/.test(l);
      const past = /\b(tried|took|used to|earlier|before|previously|pehle)\b|पहले/.test(l) || c.ceased || c.advised;
      if (now && !past) {
        const pain = /\bpain ?killers?\b|\bpain (tablets?|medicines?|pills?)\b|\bdard ki (dawa\w*|goli\w*)\b|दर्द की (दवा|गोली)/.exec(l);
        const heart = new RegExp(`\\b(heart|cardiac|dil ki|dil ke)\\b.{0,12}${MED_WORD}|${MED_WORD}.{0,16}\\b(heart|dil)\\b|दिल की दवा`).exec(l);
        const mood = /\banti-?depress\w*\b|\bdepression\b.{0,14}(medicines?|tablets?|pills?|dawa\w*|goli\w*)|डिप्रेशन की दवा/.exec(l);
        const other = new RegExp(`\\b(bp|blood pressure|sugar|diabet\\w*|thyroid|cholesterol|asthma|acidity|vitamin\\w*|calcium)\\b.{0,14}${MED_WORD}|${MED_WORD}.{0,10}\\bfor (my )?(bp|blood pressure|sugar|diabet\\w*|thyroid|cholesterol|asthma)\\b|\\bother medicines?\\b|\\binsulin\\b|बीपी की दवा|शुगर की दवा|थायरॉइड की दवा`).exec(l);
        if (pain && !negated(l, pain.index)) addTo("s10", ["Painkillers"], c.text);
        if (heart && !negated(l, heart.index)) addTo("s10", ["Heart medicines"], c.text);
        if (mood && !negated(l, mood.index)) addTo("s10", ["Antidepressants"], c.text);
        if (other && !negated(l, other.index)) addTo("s10", ["Other medicines"], c.text);
      }
      if (new RegExp(`\\b(no|not (on|taking) any|don['’]?t take any|do not take any|not on)\\s+${MED_WORD}|\\bkoi ${MED_WORD} nahi|\\bkuch (bhi )?nahi (leta|leti|le raha|le rahi|khata|khati)\\b|कोई दवा नहीं`).test(l)) setNo("s10", [NO_MEDICINE], c.text);
    }

    // Question 11. Surgery in the last year: only as the answer to this very question, because it is the year that counts.
    {
      // "No surgery", "never had any operation": never having had one answers the last year too, whenever it is said.
      const op0 = /\b(surgery|surgeries|operation|operated)\b|ऑपरेशन|सर्जरी/.exec(l);
      if (op0 && c.denied && !c.advised && (negated(l, op0.index) || /^[^,.;]{0,12}\b(nahi|nahin)\b|^[^,.;]{0,12}नहीं/.test(l.slice(op0.index + op0[0].length)))) setNo("s11", "No surgery", c.text);
    }
    if (focus === "s11") {
      const op = /\b(surgery|surgeries|operation|operated)\b|ऑपरेशन|सर्जरी/.exec(l);
      // "Six months back" means ago: the back counts only where it is what was operated on.
      const spine = /\b(spine|spinal|disc|lumbar|cervical|kamar|gardan|reedh)\b|\b(back|neck) (surgery|surgeries|operation)\b|\b(surgery|operation|operated)( done)? (on|of|in|for) (my |the )?(lower |upper )?(back|neck)\b|रीढ़|कमर|गर्दन/.test(l);
      // Longer ago than the question asks about: nothing is filed, and Kynex asks about the last year.
      const longAgo = new RegExp(`\\b(${NUM}|many|some|few|several) (years?|saal|sal) (ago|back|before|pehle)\\b|\\byears (ago|back)\\b|\\b(long|a long time) (ago|back)\\b|साल पहले`, "i").test(l) || (/\b(\d{2}) months? (ago|back)\b/.exec(l)?.[1] ?? "0") > "12";
      if (longAgo) {
        /* asked again */
      } else if (op && c.denied) setNo("s11", "No surgery", c.text);
      else if (op && !c.advised && !negated(l, op.index)) {
        const which = spine ? "Spine surgery" : /\b(knee|hip|shoulder|heart|eye|cataract|stomach|appendix|gall ?bladder|hernia|c-?section|caesarean|other|another|different)\b|घुटन|आँख|पेट/.test(l) ? "Other surgery" : "";
        if (which) set("s11", which, c.text);
      }
    }

    // Question 12. Diagnoses the patient has been given.
    if (focus === "s12" || /\b(have|has|had|got|am|i['’]m|suffer\w*|patient|diagnos\w*|hai|hain)\b|है/.test(l)) {
      const hits: [RegExpExecArray | null, string][] = [
        [/\b(diabet\w*|sugar)\b|शुगर|डायबिटी/.exec(l), "Diabetes"],
        [/\bthyroid\b|थायरॉ/.exec(l), "Thyroid"],
        [/\bcancer\b|कैंसर/.exec(l), "Cancer"],
        [/\b(stroke|paralysis|lakwa)\b|स्ट्रोक|लकवा/.exec(l), "Stroke"],
        [/\bsevere osteoporosis\b|गंभीर ऑस्टियोपोरोसिस/.exec(l), "Severe osteoporosis"],
      ];
      for (const [m, option] of hits) if (m && !negated(l, m.index)) addTo("s12", [option], c.text);
    }
  }

  // "My lower back, right in the centre, I can't do my regular activities": when one place is named and the same words
  // also give its exact spot or how bad it is, those are taken too, so Kynex does not ask for what it was just told.
  // Only the plain, unmistakable wordings count here; anything less clear is asked.
  const fresh = focus === "s1" && !asked && touched1 ? hurts.filter((h) => !h.level && !h.spot) : [];
  if (fresh.length === 1 && hurts.length === 1) {
    const h = fresh[0]!;
    for (const c of clauses(text)) {
      if (c.other || c.unsure || c.tangled) continue;
      const l = c.lower;
      if (!h.spot && !c.denied && SAME_BREATH_SPOT[h.place]) {
        const hit = SAME_BREATH_SPOT[h.place]!.find(([re]) => {
          const m = re.exec(l);
          return m && !negated(l, m.index);
        });
        if (hit) h.spot = hit[1];
      }
      if (!h.level) {
        const level = levelIn(c);
        // "A little" and "low" are too loose to take unasked ("lower back", "I sleep a little").
        if (level && (level !== LEVELS[0] || /\b(some|slight|mild) discomfort\b|थोड़ी तकलीफ़/.test(l))) h.level = level;
      }
    }
  }
  if (touched1) found.set("s1", { id: "s1", value: hurts, words: text.slice(0, 160), text: "" });

  // The question being asked right now: a short answer in the words of a choice is its answer. Never a safety question.
  // Words that are only advised, in the past, about somebody else or unsure can still say "none", never a yes.
  const hedged = clauses(text).some((c) => c.advised || c.ceased || c.other || c.unsure) || /\b(used to|tried|took|earlier|previously|pehle|will|would|should|years? (ago|back)|saal pehle)\b|पहले/.test(text.toLowerCase());
  const q = focus ? byId.get(focus) : undefined;
  if (q && !q.safety && !found.has(q.id)) {
    const lower = text.toLowerCase();
    if (q.id === "s1") {
      if (!asked && !hedged) {
        const named = directAnswer({ ...asQuestion(q), answerType: "Multiple choice" }, lower, labels);
        const places = Array.isArray(named) ? (named as string[]).filter((p) => PLACES.includes(p) && !hurts.some((h) => h.place === p)) : [];
        if (places.length) found.set("s1", { id: "s1", value: [...hurts, ...places.map((place) => ({ place }))], words: text.slice(0, 160), text: "" });
      } else if (asked?.part === "spot" && !hedged) {
        const spot = directAnswer({ ...asQuestion(q), options: SPOTS[asked.place as keyof typeof SPOTS] ?? [] }, lower, labels);
        if (typeof spot === "string") found.set("s1", { id: "s1", value: hurts.map((h) => (h.place === asked.place ? { ...h, spot } : h)), words: text.slice(0, 160), text: "" });
      }
    } else {
      let direct = directAnswer(asQuestion(q), lower, labels);
      // "No" to the medicines question is its own "none" choice, which does not start with the word "no".
      if (direct === undefined && q.id === "s10" && /^\W*(no|nope|nah|none|nothing|nahi|nahin|ji nahi|ji nahin|कोई नहीं|जी नहीं|नहीं)(\W+(thanks|thank you|ji|sir|madam))?\W*$/i.test(lower)) direct = [NO_MEDICINE];
      // "None of these" is never mixed with another choice.
      // "Nothing", "bilkul nahi", "inme se kuch nahi": the choice that means none, where the question has one.
      if (direct === undefined && /^\W*(nothing|none|nothing like that|nothing at all|not at all|bilkul nahi|bilkul nahin|kuch nahi|kuch bhi nahi|koi nahi|inme se (kuch|koi) (bhi )?nahi|कुछ नहीं|बिल्कुल नहीं|इनमें से (कुछ|कोई) नहीं)\W*$/i.test(lower)) {
        const no = q.none ?? q.options.find((o) => /^no\b/i.test(o));
        if (no) direct = q.kind === "many" ? [no] : no;
      }
      if (Array.isArray(direct) && q.none && direct.includes(q.none) && direct.length > 1) direct = undefined;
      const saysNo = (v: unknown) => typeof v === "string" && (v === q.none || /^(no|none)\b/i.test(v));
      // "No, that is all" ends the list before this question. Said late, it is not a "none" to the one now on the screen.
      if (ENDS_LIST.test(lower) && nothingMore(lower) && (Array.isArray(direct) ? direct.every(saysNo) : saysNo(direct))) direct = undefined;
      if (hedged && direct !== undefined && !(Array.isArray(direct) ? direct.every(saysNo) : saysNo(direct))) direct = undefined;
      if (direct !== undefined) found.set(q.id, { id: q.id, value: direct, words: text.slice(0, 160), text: "" });
    }
  }

  return [...found.values()].filter((f) => f.value !== undefined && !(Array.isArray(f.value) && f.value.length === 0) && !byId.get(f.id)?.safety);
}

/**
 * The level of question 1 in the patient's words. Two of the four choices hold a "can't" of their own, so they are
 * read by their own words; a "not" in front of them ("I am not in bed") turns them away.
 */
function levelIn(c: Piece): string | undefined {
  const l = c.lower;
  if (c.other || c.unsure || c.tangled) return undefined;
  const hit = (re: RegExp) => {
    const m = re.exec(l);
    return !!m && !negated(l, m.index);
  };
  // In Hindi the "not" follows ("bistar pe nahi hoon").
  const notAfter = (re: RegExp) => {
    const m = re.exec(l);
    return !!m && /^[^,.;]{0,10}\b(nahi|nahin)\b|^[^,.;]{0,10}नहीं/.test(l.slice(m.index + m[0].length));
  };
  const bed = /\b(in bed|bed ?ridden|bistar (par|pe|mein))\b|बिस्तर (पर|में)/;
  if ((hit(bed) && !notAfter(bed)) || hit(new RegExp(`\\b(can['’]?t|cannot|can not) (even )?(move|get up|stand up)${END}`)) || /हिला नहीं जाता|हिल नहीं (सकत|पात)/.test(l)) return LEVELS[3];
  if (hit(/\b(can['’]?t|cannot|can not|unable to) (do|manage|carry out) (my |any |the )?(regular|daily|normal|usual|routine|everyday|day[- ]to[- ]day)\b/) || hit(/\b(can['’]?t|cannot|can not|unable to) (work|go to work)\b/) || /रोज़ (के|का) काम नहीं|रोज (के|का) काम नहीं|\broz (ke|ka) kaam nahi\b/.test(l)) return LEVELS[2];
  if (c.denied) return undefined;
  if (hit(/\b(some|a few|few|certain|many) (things|activities|tasks)\b.{0,24}\b(hard|difficult|tough|mushkil)\b/) || hit(/\b(hard|difficult|tough) to do (some|a few|certain|many) (things|activities)\b/) || /कुछ काम (करने में )?मुश्किल|kuch (kaam|cheezein)( karne)?( mein| me)? mushkil/.test(l)) return LEVELS[1];
  if (hit(/\b(low|mild|slight|little|some discomfort|discomfort|manageable|halka|thoda)\b|हल्का|थोड़ी तकलीफ़|थोड़ी तकलीफ/)) return LEVELS[0];
  return undefined;
}

/**
 * "Does standing make it worse, or better?": which one, from the patient's own words. "Worse at first, then better" is
 * both. Null: not clear, so it is asked again.
 */
export function readClash(input: string): ClashAnswer | null {
  const pieces = clauses(input.trim().slice(0, 400)).filter((c) => !c.other && !c.unsure);
  const said = (re: RegExp) =>
    pieces.some((c) => {
      const m = re.exec(c.lower);
      return !!m && !negated(c.lower, m.index);
    });
  if (said(/\b(both|dono)\b|दोनों/)) return "both";
  const worse = said(/\b(worse|worsens?|increases?|more pain|hurts?|badh\w*)\b|बढ़/);
  const better = said(/\b(better|helps?|relief|relieves?|eases?|aaram)\b|आराम/);
  return worse && better ? "both" : worse ? "worse" : better ? "better" : null;
}

/** One short line that shows the words were understood. It never grades or describes the pain. */
export function ack12(found: Found12[], nothingHelped: boolean, lang: Lang, anything = found.length > 0 || nothingHelped): string {
  const en = lang === "en";
  if (!anything) return en ? "I did not catch that. Could you say it another way, or answer on the screen?" : "मैं समझ नहीं पाया। एक बार और बताइए, या स्क्रीन पर जवाब दीजिए।";
  const since = found.find((f) => f.id === "s4")?.text ?? "";
  const long = /year|साल/.test(since);
  const capital = since.charAt(0).toUpperCase() + since.slice(1);
  if (long && nothingHelped) return en ? `${capital} is a long time, and I'm sorry nothing has helped yet.` : `${since} काफ़ी लंबा time है, और अफ़सोस है कि अभी तक आराम नहीं मिला।`;
  if (long) return en ? `${capital} is a long time to live with this.` : `${since} काफ़ी लंबा time है।`;
  if (nothingHelped) return en ? "I'm sorry nothing has helped yet." : "अफ़सोस है कि अभी तक आराम नहीं मिला।";
  return en ? "Thank you, that helps." : "शुक्रिया, इससे मदद मिलेगी।";
}

/**
 * What may be saved from what was understood: each value is checked against its question, a tick-all answer adds to
 * what is there ("None" on its own replaces it), and nothing is ever kept for a safety question.
 */
export function apply12(found: Found12[], answers: Answers12): { id: Id12; q: Q12; value: unknown; words: string; text: string }[] {
  const next: Answers12 = { ...answers };
  const out: { id: Id12; q: Q12; value: unknown; words: string; text: string }[] = [];
  // Question 1 first: questions 3 and 5 take their choices from it.
  for (const f of [...found].sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)))) {
    const q = twelveFor(next).find((x) => x.id === f.id);
    if (!q || q.safety) continue;
    let value = f.value;
    if (q.kind === "many" && Array.isArray(value)) {
      const valid = (v: unknown) => (typeof v === "string" ? q.options.includes(v) : q.other && isOwn(v));
      const now = (value as unknown[]).filter(valid);
      const before = Array.isArray(next[q.id]) ? (next[q.id] as unknown[]).filter(valid) : [];
      const none = q.none !== null && now.includes(q.none);
      if (none && now.length === 1) value = [q.none];
      else {
        const all = [...before, ...now].filter((v) => v !== q.none);
        value = all.filter(isOwn).reduce<unknown[]>((list, v) => addOwn(list, v.other), [...new Set(all.filter((v) => !isOwn(v)))]);
      }
    }
    const checked = check12(q, value, true);
    if (!checked.ok) continue;
    next[q.id] = checked.value;
    out.push({ id: q.id, q, value: checked.value, words: f.words.slice(0, 200), text: f.text.slice(0, 120) });
  }
  return out;
}

/** The patient's own words are one answer: a second thing joins the first ("Climbing stairs, driving"). */
function addOwn(list: unknown[], words: string): unknown[] {
  const had = list.find(isOwn)?.other ?? "";
  if (had.toLowerCase().split(", ").includes(words.toLowerCase())) return list;
  const joined = had ? `${had}, ${words.charAt(0).toLowerCase()}${words.slice(1)}` : words;
  return joined.length > OWN_MAX ? list : [...list.filter((v) => !isOwn(v)), { other: joined }];
}

export { DENIAL };
