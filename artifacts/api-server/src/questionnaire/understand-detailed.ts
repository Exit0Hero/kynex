/**
 * The detailed assessment, answered by talking (approved 26 Dec 2026): what the patient's own words answer among the
 * 22, by plain rules that run on the Kynex server only. No AI service reads these words.
 *
 * The same doors as understand.ts and understand12.ts: the words are split into short pieces, and a piece that holds a
 * "no", is about somebody else or is unsure can never file a choice that says yes to something. When the words are not
 * clear nothing is saved, and Kynex asks. THE SAFETY QUESTION (d15) IS NEVER FILLED FROM HERE.
 */
import { checkD, isOwn, OWN_MAX, WRITE_OWN, type DQ, type IdD } from "./detailed.ts";
import type { Answers, Question } from "./logic.ts";
import { clauses, DENIAL, directAnswer, negated, plain, toNumber, type Piece } from "./understand.ts";

export interface FoundD {
  id: IdD;
  value: unknown;
  /** The patient's own words it was taken from. */
  words: string;
}

const MORE_NUMBERS: Record<string, number> = {
  zero: 0, thirty: 30, forty: 40, "forty five": 45, "forty-five": 45, fifty: 50, sixty: 60, ninety: 90,
  bees: 20, tees: 30, chalis: 40, pandrah: 15, saath: 60, "पंद्रह": 15, "बीस": 20, "तीस": 30, "चालीस": 40, "पैंतालीस": 45, "साठ": 60,
};
const WORDS = "one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|ek|teen|char|chaar|paanch|panch|chhe|saat|aath|nau|das|एक|दो|तीन|चार|पाँच|पांच|छह|सात|आठ|नौ|दस";
const N = `(\\d{1,3}|${Object.keys(MORE_NUMBERS).sort((a, b) => b.length - a.length).join("|")}|${WORDS})`;
const num = (s: string) => MORE_NUMBERS[s.toLowerCase()] ?? toNumber(s);
const EDGE = "(?:^|[\\s,.(])";

/** A length of time in minutes: "about twenty minutes", "10 to 15 min" (the longer end), "half an hour", "2 hours". */
export function minutesIn(l: string): number | null {
  if (/\bhalf (an |a )?hour\b|\baadh[ae] ghant[ae]\b|आधे घंटे|आधा घंटा/.test(l)) return 30;
  const m = new RegExp(`${EDGE}(?:${N}\\s*(?:to|-|or|se)\\s*)?${N}\\s*(minutes?|mins?|hours?|hrs?|ghant[ae]|minute|मिनट|घंटे|घंटा)`, "i").exec(l);
  if (m) {
    const n = num(m[2]!);
    return Number.isFinite(n) ? n * (/hour|hr|ghant|घंट/i.test(m[3]!) ? 60 : 1) : null;
  }
  if (/\ban hour\b/.test(l)) return 60;
  if (/\b(a )?couple of hours\b/.test(l)) return 120;
  return null;
}

/** A number with one of these after it counts time or turns, never pain: "ten minutes", "do baar", "छह बजे". */
const UNIT = "(?:min|hour|hr|day|week|month|year|time|am\\b|pm\\b|o['’]?clock|ghant|din|hafte|hafta|mahin|saal|sal\\b|baar|baje|मिनट|घंट|दिन|हफ़्त|हफ्त|महीन|साल|बार|बजे)";
const COUNTS = new RegExp(`${EDGE}${N}\\s*(?:(?:to|or|se|से|या|-)\\s*${N}\\s*)?${UNIT}`, "i");
/** Which of the two pain numbers the words are about. */
const AT_REST = "(?:at rest|when i(?:'m| am)? rest(?:ing)?|while resting|(?:aaram|aram|rest) (?:karte|karne|mein|me|ke)|(?:आराम|रेस्ट) (?:में|करते|करने|के))";
const AT_WORST = "(?:at (?:its|the) worst|(?:the )?worst (?:is|it is|it gets to)|(?:sabse|zyada se) (?:zyada|zyaada|jyada)|सबसे (?:ज़्यादा|ज्यादा|बुरा|तेज़|तेज)|ज़्यादा से ज़्यादा|ज्यादा से ज्यादा)";
const SETTLES = /\b(settle\w*|goes away|calms? down|eases?|better|theek ho|thik ho|kam ho|chala jata)\b|ठीक हो|कम हो|चला जाता|आराम आ|आराम मिल/;
const STARTS = /\b(start\w*|begins?|comes on|shuru)\b|शुरू/;
const STIFF = /\bstiff\w*|\bakd\w*|\bjakd\w*|जकड़|अकड़/;
const settleIn = (mins: number) => (mins <= 5 ? "Within 5 minutes" : mins <= 30 ? "5 to 30 minutes" : mins <= 120 ? "30 minutes to 2 hours" : "Longer");
const startIn = (mins: number) => (mins <= 5 ? "Within 5 minutes" : mins <= 30 ? "5 to 30 minutes" : "After more than 30 minutes");

/** Only "no", "none", "nothing", "nahi" and the like, with at most a polite word. */
const NO_WORDS = "no|nope|nah|none|nothing|not at all|none of (?:these|them|those)|nothing like that|nothing else|nahi|nahin|bilkul nahi|kuch nahi|kuch bhi nahi|koi nahi|aisa kuch nahi|inme se (?:kuch|koi) (?:bhi )?nahi|नहीं|कोई नहीं|कुछ नहीं|कुछ भी नहीं|ऐसा कुछ नहीं|बिल्कुल नहीं|इनमें से (?:कुछ|कोई) नहीं";
const BARE_NO = new RegExp(`^\\W*(?:ji |जी )?(?:${NO_WORDS})(?:[\\s,.।]+(?:${NO_WORDS}|thanks|thank you|ji|जी|sir|madam))*[\\s,.!।]*$`, "i");
/** Words that are not an answer: a question back, a wish to skip, a plain yes. */
const NOT_AN_ANSWER = /[?？]|^\W*(what|why|how|which|who|sorry|pardon|hold on|wait|skip|next|stop|hmm+|um+|yes|yeah|haan|han|ok|okay|kya|kaise|kyun|matlab|phir se|हाँ|हां|क्या|कैसे|मतलब|फिर से)([\s,.]+(kya|matlab|hai|please|again|se|phir|bolo|boliye|क्या|मतलब|है|से|बोलिए))*[\s,.!।]*$|^\W*(what|why|which|how (do|does|is|are|much|many)|can you|could you|do you|is (it|that|this))\b|\b(say|repeat|tell me) (that|it|the question)?\s*again\b|\brepeat\b|\b(skip (it|this)|next question|move on|not relevant)\b/i;

const WORSE = /\b(worse|more pain|increas\w*|aggravat\w*|hurts?|painful|badh\w*|zyada)\b|बढ़|ज़्यादा|ज्यादा/;
const EASE = /\b(better|helps?|eases?|reliev\w*|relief|less|goes away|settles|improves?|kam|aaram|theek)\b|आराम|कम हो|ठीक/;
const SAME = /\b(the )?same\b|\bno (change|difference)\b|\bdoes(n['’]?t| not) change\b|\bwais[ae] hi\b|\bkoi fark nahi|वैसा ही|कोई फ़र्क़ नहीं|कोई फर्क नहीं/;

/**
 * What these words answer among the 22. `focus` is the question Kynex has just asked, so a short reply is taken as its
 * answer. `labels` are that question's choices as the patient sees them (the Hindi wording). The questions of the
 * published sheet are also read by understand.ts; this reads what that one does not.
 */
export function understandDetailed(input: string, questions: DQ[], answers: Answers, focus?: IdD, labels: Record<string, string> = {}): FoundD[] {
  // One spelling for each Hindi letter with a dot, and plain digits, however the words were written down.
  const text = input.normalize("NFC").replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966)).trim().slice(0, 1500);
  const byId = new Map(questions.map((q) => [q.id, q]));
  const found = new Map<IdD, FoundD>();
  const all = text.toLowerCase();
  const put = (id: IdD, value: unknown, words: string) => {
    if (!found.has(id)) found.set(id, { id, value, words });
  };
  const add = (id: IdD, option: string, words: string) => {
    if (!byId.get(id)?.options.includes(option)) return;
    const have = found.get(id);
    const list = Array.isArray(have?.value) ? (have.value as string[]) : [];
    if (!list.includes(option)) found.set(id, { id, value: [...list, option], words: have?.words ?? words });
  };
  /** A choice is held back even from the plain reading below: the words touch it but do not settle it. */
  let unclear = false;
  const morningTalk = /\bmornings?\b|\bwake up\b|\bget up\b|\bsubah\b|सुबह/.test(all);

  for (const c of clauses(text)) {
    const l = c.lower;
    const own = !c.other && !c.unsure;
    const clean = own && !c.denied;
    const says = (re: RegExp) => {
      const m = re.exec(l);
      return !!m && !negated(l, m.index);
    };

    // Two numbers in one breath: "3 at rest, 8 at its worst". Only 0 to 10, and never a length of time.
    if (clean) {
      const score = (near: string): number | null => {
        const m = new RegExp(`${EDGE}${N}(?:\\s*(?:out of|/)\\s*(?:10|ten))?\\s+${near}`, "i").exec(l) ?? new RegExp(`${near}[^,.]{0,14}?\\s${N}(?!\\s*(?:(?:to|or|se|से|या|-)\\s*${N}|${UNIT}))(?=$|[\\s,./])`, "i").exec(l);
        const n = m ? num(m[1]!) : NaN;
        return Number.isInteger(n) && n >= 0 && n <= 10 ? n : null;
      };
      const rest = score(AT_REST);
      const worst = score(AT_WORST);
      if (rest !== null) put("d1", rest, c.text);
      if (worst !== null) put("2.6", worst, c.text);
    }

    // How soon it starts, and how long it takes to settle.
    if (clean && (focus === "d3" || focus === "d4") && !STIFF.test(l)) {
      const mins = minutesIn(l);
      // Asked one and told the other: "it settles in ten minutes" is not how soon it starts.
      const settles = SETTLES.test(l) && !STARTS.test(l);
      const starts = STARTS.test(l) && !SETTLES.test(l);
      if (focus === "d3" ? !settles : starts) {
        if (/\b(straight ?away|right away|immediate\w*|instant\w*|at once|turant|usi waqt)\b|तुरंत|उसी वक़्त/.test(l)) put("d3", "Straight away", c.text);
        else if (mins !== null) put("d3", startIn(mins), c.text);
      } else if (/\b(all day|whole day|the next day|(two|three|few|several|\d+) days|overnight|poora din|agle din)\b|पूरा दिन|अगले दिन/.test(l)) put("d4", "Longer", c.text);
      else if (mins !== null) put("d4", settleIn(mins), c.text);
    } else if (clean && /\b(settles?|goes away|calms? down|eases off)\b.{0,16}\b(in|within|after)\b/.test(l)) {
      const mins = minutesIn(l);
      if (mins !== null) put("d4", settleIn(mins), c.text);
    }

    // What else is felt there: only as the answer to this very question.
    if (clean && focus === "d5") {
      if (says(/\bstiff\w*|\bakd\w*|\bjakd\w*|जकड़|अकड़/)) add("d5", "Stiffness", c.text);
      if (says(/\bheav(y|iness)\b|\bbhaari?\w*|भारी/)) add("d5", "Heaviness", c.text);
      if (says(/\btingl\w*|\bpins and needles\b|\bjhanjhan\w*|झनझन/)) add("d5", "Tingling", c.text);
      if (says(/\bnumb\w*|\bsunn\w*|सुन्न/)) add("d5", "Numbness", c.text);
    }

    // What else makes it worse, or eases it.
    const worse = WORSE.test(l);
    const ease = EASE.test(l) && !/\bless than\b/.test(l);
    if (clean && !ease && (focus === "d6" || worse)) {
      if (says(/\btwist\w*|\bmudn[ae]\b|मुड़/)) add("d6", "Twisting", c.text);
      if (says(/\bcough\w*|\bsneez\w*|\bkhaans\w*|\bchheenk\w*|खाँस|खांस|छींक/)) add("d6", "Coughing or sneezing", c.text);
    }
    if (clean && (focus === "d7" || (ease && !worse))) {
      if (says(/\bheat\b|\bhot (water|bag|pack|shower|bath|compress)\w*|\bwarm (water|bath|shower|compress)\w*|\bsikai\b|\bgarm\w* paani\b|सिकाई|गर्म पानी/)) add("d7", "Heat", c.text);
      if (says(/\b(medicines?|medication|pain ?killers?|tablets?|pills?|dawa\w*|goli\w*)\b|दवा|गोली/)) add("d7", "Medicine", c.text);
    }

    // When it is worst ("Mornings are the worst").
    if (clean && (focus === "2.11" || /\bworst\b|sabse (zyada|zyaada)|सबसे (ज़्यादा|ज्यादा)/.test(l))) {
      const times = ([[/\bmornings?\b|\bsubah\b|सुबह/, "Morning"], [/\bafternoons?\b|\bdopahar\b|दोपहर/, "Afternoon"], [/\bevenings?\b|\bshaam\b|शाम/, "Evening"], [/\bnights?\b|\braat\b|रात/, "Night"]] as const).filter(([re]) => says(re));
      if (times.length === 1) put("2.11", times[0]![1], c.text);
      else if (times.length > 1 && focus === "2.11") unclear = true;
    }

    // Stiff on waking, and for how long.
    if (STIFF.test(l) || focus === "d9") {
      const mins = clean ? minutesIn(l) : null;
      if (mins !== null && (focus === "d9" || morningTalk)) put("d9", mins <= 30 ? "Up to 30 minutes" : mins <= 60 ? "30 to 60 minutes" : "More than an hour", c.text);
      else if (own && c.denied && !c.tangled && (focus === "d9" || morningTalk) && /\b(no stiffness|(not|never) stiff|jakdan nahi|akdan nahi)\b|जकड़न नहीं|अकड़न नहीं/.test(l)) put("d9", "No", c.text);
    }

    // Sleep, in Hindi (the English is read by understand.ts). Waking counts only with how often.
    if (clean && /\bneend\b.{0,20}\b(khul|toot|tut)\w*|नींद.{0,20}(खुल|टूट|उड़)/.test(l)) {
      if (/\b(roz|har raat|zyadatar|aksar)\b|रोज़|रोज|हर रात|ज़्यादातर|ज्यादातर|अक्सर/.test(l)) put("4.7", "Pain wakes me most nights", c.text);
      else if (/\bkabhi[- ]?kabhi\b|\bkabhi kabhaar\b|कभी[- ]?कभी|कभी-कभार/.test(l)) put("4.7", "Pain wakes me sometimes", c.text);
      else if (focus === "4.7") unclear = true;
    } else if (own && !c.denied && focus === "4.7" && /\bneend\b.{0,12}\b(theek|achh?i)\b|नींद.{0,12}(ठीक|अच्छी)/.test(l)) put("4.7", "No, I sleep well", c.text);

    // After resting, and after moving about. Said in passing, only with "after" or "once".
    for (const [id, when] of [
      ["d11", /\b(after|once) (i |i['’]ve |i have )?(rest\w*|lie down|lying down)\b|\baaram karne ke baad\b|आराम (करने )?के बाद/],
      ["d12", /\b(after|once) (i |i['’]ve |i have )?(start |started |get |got )?(mov\w*|walk\w*|going)\b|\bchalne (phirne )?ke baad\b|चलने(-फिरने)? के बाद/],
    ] as const) {
      if (focus !== id && !when.test(l)) continue;
      if (focus !== id && focus && ["d11", "d12"].includes(focus) && !when.test(l)) continue;
      const same = own && SAME.test(l);
      if (same && !/\b(better|worse)\b/.test(l)) put(id, "No change", c.text);
      else if (clean && ease !== worse) put(id, ease ? "Better" : "Worse", c.text);
    }

    // Had it before.
    if (own && !c.tangled) {
      if (/\b(keeps? coming back|again and again|baar baar|every (few )?(months?|years?|winter))\b|बार-?\s?बार/.test(l) && !c.denied) put("d13", "It keeps coming back", c.text);
      else if (focus === "d13") {
        if (/\bonce in a while\b|\bevery once\b/.test(l)) unclear = true;
        else if (/\bfirst time\b|\bnever (had|before|happened)\b|\bpehli baar\b|\bpehle kabhi nahi\b|पहली बार|पहले कभी नहीं/.test(l)) put("d13", "No, this is the first time", c.text);
        else if (!c.denied && /\b(twice|two|three|four|five|few|several|couple|many|\d+|do|teen|kai|kuch) ?(times?|baar)?\b|कई बार|दो बार|तीन बार|कुछ बार/.test(l) && /\b(twice|times?|baar)\b|बार/.test(l)) put("d13", /\b(1|one) time\b/.test(l) ? "Once" : "A few times", c.text);
        else if (!c.denied && /\b(once|one time|ek baar)\b|एक बार/.test(l)) put("d13", "Once", c.text);
      }
    }

    // Other health conditions.
    if (clean && !c.ceased && (focus === "d14" || /\b(have|has|got|am|i['’]m|suffer\w*|diagnos\w*|hai)\b|है/.test(l)) && !/\b(medicines?|tablets?|dawa\w*)\b|दवा/.test(l)) {
      if (says(/\b(high )?(bp|blood pressure)\b|\bhypertension\b|बीपी|ब्लड प्रेशर/) && !/\blow (bp|blood pressure)\b/.test(l)) add("d14", "High blood pressure", c.text);
      if (says(/\bheart (condition|problem|disease|patient|trouble|attack)\b|\bcardiac\b|\bdil ki (bimari|beemari|problem)\b|दिल की (बीमारी|तकलीफ़|तकलीफ)/)) add("d14", "A heart condition", c.text);
    }

    // An operation long ago, and what a doctor has suggested.
    if (own && !c.denied) {
      const adv = /\b(suggest\w*|advis\w*|recommend\w*|told me to|asked me to|salah|salaah)\b|सलाह|सुझा/.test(l);
      const op = says(/\b(surgery|surgeries|operation|operated)\b|ऑपरेशन|सर्जरी/);
      if (adv) {
        if (op) add("d16", "Doctor suggested surgery", c.text);
        if (says(/\binjections?\b|इंजेक्शन/)) add("d16", "Doctor suggested injections", c.text);
        if (focus === "d16" && !op && says(/\b(physio\w*|therapy|traction|yoga|exercises?|ayurved\w*|treatment|belt|rest)\b|फ़िज़ियो|फिजियो|इलाज/)) add("d16", "Doctor suggested another treatment", c.text);
      } else if (focus === "d16" && op && !c.advised) {
        const years = new RegExp(`${EDGE}(?:${N}|many|some|few|several)\\s*(?:years?|saal|sal|साल)`, "i").exec(l);
        // The last year is question 11 of the 12: with no surgery then, one that was had is older.
        if ((years && (years[1] === undefined || num(years[1]) > 1)) || /\b(long ago|long time ago|as a child|in childhood|bachpan)\b|बचपन/.test(l) || answers.s11 === "No surgery") add("d16", "An operation more than a year ago", c.text);
        else unclear = true;
      }
    }

    // How stressful the work is. Two of the choices hold a "not" of their own.
    if (focus === "d19" && own) {
      if (/\b(don['’]?t|do not|not) work(ing)?\b|\bretired\b|\bno job\b|\bkaam nahi (karta|karti)\b|काम नहीं करत|रिटायर/.test(l)) put("d19", "I do not work", c.text);
      else if (/\b(not (very |much |so |that |really |at all )*stress\w*|no stress|not much|hardly|low|little|very little|relaxed|easy|kam|stress nahi)\b|कम|तनाव नहीं/.test(l)) put("d19", "Low", c.text);
      else if (clean && /\b(medium|moderate\w*|average|sometimes|so-so|normal|thoda bahut|theek theek)\b|मध्यम|कभी-कभी/.test(l)) put("d19", "Medium", c.text);
      else if (clean && /\b(high\w*|very|a lot|lots|extreme\w*|too much|bahut|zyada)\b|बहुत|ज़्यादा|ज्यादा/.test(l)) put("d19", "High", c.text);
    }

    // Free time, and the first thing to do without pain.
    if (clean && (focus === "d20" || /\b(i (enjoy|love|like)|my hobby|my hobbies|in my free time|mujhe .{0,20}pasand)\b|पसंद/.test(l)) && focus !== "d21" && focus !== "7.1") {
      if (says(/\bwalk(s|ing)?\b|\btehal\w*|\bghoomn\w*|टहल|सैर/)) add("d20", "Walking", c.text);
      if (says(/\b(sports?|cricket|badminton|football|tennis|swimm\w*|cycling|running|table tennis|volleyball|basketball|khel\w*)\b|खेल|क्रिकेट/)) add("d20", "Sport", c.text);
      if (says(/\b(gym|yoga|work ?outs?)\b|जिम|योग/)) add("d20", "Gym or yoga", c.text);
      if (says(/\b(garden\w*|plants|baagwani|bagwani)\b|बागवानी|गार्डन|पौध/)) add("d20", "Gardening", c.text);
    }
    if (clean && focus === "d21") {
      if (says(/\bsit(ting)?\b|\bbaith\w*|बैठ/)) put("d21", "Sit for 30 minutes", c.text);
      else if (says(/\bsleep\w*|\bso(na|ne)\b|\bneend\b|सोन|नींद/)) put("d21", "Sleep through the night", c.text);
      else if (says(/\bstairs?\b|\bseedh\w*|\bsidh\w*|सीढ़/)) put("d21", "Climb stairs easily", c.text);
      else if (says(/\bwalk(ing)?\b|\bchalna\b|चलना/)) put("d21", "Walk for 30 minutes", c.text);
    }
  }

  // The question being asked right now: a short answer in the words of a choice is its answer. Never the safety question.
  const q = focus ? byId.get(focus) : undefined;
  if (q && !q.safety && !unclear && !found.has(q.id)) {
    const value = shortAnswer(q, text, labels);
    if (value !== undefined) put(q.id, value, text.slice(0, 160));
  }
  return [...found.values()].filter((f) => !byId.get(f.id)?.safety && checkD(byId.get(f.id)!, f.value).ok);
}

function shortAnswer(q: DQ, text: string, labels: Record<string, string>): unknown {
  const lower = text.toLowerCase();
  const pieces = clauses(text);
  const denied = DENIAL.test(lower);
  if (q.kind === "number") {
    // "Ten minutes" is not a pain of ten, and the number for its worst is not the number at rest.
    if (COUNTS.test(lower) || new RegExp(q.id === "d1" ? AT_WORST : AT_REST, "i").test(lower)) return undefined;
    if (/^\W*(zero|shunya|शून्य)\b/.test(lower)) return 0;
    // At rest, "no pain" is a zero. At its worst it is not an answer to take from a "no".
    if (q.id === "d1" && !pieces.some((c) => c.other || c.unsure || c.tangled) && /^\W*((there is |i have |i feel )?(no pain|none|nothing)( at all| at rest| when i rest)?|(it )?(does not|doesn['’]?t) hurt( at all| at rest| when i rest)?|(bilkul )?dard nahi( hota| hai)?|(बिल्कुल )?दर्द नहीं( होता| है)?)\W*$/.test(lower)) return 0;
    const out = new RegExp(`${EDGE}${N}\\s*(?:out of|/|on)\\s*(?:10|ten)\\b`, "i").exec(lower);
    if (out && !denied && !pieces.some((c) => c.other)) return num(out[1]!);
    return directAnswer(asQ(q, "Slider 0-10"), lower, labels);
  }
  // With a "no" in the reply: only a reply that is just "no", or the choice's own words.
  const same = q.options.find((o) => plain(o) === plain(text) || plain(labels[o] ?? "") === plain(text));
  if (same) return q.kind === "many" ? [same] : q.kind === "goal" ? { choice: same } : same;
  if (denied) {
    if (!BARE_NO.test(text)) return undefined;
    if (q.none) return [q.none];
    return q.id === "d9" ? "No" : q.id === "d13" ? "No, this is the first time" : q.id === "4.7" ? "No, I sleep well" : undefined;
  }
  // "He suggested", "I used to", "maybe": nothing that says yes may be taken from these.
  if (pieces.some((c: Piece) => c.other || c.unsure || c.ceased)) return undefined;
  if (q.kind !== "goal") {
    const direct = directAnswer(asQ(q, q.kind === "many" ? "Multiple choice" : "Single choice"), lower, labels);
    if (direct !== undefined && !(Array.isArray(direct) && q.none && direct.includes(q.none) && direct.length > 1)) return direct;
  }
  // Something else, in their own words.
  const words = text.replace(/^\W*(yes|yeah|haan|han|हाँ|हां)[\s,.]+/i, "").replace(/[.!।\s]+$/, "").trim();
  if (!(q.other || q.kind === "goal") || words.length < 3 || words.length > OWN_MAX || NOT_AN_ANSWER.test(words) || NOT_AN_ANSWER.test(text)) return undefined;
  if (q.kind === "goal") return q.options.includes(WRITE_OWN) ? { choice: WRITE_OWN, text: words } : undefined;
  return q.kind === "many" ? [{ other: words }] : { other: words };
}

const asQ = (q: DQ, answerType: string): Question => ({
  questionId: q.id, sortOrder: 0, chapterNo: 0, chapter: "", screen: 0, prompt: q.prompt, answerType, options: q.options,
  minValue: 0, maxValue: 10, unit: "", required: true, showOnlyIf: "", safetyAction: "", reaskEvery: "", note: "", active: true,
});

/** A new answer joined to the one that is there: choices add up, "None" on its own replaces them. */
export function joinD(q: DQ, value: unknown, before: unknown): unknown {
  if (q.kind !== "many" || !Array.isArray(value) || !Array.isArray(before)) return value;
  if (q.none && value.includes(q.none)) return value;
  const kept = (before as unknown[]).filter((v) => v !== q.none && !value.includes(v) && !(isOwn(v) && value.some(isOwn)));
  return [...kept, ...value];
}
