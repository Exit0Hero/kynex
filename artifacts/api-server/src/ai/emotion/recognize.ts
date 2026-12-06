import type { EmotionCategory, EmotionSignal, Language } from "../types.ts";

/**
 * Expressed-emotion recognition from the patient's own words. Lexicon + rules only: it reads
 * what was said, never how anyone looks, and it never labels a psychiatric condition — the
 * output is "the patient expressed frustration", which shapes tone, nothing more.
 *
 * English and Hindi (Devanagari plus common Hinglish spellings) both feed the same categories.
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
      /\b(frustrat\w+|so annoying|annoying|fed up|waste[ds]? my time|keeps (happening|failing)|doesn'?t work|useless|again and again|ridiculous|stupid)\b/i,
      /निराश|परेशान|गुस्सा|झुँझलाहट|बेकार की/,
    ],
    strong: [/\b(so fucking|completely|totally) (annoying|useless|frustrating)\b/i, /\bfed up\b/i],
  },
  {
    category: "fear-of-movement",
    patterns: [
      /\b(afraid to (move|bend|twist)|scared to (move|bend|twist|exercise)|fear of (movement|re-injur|reinjur)|worried (it|this|the pain) will (get worse|hurt|harm)|hurt (myself|it more)|worry (that )?i'?ll (damage|break|slip)|too scared|afraid i'?ll)\b/i,
      /डर (लगता|गया)|घबराना|डर है|चोट (लग|जाएगी)|फिर से चोट/,
    ],
    strong: [/\b(terrified|deathly afraid|too scared to)\b/i, /बहुत डर|डर बहुत/],
  },
  {
    category: "low-motivation",
    patterns: [
      /\b(no motivation|don'?t feel like (doing|it)|can'?t be bothered|not in the mood|haven'?t bothered|keep skipping|too lazy|no energy to|don'?t see the point)\b/i,
      /मन नहीं|आलस|करने का मन नहीं|कोई मन नहीं/,
    ],
  },
  {
    category: "anxiety",
    patterns: [
      /\b(anxious|anxiety|worried (sick|about|that)|nervous|panicking|what if (it|this|the pain) gets worse|overthinking|can'?t stop worrying)\b/i,
      /चिंतित|चिंता|घबराहट|बेचैनी|डर सा/,
    ],
    strong: [/\b(panic attack|terrified|so anxious)\b/i],
  },
  {
    category: "disappointment",
    patterns: [
      /\b(disappoint\w+|no improvement|hasn'?t helped|not getting better|no different|same as before|worse than before|still (hurting|in pain)|no progress)\b/i,
      /निराशाजनक|कोई सुधार नहीं|बेहतर नहीं हुआ|पहले जैसा/,
    ],
  },
  {
    category: "overwhelm",
    patterns: [
      /\b(overwhelm\w+|too much to (do|handle)|can'?t cope|can'?t keep up|so much (to do|going on)|falling behind|drowning)\b/i,
      /बहुत ज़्यादा|संभाल नहीं|भारी पड़/,
    ],
  },
  {
    category: "pain-concern",
    patterns: [
      /\b(pain is (worse|bad|terrible|a lot)|hurts (a lot|badly)|pain (went up|increased|got worse)|so much pain|worst pain)\b/i,
      /दर्द (ज़्यादा|तेज़|बढ़|ख़राब)|बहुत दर्द/,
    ],
    strong: [/\b(unbearable|can'?t stand the pain)\b/i],
  },
  {
    category: "hopelessness",
    patterns: [
      /\b(hopeless|no hope|never (get better|improve|recover)|nothing (helps|works)|pointless|give up|can'?t go on|no point)\b/i,
      /उम्मीद नहीं|हार मान ली|कोई फ़ायदा नहीं|बेकार ही है/,
    ],
    strong: [/\b(completely hopeless|totally pointless)\b/i],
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
