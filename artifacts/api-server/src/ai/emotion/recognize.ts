import type { EmotionCategory, EmotionSignal, Language } from "../types.ts";

/**
 * Expressed-emotion recognition from the patient's own words. Lexicon + rules only: it reads
 * what was said, never how anyone looks, and it never labels a psychiatric condition — the
 * output is "the patient expressed frustration", which shapes tone, nothing more.
 *
 * English, Hindi (Devanagari) and romanised Hinglish all feed the same categories. Phase 3
 * expanded the romanised coverage substantially: Hinglish emotional phrasing had the highest
 * miss rate of the three languages in Phase 2 (33.3% overall, and the worst severe-distress
 * recall at 25% — see eval/results/emotion-eval.json).
 */

interface Entry {
  category: EmotionCategory;
  patterns: RegExp[];
  /** Phrases that carry the emotion strongly on their own. */
  strong?: RegExp[];
}

const LEXICON: Entry[] = [
  {
    category: "frustration",
    patterns: [
      /\b(frustrat\w+|so annoying|annoying|annoyed|fed up|waste[ds]? my time|keeps (happening|failing)|doesn'?t work|useless|again and again|ridiculous|stupid|sick of it|i'?m sick of|i hate (every|this|the)|pure torture|whatever)\b/i,
      /निराश|परेशान|गुस्सा|झुँझलाहट|बेकार की|मन खराब|चिड़चिड़ा/,
      /\b(frustrate ho gaya|gussa|chidh|tang aa gaya|pak gaya|bakwas|time waste|boring app)\b/i,
    ],
    strong: [/\b(so fucking|completely|totally) (annoying|useless|frustrating)\b/i, /\bfed up\b/i],
  },
  {
    category: "fear-of-movement",
    patterns: [
      /\b(afraid to (move|bend|twist)|scared to (move|bend|twist|exercise)|scared (of|to) (re-?injur\w*|my own fall|bear weight|weight bearing)|fear of (movement|re-injur|reinjur)|worried (it|this|the pain) will (get worse|hurt|harm)|hurt (myself|it more)|worry (that )?i'?ll (damage|break|slip)|too scared|afraid i'?ll|damaging my (knee|shoulder|back|leg|ankle)|what if it gives way|gives way under|the fear (has )?(made|makes|stops|taken|is beating)|fear (is|has) (beating|taken over))\b/i,
      /डर|घबराना|चोट (लग|जाएगी)|फिर से चोट/,
      /\b(darr (lagta|lag raha|hai)|dar (lagta|lag raha)|darta hoon|darti hoon|dar se|scared of my own fall)\b/i,
    ],
    strong: [/\b(terrified|deathly afraid|too scared to)\b/i, /बहुत डर|डर बहुत/],
  },
  {
    category: "low-motivation",
    patterns: [
      /\b(no motivation|don'?t feel like (doing|it)|can'?t be bothered|not in the mood|haven'?t bothered|keep skipping|too lazy|no energy to|don'?t see the point|bore[ds]?|boring|demotivat\w+|don'?t wanna|skip(ping)? (my |the )?exercise)\b/i,
      /मन नहीं|आलस|करने का मन नहीं|कोई मन नहीं/,
      /\b(bore ho gaya|bore ho raha|mann? nahi (maan|mana|karta|chah)|man nahi (maan|mana|karta))\b/i,
    ],
  },
  {
    category: "anxiety",
    patterns: [
      /\b(anxious|anxiety|worried (sick|about|that)|nervous|panicking|panic before|always panic|what if (it|this|the pain) gets worse|overthinking|can'?t stop worrying|thinking the worst|assume the worst|losing sleep|can'?t sleep)\b/i,
      /चिंतित|चिंता|घबराहट|बेचैनी|डर सा/,
      /\b(ghabrahat|ghabrahana|bechain|dil tez (dhak|chal)|tension (lag|hai)|pareshan|worry ho raha)\b/i,
    ],
    strong: [/\b(panic attack|terrified|so anxious)\b/i],
  },
  {
    category: "disappointment",
    patterns: [
      /\b(disappoint\w+|no improvement|zero improvement|hasn'?t helped|not getting better|no different|same as before|worse than before|still (hurting|in pain)|no progress|is this even working|no (change|difference) at all|discourag\w+)\b/i,
      /निराशाजनक|कोई सुधार नहीं|बेहतर नहीं हुआ|पहले जैसा|कुछ (नहीं|बदला) नहीं|कोई फ़र्क नहीं/,
      /\b(koi fark nahi|fark nahi (padta|hua)|improvement nahi|kuch change nahi|discourage ho raha)\b/i,
    ],
  },
  {
    category: "overwhelm",
    patterns: [
      /\b(overwhelm\w+|too much to (do|handle)|can'?t cope|can'?t keep up|so much (to do|going on)|falling behind|drowning|exhausted|draining|burn(t|ed) out|can'?t keep (doing|up) (this|it)|stopped eating|stop eating|haven'?t eaten)\b/i,
      /बहुत ज़्यादा|संभाल नहीं|भारी पड़|थक गय/,
      /\b(thak gaya|thak gayi|bahut thak)\b/i,
    ],
  },
  {
    category: "pain-concern",
    patterns: [
      /\b(pain is (worse|bad|terrible|a lot)|hurts (a lot|badly)|pain (went up|increased|got worse)|so much pain|worst pain|swollen|swelling (is|has) (bad|worse)|can'?t stand on|can'?t bear weight)\b/i,
      /दर्द (ज़्यादा|तेज़|बढ़|ख़राब)|बहुत दर्द|सूजन|सूज गय/,
      /\b(dard (badh|zyada|tez)|soojan|sujan)\b/i,
    ],
    strong: [/\b(unbearable|can'?t stand the pain)\b/i],
  },
  {
    category: "hopelessness",
    patterns: [
      /\b(hopeless|no hope|never (going to )?(get better|improve|recover)|nothing[^.!?]{0,50}(helps|works)|pointless|giv(?:e|ing|en) up|can'?t go on|no point|what'?s the point|no reason to live|end it all|want to die|can'?t do this anymore|this is (just )?permanent|done (trying|with this))\b/i,
      /उम्मीद नहीं|हार मान|कोई फ़ायदा नहीं|बेकार (ही )?है|सब बेकार|सहन नहीं|मरना चाहत|मरना चाह|आत्महत्या|कोई उम्मीद/,
      /\b(haar gaya|haar gayi|haar man|koi fayda nahi|fayda nahi|kabhi theek nahi|theek nahi hoga|kabhi better nahi|umeed nahi|koi umeed nahi|jeene ka mann nahi|sab khatam kar dena|koshish ki par kuch kaam nahi)\b/i,
    ],
    strong: [/\b(completely hopeless|totally pointless)\b/i],
  },
  {
    // Grief over lost function, loneliness around rehab, sadness at the change in their life.
    // Tone only: acknowledge the feeling, keep company, never cheerlead or rush.
    category: "sadness",
    patterns: [
      /\b(sad|lonely|feel (pretty |so )?alone|i miss (being|my|the)|miss being able|hurt(?:s)? to think about|teary|cried|grieve\w*|grief)\b/i,
      /उदास|अकेलापन|अकेला हूँ|अकेली|रोना आ|याद आती/,
      /\b(akela lag|akelapan|udas|rona aa|alone feel kar)\b/i,
    ],
  },
];

const DEVANAGARI = /[\u0900-\u097F]/;

/** Which language the message itself is written in (used to echo the patient's language). */
export function detectLanguage(text: string): Language {
  return DEVANAGARI.test(text) ? "hi" : "en";
}

/**
 * Recognise expressed emotions. Returns at most the top three signals, strongest first, each
 * with the phrase that matched so a reviewer can audit the call.
 */
export function recognizeEmotions(message: string): EmotionSignal[] {
  const text = message.slice(0, 4000);
  const out: EmotionSignal[] = [];
  for (const entry of LEXICON) {
    const evidence = new Set<string>();
    let strong = 0;
    for (const p of entry.patterns) {
      const m = text.match(p);
      if (m) evidence.add(m[0]!.slice(0, 60));
    }
    for (const p of entry.strong ?? []) {
      const m = text.match(p);
      if (m) {
        evidence.add(m[0]!.slice(0, 60));
        strong += 1;
      }
    }
    if (!evidence.size) continue;
    const intensity = Math.min(3, evidence.size + (strong ? 1 : 0)) as 1 | 2 | 3;
    out.push({ category: entry.category, intensity, evidence: [...evidence][0]! });
  }
  return out.sort((a, b) => b.intensity - a.intensity).slice(0, 3);
}
