/**
 * The sign-up conversation (approved 23 Dec 2026): working out what a patient's own words answer.
 *
 * One answer can fill many things. "It started 6 years back, lifting weights, tried many treatments, nothing
 * worked" answers when it started, how it started, what has been tried and what has helped, so none of those is
 * asked again. Spoken and typed words both come through here, so they can never disagree.
 *
 * Two ways of understanding, same result shape:
 * - by rules (this file): plain word matching, runs on the Kynex server only, the same every time;
 * - by the AI service (understand-ai.ts): only for test accounts, until Legal clears patient words going to an
 *   AI service. If it is not allowed, not set up, or fails, the rules are used.
 *
 * Whatever either one proposes is checked here against the published questions before anything is saved:
 * the question must be one this patient is asked, the value must be one of its choices, and SAFETY QUESTIONS
 * ARE NEVER FILLED FROM CONVERSATION. They are always asked directly, one by one.
 */
import { checkAnswer, isVisible, withResolvedOptions, type Answers, type Profile, type Question } from "./logic.ts";

export type Lang = "en" | "hi";

/** Things worth keeping that no question asks. Their wording on screen lives in the app (lib/signup/moments.ts). */
export const EXTRA_KEYS = ["x.exercise", "x.helped", "x.test", "x.side", "x.eases"] as const;
export type ExtraKey = (typeof EXTRA_KEYS)[number];
const EXTRA_CODES: Partial<Record<ExtraKey, string[]>> = {
  "x.exercise": ["worse", "helps"],
  "x.side": ["left", "right", "both"],
};

/** The body areas of the body picture (the same names as the app's BodyFigure). */
export const BODY_AREAS = ["Head", "Neck", "Shoulder", "Upper back", "Chest", "Elbow", "Wrist or hand", "Lower back", "Hip", "Buttock", "Thigh", "Knee", "Calf", "Ankle or foot"];

/** One thing understood from the patient's words. */
export interface Found {
  /** A question id ("2.3") or an extra key ("x.exercise"). */
  key: string;
  /** For a question: the answer to save, before it is checked. */
  value?: unknown;
  /** How it reads in the patient's words ("6 years"). Empty: the choice's own wording is shown. */
  text: string;
  /** The patient's own words it was taken from. */
  words: string;
}

export interface Unsure {
  /** The word as the patient said it. */
  words: string;
  /** What Kynex took it to be. */
  text: string;
  /** The key a "yes" confirms. */
  about: string;
}

export interface Understanding {
  found: Found[];
  unsure: Unsure[];
  /** One short, warm line that shows the words were understood. Never a diagnosis. */
  ack: string;
  by: "rules" | "ai";
}

/** A question that guards safety: never answered from conversation. */
export const isSafety = (q: Question) => q.safetyAction !== "" || /safety/i.test(q.chapter);

/** The questions the conversation may fill for this patient. */
export function askable(all: Question[], profile: Profile, answers: Answers, today: Date): Question[] {
  return all.filter((q) => isVisible(q, profile, answers, today) && !isSafety(q));
}

const NUMBER_WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20,
  ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, cheh: 6, saat: 7, aath: 8, nau: 9, das: 10,
  "एक": 1, "दो": 2, "तीन": 3, "चार": 4, "पाँच": 5, "पांच": 5, "छह": 6, "छः": 6, "सात": 7, "आठ": 8, "नौ": 9, "दस": 10,
};
const NUM = `(\\d{1,3}(?:\\.\\d)?|${Object.keys(NUMBER_WORDS).join("|")})`;
/** Number words that cannot be mistaken for anything else ("a", "an" and the Hindi "do" can). */
const NUM_PLAIN = `(\\d{1,3}|${Object.keys(NUMBER_WORDS).filter((w) => !["a", "an", "do"].includes(w)).join("|")})`;
/**
 * A reply that is only a number, give or take a few plain words: "6", "about six", "it's 7 out of 10", "52 years".
 * "It is quite a lot" and "I do not know" are not numbers.
 */
const JUST_A_NUMBER = new RegExp(
  `^\\W*(?:(?:it'?s|its|it is|about|around|maybe|i think|i'd say|say|like|roughly|nearly|almost|pain is|i am|i'm|lagbhag|kareeb|karib)\\s+)*${NUM_PLAIN}\\W*(?:(?:out of|/|on)\\s*(?:10|ten))?\\W*(?:years?( old)?|yrs?|saal|cm|kgs?|kilos?)?\\W*$`,
  "i",
);
const toNumber = (s: string): number => (/^\d/.test(s) ? Number(s) : (NUMBER_WORDS[s.toLowerCase()] ?? NaN));

/**
 * WHAT KIND OF STATEMENT A PIECE IS. This is the heart of "a no is never saved as a yes" (project head, 23 Dec 2026,
 * after a live call filed "No surgery, and nobody has advised surgery" as "I have had surgery").
 *
 * - DENIAL: the piece holds a "no", "not", "never", "nobody", "nahi" and the like, anywhere in it.
 * - OTHER: it is about somebody else ("my mother had diabetes", "meri maa ko sugar hai").
 * - UNSURE: the patient is not sure ("maybe", "I think", "shayad", "pata nahi").
 *
 * A piece of any of these three kinds can NEVER file a choice that says yes to something. It can only file what a
 * denial itself answers ("I do not smoke" is "No"), and when in doubt it files nothing, so Kynex asks.
 */
const DENIAL = /\b(no|nope|nah|not|never|nobody|no one|none|neither|nor|cannot|nothing|nahi|nahin|nahee|nhi|bina|mat)\b|n['’]t\b|\b(dont|doesnt|didnt|havent|hasnt|cant|wont|isnt|wasnt)\b|नहीं|बिना/i;
const PEOPLE = "mother|father|mom|mum|mummy|dad|daddy|papa|husband|wife|sister|brother|son|daughter|friend|uncle|aunt|aunty|grand\\w+|neighbou?r|colleague|boss|maa|mata|mataji|pita|pitaji|pati|patni|biwi|behen|bahen|bhai|beta|beti|dost|saas|sasur|dada|dadi|nana|nani";
const OTHER = new RegExp(
  // "My husband smokes", "my friend suggested yoga": the piece starts with somebody else as its subject...
  `^\\W*(?:and |but |also |aur |lekin )?(?:my|meri|mere|mera)\\s+(?:${PEOPLE})\\b` +
    // ...or names them with a verb anywhere ("because my mother had diabetes", "meri maa ko sugar hai").
    `|\\b(?:my|meri|mere|mera)\\s+(?:${PEOPLE})\\b[^.]{0,6}\\b(?:has|had|have|is|was|got|gets|takes|took|uses|used|said|says|told|suggested|recommended|advised|ko|ki|ka|ke|ne)\\b` +
    `|\\b(?:he|she|they)\\s+(?:has|had|have|got|is|was|were|takes|uses|said|suggested)\\b|\\bfor my (?:${PEOPLE})\\b` +
    `|\\b(?:papa|mummy|maa|pitaji|mataji|pati|patni|biwi|bhai|behen|beta|beti|dost|dada|dadi|nana|nani|saas|sasur)\\s+(?:ko|ki|ka|ke|ne)\\b` +
    `|मेरी (?:माँ|मां|माता|पत्नी|बहन|बेटी|सास)|मेरे (?:पति|पिता|पापा|भाई|बेटे|ससुर)|(?:पापा|मम्मी|माँ|मां|पति|पत्नी|भाई|बहन) (?:को|की|का|के|ने)`,
  "i",
);
// Not sure, or not established: "maybe", "I think", "I don't know", and "I was worried it was X", "they ruled it out",
// "the test was normal", which name a thing without saying the patient has it.
const UNSURE =
  /\b(maybe|may be|might|perhaps|probably|possibly|not sure|not certain|i think|i guess|i suppose|i believe|could be|don['’]?t know|do not know|no idea|can['’]?t say|can['’]?t remember|cannot remember|don['’]?t remember|worried|afraid|fear\w*|scared|suspect\w*|thought (?:it|i|that)|ruled? (?:it |that |this )?out|(?:came|come|was|were|is|are)(?: back| out)? (?:normal|negative|clear)|do you mean|shayad|pata nahi|pata nahin|maloom nahi|yaad nahi|lagta hai)\b|शायद|पता नहीं|मालूम नहीं|याद नहीं/i;
/** A choice that itself means "no": "No", "None of these", "Never", "Nothing yet", "Neither is hard", "No pattern". */
const MEANS_NO = /^(no|none|never|neither|nothing)\b/i;

/** "My lower back is fine", "walking gives no trouble", "neend theek hai": said of a thing, it means no problem there. */
const FINE = /\b(is|are|was|feels?|seems?|gives?|causes?)\s+(fine|ok|okay|good|alright|all right|normal|no (problem|trouble|pain|issue)|not a problem)\b|\b(theek|thik)\s+(hai|hain|hoon|rehta|rehti)\b|ठीक (है|हैं)/i;
/** Advised, asked for or refused, which is not the same as done: "the doctor wanted an MRI", "suggested injections, which I refused". */
const ADVISED =
  /\b(suggest\w*|advis\w*|recommend\w*|prescrib\w*|asked me to|told me to|wants? me to|wanted|said (i|to|that i)|should|need to|needs to|have to|supposed to|planning to|going to|will (get|have|do|try)|refus\w*|declin\w*|karne ko|karwane ko|karane ko|lene ko|bola|boli|kaha|salah|salaah|padega|padegi)\b|कहा|बोला|सलाह/i;
const CEASED = /\b(used to|quit|gave up|given up|stopped|no longer|any ?more|chhod\w*|band kar\w*)\b|छोड़|बंद कर/i;
/** Something that can stand as the verb of a piece, so "X-ray hua, MRI nahi" is two statements and "diabetes, BP and thyroid" is one list. */
const VERB =
  /\b(am|is|are|was|were|have|has|had|do|does|did|got|get|gets|use|uses|used|take|takes|took|feel|feels|felt|hurts?|pains?|smoke|smokes|smoked|drink|drinks|drank|sleep|sleeps|slept|tried|try|went|go|goes|gone|started|start|starts|began|comes?|came|wakes?|woke|lift|lifts|lifted|walk|walks|sit|sits|stand|stands|can|could|will|would|i['’]m|i['’]ve|it['’]s|hai|hain|hoon|hun|tha|thi|hua|hui|hue|kiya|kiye|karaya|karayi|karwaya|leta|leti|liya|peeta|peeti|karta|karti|rehta|rehti|jata|jati|jaata|jaati|hota|hoti|lagta|lagti|diya|gaya|gayi)\b|है|हैं|हूँ|था|थी|हुआ|हुई|किया|करता|करती|जाता|जाती|होता|होती/i;

interface Piece {
  text: string;
  lower: string;
  denied: boolean;
  /** Two or more denials in one piece ("it's not that I never drink"): too tangled to read a plain "no" from. */
  tangled: boolean;
  other: boolean;
  unsure: boolean;
  advised: boolean;
  /** Something the patient used to do and has stopped ("pehle tambaku khata tha, ab chhod diya"). */
  ceased: boolean;
}

/**
 * The words split into short pieces, so each thing understood can quote the piece it came from, and so a "no" in
 * one piece does not spill into the next. A new piece starts at the end of a sentence, at "but", where the patient
 * starts again with "I ..." or "my ...", and where a denial is added after a comma (", no MRI").
 */
function clauses(text: string): Piece[] {
  const rough = text
    .split(
      /(?<=[.!?।])\s+|\n+|;\s*|,\s+(?=(?:and|but|after|then|also|aur|lekin|par|phir)\b)|\s+(?:but|lekin|however|though|although|magar|whereas)\s+|(?:,|\s+and|\s+aur)\s+(?=(?:i|i'm|i’m|i've|i’ve|my|it|we|mujhe|mera|meri|mere|main|maine|hum|the doctor|doctor|dr)\b)|,\s+(?=(?:no|not|never|nothing|none|nobody|nahi|koi)\b)|,\s+(?=[^,.]{0,40}\b(?:is|are|was|gives?)\s+(?:fine|ok|okay|good|alright|no|not)\b)/i,
    )
    .map((c) => c.trim())
    .filter(Boolean);
  // "Cigarette peeta hoon, sharab bilkul nahi" is two statements; "diabetes, BP aur thyroid nahi hai" is one list.
  // A comma starts a new piece only when what comes before it can stand alone (it has a verb) and what comes after
  // it is a statement too (a verb, or a denial).
  const pieces: string[] = [];
  for (const r of rough) {
    let current = "";
    for (const part of r.split(/,\s+/)) {
      if (current && VERB.test(current) && (VERB.test(part) || DENIAL.test(part))) {
        pieces.push(current);
        current = part;
      } else current = current ? `${current}, ${part}` : part;
    }
    if (current) pieces.push(current);
  }
  return pieces
    .map((c) => ({
      text: c.replace(/[.!?।,]+$/, "").slice(0, 160),
      lower: c.toLowerCase(),
      denied: DENIAL.test(c) || FINE.test(c),
      tangled: (c.match(new RegExp(DENIAL.source, "gi")) ?? []).length >= 2,
      other: OTHER.test(c),
      unsure: UNSURE.test(c),
      advised: ADVISED.test(c),
      ceased: CEASED.test(c),
    }))
    .map((piece, i, all) => {
      // "I used a stick earlier, not any more", "My husband smokes, I don't", "the doctor wanted an MRI but I have not
      // got it done": a short denial that follows, pointing back ("it", "that", "yet"), takes this piece back.
      const next = all[i + 1];
      const short = !!next && next.lower.split(/\s+/).length <= 8;
      const takenBack =
        short &&
        (/^\W*(?:and |but )?(?:not any ?more|no longer|not now|not me|i don['’]?t|i do not|ab nahi|ab nahin|ab band|mujhe nahi|mujhe nahin|main nahi|mai nahi)\b/.test(next!.lower) ||
          (next!.denied && /\b(it|that|this|them|those|one|yet|so far|abhi|shuru)\b|अभी/.test(next!.lower)));
      // "..., ab chhod diya", "..., I stopped": what came just before is something the patient no longer does.
      const stopped = short && CEASED.test(next!.lower) && !/\b(pain|dard)\b/.test(next!.lower);
      return takenBack || stopped ? { ...piece, denied: true, ceased: piece.ceased || stopped } : piece;
    });
}

/** "No", "not", "never" (and the Hindi for them) shortly before a word turns it round. */
function negated(lower: string, at: number): boolean {
  const before = lower.slice(Math.max(0, at - 28), at);
  return /\b(no|not|never|nobody|no one|none|neither|nor|without|don't|dont|didn't|didnt|haven't|havent|hasn't|hasnt|nahi|nahin|na)\b[^.,;]*$/.test(before) || /(नहीं|कोई नहीं)[^.,;]*$/.test(before);
}

function pickOption(q: Question | undefined, wanted: string): string | undefined {
  // No choice named means no choice: an empty name must never fall through to the first choice on the list
  // (it once turned any mention of surgery into "I have had surgery").
  if (!wanted) return undefined;
  return q?.options.find((o) => o.toLowerCase().startsWith(wanted.toLowerCase()));
}

const AREA_WORDS: [RegExp, string][] = [
  [/\b(lower back|low back|lumbar|kamar|waist)\b|कमर/, "Lower back"],
  [/\b(upper back|between (my|the) shoulder blades)\b/, "Upper back"],
  [/\b(neck|gardan|cervical)\b|गर्दन/, "Neck"],
  [/\b(shoulders?|kandh[ae])\b|कंध/, "Shoulder"],
  [/\b(knees?|ghutn[ae])\b|घुटन/, "Knee"],
  [/\b(hips?|kulh[ae])\b|कूल्ह/, "Hip"],
  [/\b(elbows?|kohni)\b|कोहनी/, "Elbow"],
  [/\b(wrists?|kalai)\b|कलाई/, "Wrist or hand"],
  [/\b(ankles?|takhn[ae]|heels?|edi)\b|टखन|एड़ी/, "Ankle or foot"],
  [/\b(buttocks?)\b/, "Buttock"],
  [/\b(calf|calves|pindli)\b|पिंडल/, "Calf"],
];

const WORSE_WORDS: [RegExp, string][] = [
  [/\b(sit|sitting|seated|baith\w*)\b|बैठ/, "Sitting long"],
  [/\b(stand|standing|khad[ae]\w*)\b|खड़/, "Standing long"],
  [/\bbend\w* (forward|down)\b|\b(jhuk\w*)\b|झुक/, "Bending forward"],
  [/\bbend\w* back\w*\b|\blean\w* back\b/, "Bending backward"],
  [/\b(walk|walking|chal\w*)\b|चलन|चलत/, "Walking"],
  [/\b(lift|lifting|uthat\w*|uthan\w*)\b|उठा/, "Lifting"],
  [/\b(getting|get) (out of|up from) (the )?bed\b|bed se uth\w*/, "Getting out of bed"],
  [/\b(cough\w*|sneez\w*|khaans\w*|chheenk\w*)\b|खाँस|छींक/, "Coughing or sneezing"],
  [/\b(stairs?|steps|seedh\w*|sidh\w*)\b|सीढ़/, "Stairs"],
];

const TRIED_WORDS: [RegExp, string][] = [
  [/\b(pain ?killers?|tablets?|medicines?|medication|pills?|dawa\w*|goli\w*)\b|दवा|गोली/, "Painkillers"],
  [/\b(physio\w*)\b|फ़िज़ियो|फिजियो/, "Physiotherapy"],
  [/\byoga\b|योग/, "Yoga"],
  [/\b(massage\w*|maalish|malish)\b|मालिश/, "Massage"],
  [/\b(injections?|sui)\b|इंजेक्शन/, "Injections"],
  [/\bayurved\w*\b|आयुर्वेद/, "Ayurveda"],
  [/\b(bed rest|took rest|taking rest|rested|aaram kiya)\b|आराम किया/, "Rest"],
];

const TEST_WORDS: [RegExp, string][] = [
  [/\bx[- ]?rays?\b|एक्स-?रे/, "X-ray"],
  [/\bmri\b|एमआरआई/, "MRI"],
  [/\bct( scan)?\b|सीटी/, "CT"],
  [/\bblood (tests?|reports?|work)\b/, "Blood tests"],
];

const CONDITION_WORDS: [RegExp, string][] = [
  [/\b(diabet\w*|sugar)\b|शुगर|डायबिटी/, "Diabetes"],
  [/\b(high bp|bp|blood pressure|hypertension)\b|बीपी/, "High BP"],
  [/\bheart\b|दिल की/, "Heart condition"],
  [/\bosteoporosis\b/, "Osteoporosis"],
  [/\b(arthritis|gathiya)\b|गठिया/, "Arthritis"],
  [/\bthyroid\b|थायरॉ/, "Thyroid"],
];

const GOAL_WORDS: [RegExp, string][] = [
  [/\b(sport|sports|cricket|badminton|football|tennis)\b/, "Play sport again"],
  [/\bwork (a |the )?(full|whole) day\b/, "Work a full day"],
  [/\bgym\b/, "Go back to the gym"],
  [/\b(pick|lift|carry)\w* (up )?my (child|kid|baby|son|daughter)\b/, "Pick up my child"],
  [/\bsleep (through|all|the whole) (the )?night\b/, "Sleep through the night"],
  [/\b(temple|mandir)\b|मंदिर/, "Walk to the temple"],
  [/\btrek\w*\b/, "Trek again"],
  [/\b(housework|house work|ghar ka kaam)\b|घर का काम/, "Do housework"],
  [/\bstairs\b/, "Climb stairs"],
  [/\bgrandchild\w*\b|पोत|नात/, "Play with my grandchildren"],
  [/\bsit on the floor\b/, "Sit on the floor"],
  [/\btravel\b/, "Travel"],
];

/** Capital-letter short forms Kynex knows, so they are not taken for an unknown test. */
const KNOWN_SHORT = new Set(["MRI", "CT", "BP", "OK", "QI", "TV", "AC", "ICU", "OPD", "PCOD", "PCOS", "UTI", "IT", "AI", "DR", "AM", "PM", "KG", "CM", "USA", "UK"]);

// A word boundary (\b) does not work after Hindi letters, so the end of the word is spelt out.
const END = "(?=$|[\\s,.!?।])";
const YES = new RegExp(`^\\s*(yes|yeah|yep|ya|haan|han|ji haan|हाँ|हां|जी हाँ|जी हां)${END}`, "i");
const NO = new RegExp(`^\\s*(no|nope|nah|never|none|nahi|nahin|ji nahi|ji nahin|नहीं|जी नहीं|कोई नहीं|कभी नहीं)${END}`, "i");
/** Words as they are compared: lower case, no punctuation, single spaces. */
const plain = (t: string) => t.toLowerCase().replace(/[.!?।,()\-–:;"'’“”]/g, " ").replace(/\s+/g, " ").trim();

/**
 * What these words answer, by plain word matching. It only proposes what the words clearly say; anything it is
 * not sure of is left for Kynex to ask.
 */
export function understandByRules(input: string, lang: Lang, questions: Question[], answers: Answers, focus?: string, labels: Record<string, string> = {}): Understanding {
  const text = input.trim().slice(0, 1500);
  const parts = clauses(text);
  const lowerAll = text.toLowerCase();
  const byId = new Map(questions.map((q) => [q.questionId, q]));
  const found = new Map<string, Found>();
  const unsure: Unsure[] = [];
  const en = lang === "en";
  const can = (id: string) => byId.has(id);
  /** Adds to a "tap all that apply" answer. */
  const putTo = (id: string, option: string | undefined, words: string, display = "") => {
    if (!option || !can(id)) return;
    const have = found.get(id);
    const list = Array.isArray(have?.value) ? (have!.value as string[]) : [];
    if (!list.includes(option)) list.push(option);
    found.set(id, { key: id, value: list, text: display || have?.text || "", words: have?.words || words });
  };
  const put = (key: string, value: unknown, words: string, display = "") => {
    if (!found.has(key)) found.set(key, { key, value, text: display, words });
  };

  /** The piece just before this one, when it spoke of exercise. */
  let saidExercise: string | null = null;
  for (const c of parts) {
    const l = c.lower;
    // THE FOUR DOORS. Every rule below files through one of them, so no rule can forget the check.
    const clean = !c.denied && !c.other && !c.unsure;
    const own = !c.other && !c.unsure;
    /** Says yes to something ("I have diabetes"): only from a piece with no denial, about the patient, said plainly. */
    const set: typeof put = (...a) => void (clean && put(...a));
    const addTo: typeof putTo = (...a) => void (clean && putTo(...a));
    /** What a denial itself answers ("I do not smoke" is "No"): only from a piece that holds the denial. */
    const setNo: typeof put = (...a) => void (own && c.denied && !c.tangled && put(...a));
    /** A choice whose own words hold the "not" ("I can't sleep", "it doesn't travel", "nothing yet"). */
    const setAny: typeof put = (...a) => void (own && put(...a));
    /** A number (a score, an age, a length of time): not from a denial, not about somebody else. */
    const setNum: typeof put = (...a) => void (!c.denied && !c.other && put(...a));

    // Where it hurts (the body picture). A bare "back" is left alone: "6 years back" means "ago".
    if (can("2.1")) {
      for (const [re, area] of AREA_WORDS) {
        const m = re.exec(l);
        // "My knee is fine, it is my lower back that hurts": the knee is not where it hurts.
        const fine = m && /^\s*(is|are|feels?|seems?)?\s*(fine|ok|okay|good|alright|all right|normal|theek|thik)\b|^\s*ठीक/.test(l.slice(m.index + m[0].length));
        if (m && !fine && !negated(l, m.index)) addTo("2.1", area, c.text);
      }
    }

    // How long. "3 days a week" (exercise) and "52 years old" (age) are not this.
    if (can("2.3")) {
      const m = new RegExp(`\\b${NUM}\\s*\\+?\\s*(years?|yrs?|saal|sal|months?|mahine|mahina|weeks?|hafte|hafta|days?|din)\\b(?!\\s*(?:old|a week|per week|ka |ki |hafte mein))|${NUM}\\s*(साल|महीने|महीना|हफ़्ते|हफ्ते|दिन)`, "i").exec(l);
      const about = /\b(back|ago|since|for|start\w*|began|hurt\w*|pain\w*|troubl\w*|problem|pehle|shuru|dard|se)\b|पहले|शुरू|दर्द|से/.test(l);
      const before = l.slice(0, m?.index ?? 0);
      // "I am 52 years", and the "a week" of "3 days a week", are not how long it has hurt.
      const other = /\b(i am|i'm|im|age|aged)\b/.test(before) || /\b(days?|times?|din|baar|once|twice)\s*$/.test(before);
      if (m && (about || focus === "2.3") && !other) {
        const n = toNumber(m[1] ?? m[3] ?? "");
        const unit = (m[2] ?? m[4] ?? "").toLowerCase();
        const days = n * (/year|yr|saal|sal|साल/.test(unit) ? 365 : /month|mahin|मही/.test(unit) ? 30 : /week|haft|हफ़्ते|हफ्ते/.test(unit) ? 7 : 1);
        if (Number.isFinite(days) && days > 0) {
          const band = days < 14 ? "Less than 2 weeks" : days <= 42 ? "2 to 6 weeks" : days <= 91 ? "6 weeks to 3 months" : days <= 365 ? "3 to 12 months" : "More than a year";
          const word = /year|yr|saal|sal|साल/.test(unit) ? (en ? (n === 1 ? "year" : "years") : "साल") : /month|mahin|मही/.test(unit) ? (en ? (n === 1 ? "month" : "months") : "महीने") : /week|haft|हफ़्ते|हफ्ते/.test(unit) ? (en ? (n === 1 ? "week" : "weeks") : "हफ़्ते") : en ? (n === 1 ? "day" : "days") : "दिन";
          setNum("2.3", pickOption(byId.get("2.3"), band), c.text, `${n} ${word}`);
        }
      }
    }

    // How it started.
    if (can("2.4")) {
      const startTalk = /start|began|happen|since|when i|while|was |^after\b|tab se|hurt|injur|pulled|strain|crank|twist|shuru|hua|hui|शुरू|हुआ/.test(l) || focus === "2.4";
      const lift = /\b(lift\w*|bend\w*|bent|picked? up|weights?|gym|uthat\w*|uthaya|jhuk\w*)\b|उठा|झुक/.exec(l);
      if (startTalk && lift && !/worse|more pain|badh|बढ़/.test(l)) {
        const what = /\blift\w* (?:some |a |the |my |heavy )*(weights?|bucket|cylinder|luggage|bag|box\w*|furniture)\b/.exec(l)?.[1];
        set("2.4", pickOption(byId.get("2.4"), "Suddenly, after lifting"), c.text, en ? (what ? `after lifting ${what === "weight" ? "weights" : what.startsWith("weights") ? "weights" : `a ${what}`}` : "") : "");
      } else if (startTalk && /\b(fall|fell|fallen|slipp\w*|accident|gir\w*)\b|गिर|एक्सीडेंट/.test(l)) set("2.4", pickOption(byId.get("2.4"), "After a fall"), c.text);
      else if (/\b(slowly|gradual\w*|by itself|on its own|dheere|apne aap)\b|धीरे|अपने आप/.test(l)) set("2.4", pickOption(byId.get("2.4"), "Slowly"), c.text);
      else if (startTalk && /\b(after|post)[ -]?(my |the |an? )?(surgery|operation)\b|ऑपरेशन के बाद/.test(l)) set("2.4", pickOption(byId.get("2.4"), "After surgery"), c.text);
      else if (startTalk && /\b(pregnan\w*|delivery)\b|प्रेग्नेंसी|डिलीवरी/.test(l)) set("2.4", pickOption(byId.get("2.4"), "During or after pregnancy"), c.text);
    }

    // The pain score, out of 10.
    const score = /\b(\d{1,2})\s*(?:out of|\/|on|upon|of)\s*(?:10|ten)\b/.exec(l) ?? (focus === "2.5" || focus === "2.6" ? JUST_A_NUMBER.exec(l) : null);
    if (score) {
      const n = toNumber(score[1]!);
      if (Number.isInteger(n) && n >= 0 && n <= 10) {
        const worst = /worst|at its worst|maximum|max|sabse zyada|सबसे ज़्यादा|सबसे ज्यादा/.test(l) || focus === "2.6";
        const id = worst && can("2.6") ? "2.6" : "2.5";
        if (can(id)) setNum(id, n, c.text);
      }
    }

    // Where the pain goes, and which side.
    if (can("2.7")) {
      const leg = /\b(down|into|to|till|upto|up to) (my |the |both |left |right )*(legs?|foot|feet|thigh|calf|toes?)\b|\bsciatica\b|\bpai?r (mein|tak|me)\b|पैर (में|तक)|टाँग|टांग/.exec(l);
      const arm = /\b(down|into|to|till) (my |the |both |left |right )*(arms?|hands?|fingers?)\b|\bhaath (mein|tak|me)\b|हाथ (में|तक)/.exec(l);
      const side = /\b(left|baa?y[ae]n?)\b|बाएँ|बायाँ|बाईं/.test(l) ? "left" : /\b(right|daa?y[ae]n?)\b|दाएँ|दायाँ|दाईं/.test(l) ? "right" : /\b(both|dono)\b|दोनों/.test(l) ? "both" : "";
      if (leg && !negated(l, leg.index)) {
        set("2.7", pickOption(byId.get("2.7"), "Goes down my leg"), c.text);
        if (side) set("x.side", side, c.text, side);
      } else if (arm && !negated(l, arm.index)) {
        set("2.7", pickOption(byId.get("2.7"), "Goes down my arm"), c.text);
        if (side) set("x.side", side, c.text, side);
      } else if (/\b(stays?|only) (in |at )?(one|the same) (place|spot)\b|\b(doesn't|does not|doesnt) (travel|move|spread|go anywhere)\b|ek (hi )?jagah|एक ही जगह|एक जगह/.test(l)) setAny("2.7", pickOption(byId.get("2.7"), "Stays in one place"), c.text);
      else if (/\bspreads? across\b|\bacross my back\b/.test(l)) set("2.7", pickOption(byId.get("2.7"), "Spreads across my back"), c.text);
      else if (focus === "x.side" && side) set("x.side", side, c.text, side);
    }

    // What makes it worse, what eases it, and exercise.
    const worseTalk = /worse|more pain|pain(s)? (a lot )?more|hurts? (more|when|while|on|if)|painful|aggravat|increas|flares?|badh\w*|zyada|बढ़|ज़्यादा|ज्यादा/.test(l) || focus === "2.9";
    const easeTalk = /\b(helps?|better|relief|eases?|relieves?|aaram milta|theek lagta)\b|आराम मिलता|ठीक लगता/.test(l) && !/\b(nothing|none|no|not|never|nahi|nahin)\b|नहीं/.test(l);
    if (worseTalk && !easeTalk && can("2.9")) for (const [re, option] of WORSE_WORDS) if (re.test(l)) addTo("2.9", pickOption(byId.get("2.9"), option), c.text);
    const exercise = /\b(exercis\w*|workout|work out|kasrat|vyayam)\b|एक्सरसाइज़|एक्सरसाइज|कसरत/.test(l);
    // "I do try to exercise, but it just starts to pain a lot more": the two halves belong together.
    const afterExercise = !exercise && saidExercise !== null && !WORSE_WORDS.some(([re]) => re.test(l));
    if (exercise || afterExercise) {
      const words = afterExercise ? `${saidExercise}, ${c.text}` : c.text;
      if (worseTalk && !easeTalk) set("x.exercise", "worse", words, "worse");
      else if (easeTalk) set("x.exercise", "helps", words, "helps");
    }
    saidExercise = exercise ? c.text : null;
    if (exercise) {
      /* handled above */
    } else if (easeTalk && WORSE_WORDS.concat([[/\b(rest|lying|heat|hot|ice)\b|सिकाई/, ""]]).some(([re]) => re.test(l))) set("x.eases", c.text.slice(0, 80), c.text, c.text.slice(0, 80));

    // When it is worst.
    if (can("2.11") && (focus === "2.11" || /worst|most|zyada|ज़्यादा|ज्यादा/.test(l))) {
      const when = /\b(morning|subah)\b|सुबह/.test(l) ? "Morning" : /\b(afternoon|dopahar)\b|दोपहर/.test(l) ? "Afternoon" : /\b(evening|shaam)\b|शाम/.test(l) ? "Evening" : /\b(night|raat)\b|रात/.test(l) ? "Night" : /\b(no pattern|any ?time|all day|all the time|har waqt)\b|हर वक़्त/.test(l) ? "No pattern" : "";
      if (when) (when === "No pattern" ? setAny : set)("2.11", pickOption(byId.get("2.11"), when), c.text);
    }

    // What has been tried, and whether anything helped.
    if (can("6.5")) {
      for (const [re, option] of TRIED_WORDS) {
        const m = re.exec(l);
        if (m && !c.advised && !negated(l, m.index)) addTo("6.5", pickOption(byId.get("6.5"), option), c.text);
      }
      const many = /\b(multiple|many|several|lots? of|different|various|all kinds of|kai|bahut)\b[^.]{0,24}\b(therap\w*|treatments?|doctors?|clinics?|ilaaj)\b|कई (इलाज|डॉक्टर)|बहुत (इलाज|डॉक्टर)/.test(l);
      if (many) addTo("6.5", pickOption(byId.get("6.5"), "Other treatments"), c.text, en ? "several therapies and treatments" : "कई इलाज");
      if (/\b(nothing yet|haven't tried anything|not tried anything|kuch nahi kiya)\b|कुछ नहीं किया/.test(l)) setAny("6.5", [pickOption(byId.get("6.5"), "Nothing yet")].filter(Boolean), c.text);
    }
    if (/\b(nothing|none|no(thing)? .{0,12})\b.{0,30}\b(work\w*|help\w*|relief)\b|\b(hasn't|has not|didn't|did not|doesn't) (really )?(help\w*|work\w*)\b|kuch (bhi )?(kaam|fayda|aaram) nahi|koi (fayda|aaram) nahi|कोई (फ़ायदा|फायदा|आराम) नहीं/.test(l)) setNo("x.helped", "nothing", c.text, "nothing");

    // Scans and tests, and a short form Kynex does not know.
    if (can("6.1")) {
      for (const [re, option] of TEST_WORDS) {
        const m = re.exec(l);
        if (m && !c.advised && !negated(l, m.index)) addTo("6.1", pickOption(byId.get("6.1"), option), c.text);
      }
      if (/\b(no|not had any|haven't had any|never had) (scans?|tests?)\b|\b(koi )?(test|scan) nahi\b/.test(l)) setNo("6.1", [pickOption(byId.get("6.1"), "None")].filter(Boolean), c.text);
    }
    if (clean && /test|scan|report|therap|treatment|done|did|gone|went|had|too\b|karaya|karwaya|ilaaj/.test(l)) {
      for (const m of c.text.matchAll(/\b([A-Z]{3,5})s?\b/g)) {
        const short = m[1]!;
        if (KNOWN_SHORT.has(short) || found.has("x.test")) continue;
        set("x.test", short, c.text, short);
        addTo("6.1", pickOption(byId.get("6.1"), "Other test"), c.text);
        unsure.push({ words: m[0]!, text: short, about: "x.test" });
      }
    }

    // Health conditions.
    if (can("6.4") && (focus === "6.4" || /\b(have|has|had|got|suffer\w*|patient|diagnos\w*|hai|hain)\b|है/.test(l))) {
      for (const [re, option] of CONDITION_WORDS) {
        const m = re.exec(l);
        if (m && !negated(l, m.index)) addTo("6.4", pickOption(byId.get("6.4"), option), c.text);
      }
    }

    // Surgery and what a doctor has advised.
    if (can("6.7")) {
      const adv = /\b(doctor|dr|surgeon|they|he|she)\b.{0,40}\b(suggest\w*|advis\w*|recommend\w*|said|told|bola|kaha|salah|salaah)\b|डॉक्टर ने.{0,30}(सलाह|कहा|बोला)/.test(l);
      const surgery = /\b(surgery|operation|operated)\b|ऑपरेशन|सर्जरी/.exec(l);
      if (surgery && !negated(l, surgery.index)) addTo("6.7", pickOption(byId.get("6.7"), adv ? "A doctor suggested surgery" : /\b(had|have had|underwent|did|got|done|operated|hua|hui|karaya)\b|हुआ|हुई/.test(l) ? "I have had surgery" : ""), c.text);
      if (adv && /\binjections?\b|इंजेक्शन/.test(l)) addTo("6.7", pickOption(byId.get("6.7"), "A doctor suggested injections"), c.text);
    }

    // Sleep.
    if (can("4.7") && /\b(sleep\w*|neend|wakes?|woke)\b|नींद/.test(l)) {
      if (/\b(sleep (well|fine|okay|ok)|no (problem|trouble|issue) (with )?sleep\w*|neend (theek|achhi))\b/.test(l)) setAny("4.7", pickOption(byId.get("4.7"), "No, I sleep well"), c.text);
      else {
        const often = /\b(most|every|all|daily|always|roz|har)\b|रोज़|हर रात/.test(l) ? "Pain wakes me most nights" : "Pain wakes me sometimes";
        // "I can't sleep" holds its own "not"; "the pain does not wake me" is a denial and files nothing.
        if (/\b(can['’]?t sleep|cannot sleep|neend nahi)\b|नींद नहीं/.test(l)) setAny("4.7", pickOption(byId.get("4.7"), often), c.text);
        else if (/\b(wakes?|woke|disturb\w*|uth jat\w*)\b/.test(l)) set("4.7", pickOption(byId.get("4.7"), often), c.text);
      }
    }
    if (can("5.10")) {
      const h = new RegExp(`\\b${NUM}(?:\\s*(?:to|-|or)\\s*${NUM})?\\s*(hours?|hrs?|ghante)\\b|${NUM}()\\s*घंटे`).exec(l);
      if (h && (/\b(sleep\w*|so(ta|ti)|neend)\b|नींद|सोत/.test(l) || focus === "5.10")) {
        const n = toNumber(h[2] || h[1] || h[4] || "");
        if (Number.isFinite(n)) setNum("5.10", pickOption(byId.get("5.10"), n < 5 ? "Under 5" : n <= 7 ? "5 to 7" : "Over 7"), c.text);
      }
    }

    // A normal day. The two sitting choices differ by hours, so they are filed only when the hours are said:
    // "I work at a desk and sit most of the day" does not say eight hours, and Kynex asks.
    if (can("5.3")) {
      const sat = new RegExp(`\\b(?:sit\\w*|seated|desk|baith\\w*)\\b.{0,30}?\\b${NUM_PLAIN}\\s*(?:\\+|plus|or more)?\\s*(?:hours?|hrs?|ghante)\\b|\\b${NUM_PLAIN}\\s*(?:\\+|plus|or more)?\\s*(?:hours?|hrs?|ghante)\\b.{0,30}?\\b(?:sit\\w*|seated|desk|baith\\w*)\\b`, "i").exec(l);
      const hours = sat ? toNumber(sat[1] ?? sat[2] ?? "") : NaN;
      if (/\b(heavy (physical )?work|labou?r\w*|manual work|construction|farm\w*)\b|मज़दूरी|मजदूरी/.test(l)) set("5.3", pickOption(byId.get("5.3"), "Heavy physical work"), c.text);
      else if (/\b(on my feet|standing (all|most)|stand all day|walk(ing)? (around )?all day)\b/.test(l)) set("5.3", pickOption(byId.get("5.3"), "On my feet a lot"), c.text);
      else if (Number.isFinite(hours) && hours > 8) set("5.3", pickOption(byId.get("5.3"), "Mostly sitting"), c.text);
      else if (Number.isFinite(hours) && hours >= 4) set("5.3", pickOption(byId.get("5.3"), "Sitting 4 to 8 hours"), c.text);
    }

    // Heavy lifting, walking aid, tobacco and alcohol: only when the patient says how often, or plainly says they do
    // not. "I don't drink often" and "not any more" are neither a plain no nor a plain yes, so Kynex asks.
    const not = c.denied;
    const hedged = /\b(often|much|a lot|daily|regularly|every ?day|sometimes|occasionally|that much|too much|zyada|roz)\b|ज़्यादा|रोज़/.test(l);
    const past = c.ceased || /\b(any ?more|no longer|used to|earlier|before|pehle)\b|\bab (nahi|nahin)\b|अब नहीं|पहले/.test(l);
    if (can("5.22") && /\b(lift\w*|carry\w*|uthat\w*)\b.{0,24}\b(heavy|bhaari|bhari)\b|\b(heavy|bhaari|bhari)\b.{0,24}\b(lift\w*|things|stuff|loads?|saman|samaan)\b|भारी/.test(l) && !/start|began|happen|shuru|शुरू/.test(l)) {
      const how = not ? (hedged || past ? "" : "Never") : /\b(often|daily|every ?day|regularly|a lot|all the time|roz)\b|रोज़|अक्सर/.test(l) ? "Often" : /\b(sometimes|occasionally|now and then|kabhi[- ]kabhi)\b|कभी-कभी/.test(l) ? "Sometimes" : "";
      if (how) (not ? setNo : set)("5.22", pickOption(byId.get("5.22"), how), c.text);
    }
    if (can("5.17")) {
      const aid = /\b(walking (stick|aid|frame)|stick|cane|walker|chhadi)\b|छड़ी|वॉकर/.exec(l);
      if (aid && not) setNo("5.17", pickOption(byId.get("5.17"), "No"), c.text);
      else if (aid) set("5.17", pickOption(byId.get("5.17"), /walker|frame|वॉकर/.test(aid[0]) ? "A walker" : /aid/.test(aid[0]) ? "" : "A stick"), c.text);
    }
    if (can("5.11") && /\b(smok\w*|tobacco|vap(e|ing)|cigarettes?|bidi|gutk[ah]|tambaku)\b|तंबाकू|सिगरेट/.test(l)) {
      if (c.ceased || /\b(quit|gave up|given up|stopped|used to|left|chhod\w*|any ?more|no longer)\b|\bab (nahi|nahin)\b|छोड़|अब नहीं/.test(l)) setAny("5.11", pickOption(byId.get("5.11"), "I quit"), c.text);
      else if (not) hedged || setNo("5.11", pickOption(byId.get("5.11"), "No"), c.text);
      else set("5.11", pickOption(byId.get("5.11"), "Yes"), c.text);
    }
    if (can("5.12") && /\b(alcohol|drink(s|ing)?|liquor|sharab|daaru)\b|शराब/.test(l) && !/\bwater\b/.test(l)) {
      const how = not ? (hedged || past ? "" : "Never") : /\b(often|daily|every ?day|regularly|a lot|roz)\b|रोज़|अक्सर/.test(l) ? "Often" : /\b(sometimes|occasionally|socially|now and then|rarely|kabhi[- ]kabhi)\b|कभी-कभी/.test(l) ? "Sometimes" : "";
      if (how) (not ? setNo : set)("5.12", pickOption(byId.get("5.12"), how), c.text);
    }

    // About you.
    if (can("1.3")) {
      const a = /\b(?:i am|i'm|im|age is|aged?|meri umar|umar)\s*(\d{2})\b|\b(\d{2})\s*(?:years? old|yrs? old|year old|saal k[aie])\b|(\d{2})\s*साल (का|की)/.exec(l) ?? (focus === "1.3" ? JUST_A_NUMBER.exec(l) : null);
      const n = a ? Number(a[1] ?? a[2] ?? a[3]) : NaN;
      if (Number.isInteger(n) && n >= 18 && n <= 100) setNum("1.3", n, c.text);
    }
    if (can("5.1")) {
      const cm = /\b(\d{3})\s*(cm|cms|centimet\w*)\b/.exec(l) ?? (focus === "5.1" ? JUST_A_NUMBER.exec(l) : null);
      const ft = /\b(\d)\s*(?:ft|feet|foot|')\s*(\d{1,2})?\s*(?:in|inch|inches|")?/.exec(l);
      if (cm) setNum("5.1", Number(cm[1]), c.text);
      else if (ft && Number(ft[1]) >= 4 && Number(ft[1]) <= 7) setNum("5.1", Math.round(Number(ft[1]) * 30.48 + Number(ft[2] ?? 0) * 2.54), c.text);
    }
    if (can("5.2")) {
      const kg = /\b(\d{2,3})\s*(kg|kgs|kilos?|kilograms?)\b|(\d{2,3})\s*किलो/.exec(l) ?? (focus === "5.2" ? JUST_A_NUMBER.exec(l) : null);
      if (kg) setNum("5.2", Number(kg[1] ?? kg[3]), c.text);
    }
    if (can("1.2")) {
      if (/\b(i am|i'm|im) an? (woman|lady|female|girl)\b|\b(female|aurat|mahila)\b|महिला|औरत/.test(l)) set("1.2", "Female", c.text);
      else if (/\b(i am|i'm|im) an? (man|male|guy|boy)\b|\b(male|aadmi|purush)\b|पुरुष|आदमी/.test(l)) set("1.2", "Male", c.text);
    }

    // The goal, and the days and time for exercise.
    if (can("7.1") && (focus === "7.1" || /\b(want|wish|hope|goal|again|able to|chahta|chahti)\b|चाहत/.test(l))) {
      const g = GOAL_WORDS.find(([re]) => re.test(l));
      const option = g && pickOption(byId.get("7.1"), g[1]);
      if (option) set("7.1", { choice: option }, c.text);
    }
    if (can("7.3")) {
      const d = new RegExp(`\\b${NUM}\\s*(?:days?|din|times?|baar)\\s*(?:a|per|in a|every)?\\s*(?:week|hafte)`).exec(l);
      if (/\b(every ?day|daily|all (seven|7) days|roz)\b|रोज़|हर दिन/.test(l) && (focus === "7.3" || /exercis|session|kasrat|एक्सरसाइज़/.test(l))) set("7.3", pickOption(byId.get("7.3"), "Every day"), c.text);
      else if (d) set("7.3", pickOption(byId.get("7.3"), `${toNumber(d[1]!)} days`), c.text);
    }
    if (can("7.4") && (focus === "7.4" || /exercis|session|kasrat|एक्सरसाइज़/.test(l))) {
      const when = /\b(morning|subah)\b|सुबह/.test(l) ? "Morning" : /\b(afternoon|dopahar)\b|दोपहर/.test(l) ? "Afternoon" : /\b(evening|shaam|night|raat)\b|शाम/.test(l) ? "Evening" : "";
      if (when && !worseTalk) set("7.4", pickOption(byId.get("7.4"), when), c.text);
    }
  }

  // The question being asked right now: a short answer ("yes", "sometimes", "3", the words of a choice) is its answer.
  const q = focus ? byId.get(focus) : undefined;
  // Only when the words said nothing else: "8 out of 10 at its worst" must not also become the pain right now.
  if (q && found.size === 0) {
    const direct = directAnswer(q, lowerAll, labels);
    if (direct !== undefined) found.set(q.questionId, { key: q.questionId, value: direct, text: "", words: text.slice(0, 160) });
  }
  // The patient's own goal, only when the words said nothing else ("I can exercise 3 days a week" is not a goal).
  if (focus === "7.1" && q && found.size === 0 && text.length >= 4 && pickOption(q, "Write my own")) {
    found.set("7.1", { key: "7.1", value: { choice: "Write my own", text: text.slice(0, 100) }, text: "", words: text.slice(0, 160) });
  }
  if (focus === "x.test" && !found.has("x.test") && text.length >= 2) found.set("x.test", { key: "x.test", text: text.slice(0, 60), words: text.slice(0, 160) });

  const list = [...found.values()].filter((f) => f.key.startsWith("x.") || (f.value !== undefined && !(Array.isArray(f.value) && f.value.length === 0)));
  return { found: list, unsure, ack: ackFor(list, lang), by: "rules" };
}

/**
 * The answer to the question being asked, when the patient's words are just that answer. `labels` are the choices as
 * the patient sees them on the screen (the Hindi wording), so "कभी-कभी" is understood as well as "sometimes".
 */
function directAnswer(q: Question, lower: string, labels: Record<string, string>): unknown {
  const options = q.options;
  const clean = ` ${plain(lower)} `;
  const forms = (o: string) => [plain(o), plain(labels[o] ?? "")].filter(Boolean);
  /** The choice is named in whole words ("no" is not inside "know" or "not"). */
  const named = options.filter((o) => forms(o).some((f) => clean.includes(` ${f} `))).sort((a, b) => b.length - a.length);
  const none = () => options.find((o) => MEANS_NO.test(o));
  const denied = DENIAL.test(lower);
  // A choice that is itself "not sure" may be picked by saying so; otherwise an unsure reply, or one about somebody
  // else, answers nothing and Kynex asks again.
  if (UNSURE.test(lower)) return named.find((o) => UNSURE.test(o.toLowerCase()));
  if (OTHER.test(lower)) return undefined;
  switch (q.answerType) {
    case "Slider 0-10":
    case "Number: age":
    case "Number: height":
    case "Number: weight": {
      const m = denied ? null : JUST_A_NUMBER.exec(clean);
      const n = m ? toNumber(m[1]!) : NaN;
      return Number.isInteger(n) ? n : undefined;
    }
    case "Multiple choice": {
      // With a denial in the reply, only a choice that means "none" can be taken from it.
      if (denied) {
        const no = named.find((o) => MEANS_NO.test(o)) ?? (NO.test(clean) ? none() : undefined);
        return no ? [no] : undefined;
      }
      return named.length ? named : undefined;
    }
    case "Single choice":
    case "Single choice (cards)":
    case "Single choice (5-point)":
    case "Yes / No toggle":
    case "Time of day": {
      if (denied) {
        // "Not any more" is "I quit" where the question has that choice; a plain "no" is the choice that means no.
        const quit = options.find((o) => /quit/i.test(o));
        if (quit && /\b(any ?more|no longer|quit|stopped|gave up|chhod\w*)\b|\bab (nahi|nahin)\b|अब नहीं|छोड़/.test(lower)) return quit;
        const no = named.find((o) => MEANS_NO.test(o));
        if (no) return no;
        return NO.test(clean) && !/\b(often|much|a lot|any ?more|no longer|sure)\b/.test(lower) ? none() : undefined;
      }
      // The longest choice named in the words wins.
      if (named[0]) return named[0];
      // A short reply with a word only one choice has: "at night", "sometimes".
      const said = clean.trim().split(" ");
      if (said.length <= 4) {
        const owners = (w: string) => options.filter((o) => forms(o).some((f) => f.split(" ").includes(w)));
        const hits = new Set(said.filter((w) => w.length > 3 || /[\u0900-\u097F]{3,}/.test(w)).flatMap((w) => (owners(w).length === 1 ? owners(w) : [])));
        if (hits.size === 1) return [...hits][0];
      }
      if (YES.test(clean)) return options.find((o) => o.toLowerCase() === "yes");
      const n = new RegExp(`^\\W*${NUM_PLAIN}(?=$|\\s)`, "i").exec(clean);
      // "3" is "3 days", but a bare "six" is not "6 weeks to 3 months".
      if (n) return options.find((o) => o === String(toNumber(n[1]!)) || (o.startsWith(`${toNumber(n[1]!)} `) && !/ to /.test(o)));
      return undefined;
    }
    default:
      return undefined;
  }
}

/** Whether something no question asks may be kept under this key with this wording. */
export function validExtra(key: string, text: string): boolean {
  if (!(EXTRA_KEYS as readonly string[]).includes(key) || !text || text.length > 120) return false;
  const codes = EXTRA_CODES[key as ExtraKey];
  return !codes || codes.includes(text);
}

/** One short line that shows the words were understood. */
export function ackFor(found: Found[], lang: Lang): string {
  const en = lang === "en";
  if (found.length === 0) return en ? "I did not catch that. Could you say it another way, or tap a blank?" : "मैं समझ नहीं पाया। एक बार और बताइए, या किसी खाली जगह पर tap कीजिए।";
  const since = found.find((f) => f.key === "2.3");
  const long = since && /year|साल/.test(since.text);
  const nothing = found.some((f) => f.key === "x.helped" && f.text === "nothing");
  if (long && nothing) return en ? `${capital(since.text)} is a long time, and I'm sorry nothing has helped yet.` : `${since.text} काफ़ी लंबा time है, और अफ़सोस है कि अभी तक आराम नहीं मिला।`;
  if (long) return en ? `${capital(since.text)} is a long time to live with this.` : `${since.text} काफ़ी लंबा time है।`;
  if (nothing) return en ? "I'm sorry nothing has helped yet." : "अफ़सोस है कि अभी तक आराम नहीं मिला।";
  return en ? "Thank you, that helps." : "शुक्रिया, इससे मदद मिलेगी।";
}
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export interface Applied {
  /** The new answers, by question id, already checked. */
  answers: { question: Question; value: unknown; found: Found }[];
  /** The extras to keep. */
  extras: Found[];
  unsure: Unsure[];
}

/** Choices that mean "none of the others": picking one clears the rest, and picking another clears it. */
const ALONE = /^(no|none|none of these|nothing yet|nothing heavy)$/i;

/**
 * Checks what was understood against the published questions, in question order, and returns only what may be
 * saved. A "tap all that apply" answer adds to what is already there; any other answer is replaced only when the
 * words clearly gave a new one.
 */
export function applyUnderstanding(u: Understanding, all: Question[], profile: Profile, answers: Answers, today: Date): Applied {
  const next: Answers = { ...answers };
  const out: Applied = { answers: [], extras: [], unsure: u.unsure.slice(0, 2) };
  const ordered = [...u.found].sort((a, b) => (all.find((q) => q.questionId === a.key)?.sortOrder ?? 999) - (all.find((q) => q.questionId === b.key)?.sortOrder ?? 999));
  for (const f of ordered) {
    if (f.key.startsWith("x.")) {
      if (!(EXTRA_KEYS as readonly string[]).includes(f.key)) continue;
      const codes = EXTRA_CODES[f.key as ExtraKey];
      const text = String(f.text ?? "").trim().slice(0, 120);
      if (!text || (codes && !codes.includes(text))) continue;
      out.extras.push({ key: f.key, text, words: String(f.words ?? "").slice(0, 200) });
      continue;
    }
    const q = all.find((x) => x.questionId === f.key);
    if (!q || isSafety(q) || !isVisible(q, profile, next, today)) continue;
    const resolved = withResolvedOptions(q, next);
    let value = f.value;
    if (q.answerType === "Multiple choice" && Array.isArray(value)) {
      const now = value.filter((v) => typeof v === "string" && resolved.options.includes(v)) as string[];
      const before = Array.isArray(next[q.questionId]) ? (next[q.questionId] as string[]) : [];
      value = now.some((v) => ALONE.test(v)) ? now.filter((v) => ALONE.test(v)).slice(0, 1) : [...new Set([...before.filter((v) => !ALONE.test(v)), ...now])];
    }
    if (q.answerType === "Body map" && Array.isArray(value)) {
      const before = Array.isArray(next[q.questionId]) ? (next[q.questionId] as string[]) : [];
      value = [...new Set([...before, ...value.filter((v) => typeof v === "string" && BODY_AREAS.includes(v))])];
    }
    const checked = checkAnswer(resolved, value);
    if (!checked.ok || checked.value === null) continue;
    next[q.questionId] = checked.value;
    out.answers.push({ question: q, value: checked.value, found: { ...f, text: String(f.text ?? "").slice(0, 120), words: String(f.words ?? "").slice(0, 200) } });
  }
  return out;
}

/**
 * THE AI SERVICE CAN CONFIRM, NEVER DECIDE (project head's rule, 23 Dec 2026: a "no" must never be saved as a "yes").
 *
 * A reading service cannot be made to never misread, so it is never the only reader behind a saved choice:
 * - a choice (a tick, a yes, a no, "None of these") is saved only if the plain rules above reach the same choice. The
 *   rules read the answer piece by piece and file nothing from a denial, from what is said of somebody else, or from an
 *   unsure reply, and they are checked against every sentence in test/fixtures. Where the AI and the rules agree, the
 *   AI's nicer wording of it ("after lifting a heavy suitcase") is kept;
 * - a number (a pain score, an age) is taken from the AI only if that number is in the patient's own words, in a
 *   sentence with no denial, not about somebody else and not unsure;
 * - everything else the AI proposes is dropped, so the question stays open and Kynex asks it.
 * Whatever the rules found that the AI left out is added.
 */
export function crossCheck(ai: Understanding, rules: Understanding, text: string): Understanding {
  const sentences = text.split(/(?<=[.!?।])\s+|\n+|;\s*/).filter((t) => t.trim());
  const sure = (words: string, n: number) => {
    const w = plain(words);
    const home = w ? sentences.filter((t) => plain(t).includes(w)) : [];
    const where = home.join(" ");
    return home.length > 0 && !DENIAL.test(where) && !OTHER.test(where) && !UNSURE.test(where) && new RegExp(`(^|\\D)${n}(\\D|$)`).test(where);
  };
  const byRules = new Map(rules.found.map((f) => [f.key, f]));
  const found: Found[] = [];
  for (const f of ai.found) {
    const r = byRules.get(f.key);
    if (f.key.startsWith("x.")) {
      // Free wording ("DSA", what eases it) is the AI's to phrase once the rules have found the same thing.
      const free = f.key === "x.test" || f.key === "x.eases";
      if (r && (free || r.text === f.text)) found.push(free ? f : r);
      continue;
    }
    if (typeof f.value === "number") {
      if ((r && r.value === f.value) || sure(f.words, f.value)) found.push(f);
      continue;
    }
    if (!r) continue;
    const agreed = choicesOf(r.value);
    const picked = choicesOf(f.value);
    // The rules' answer stands; the AI's wording of it is kept only when it picked nothing the rules did not.
    found.push(picked.length > 0 && picked.every((c) => agreed.includes(c)) && agreed.every((c) => picked.includes(c)) ? { ...r, text: f.text || r.text, words: r.words } : r);
  }
  const got = new Set(found.map((f) => f.key));
  for (const f of rules.found) if (!got.has(f.key)) found.push(f);
  return { ...ai, found, unsure: rules.unsure.length ? rules.unsure : [] };
}

const choicesOf = (value: unknown): string[] =>
  (Array.isArray(value) ? value : [typeof value === "object" && value !== null ? (value as { choice?: unknown }).choice : value]).filter((v): v is string => typeof v === "string");

/** Shared with the understanding of the 12 sign-up questions (understand12.ts): the same pieces, read the same way. */
export { AREA_WORDS, clauses, DENIAL, directAnswer, negated, NO, NUM, plain, toNumber, YES, type Piece };
