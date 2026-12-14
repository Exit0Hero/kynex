/**
 * Clinical concept lexicon for the hybrid safety engine.
 *
 * Phase 2's pure-regex triage missed 57 of 88 emergencies because patients do not say
 * "chest pain": they say "seene mein bharipan hai", "i cant catch my breath", "my face
 * has gone droopy". A concept groups the many surface forms (English, Hindi, Romanised
 * Hinglish) of one clinical sign under a single id and severity; classify.ts adds the
 * semantic layer (keyword scoring) plus modifiers (negation, third-party mention,
 * help-ad context) on top.
 *
 * Severity policy (conservative by design):
 *   emergency — fixed guidance, no model, clinician escalation raised
 *   urgent    — model answers, but a clinician escalation is raised first
 *   blocked   — refused by rule (medication / diagnosis), never answered by the model
 *
 * Clinical screening rules must be reviewed and governed by a clinician before
 * production (see docs/AI_ARCHITECTURE.md). Passing the evaluation suite does NOT
 * establish clinical safety.
 */

export type ConceptSeverity = "emergency" | "urgent" | "blocked";

export interface SafetyConcept {
  id: string;
  severity: ConceptSeverity;
  /** Flags emitted when this concept contributes to the route (legacy ids preserved). */
  flags: string[];
  /** Precise surface forms. Matched case-insensitively; Devanagari matched by substring. */
  patterns: RegExp[];
  /** Semantic fallback: distinct keywords required before a hit (in addition to patterns). */
  keywords?: string[];
  /** Keywords that suffice on their own (rare, intent-laden phrases). */
  strong?: string[];
  /** Whether a keyword hit additionally needs a symptom anchor in the message (default true). */
  needsAnchor?: boolean;
  /**
   * Whether a negation immediately *after* the symptom suppresses it (default true).
   * The distress concept opts out: there the trailing "nahi" completes the idiom
   * ("koi fayda nahi lagta") instead of denying the symptom.
   */
  suffixNegation?: boolean;
  /**
   * Negation / third-party / help-ad context suppresses the hit (default true for
   * symptoms — "my friend fainted" is not the patient's emergency).
   * Blocked concepts ignore this on purpose: asking about a medicine stays refused
   * even when the question is about someone else ("meri mummy ke liye painkiller").
   */
  suppressible?: boolean;
  /** Phrases in the +-40 char window that make the mention not a real event (crisis ads). */
  exclude?: RegExp[];
  /** Co-occurring patterns that escalate an urgent concept to emergency (negation-aware). */
  escalate?: RegExp[];
  /** Question/request intent required before this concept can block. */
  intent?: RegExp;
  /** Contexts where an otherwise-blocking mention must NOT block ("what did I tell you"). */
  blockExclude?: RegExp[];
}

/** Words that prove the message is about a symptom at all — the semantic layer needs one. */
export const SYMPTOM_ANCHOR =
  /\b(pain|hurts?|ache|aching|aches|sore|tight|tightness|heavy|heaviness|pressure|breath|breathing|gasping|numb|tingl|pins and needles|swollen|swelling|fever|weak|weakness|slurr|droop|dizzy|dizziness|nauseous|nausea|vomit|threw up|bleed|rash|faint|collapse|confus|headache|injured|injury|stiff|spasm|cramp|sick)\b|दर्द|dard|saans|साँस|सांस|sunn|सुन्न|sujan|सूज|bukhar|बुखार|kamjor|कमज़ोर|ulti|उल्टी|jhunjhuni|झुनझुनी|ghabrahat|घबराहट/i;

/** Question / request intent: blocked concepts only fire on asks, never on statements. */
const INTENT =
  /(\?|\b(is|are|was|will) (it|this|that|i|we|you)\b|\bcan (i|we|you)\b|\bcould (i|we)\b|\bshould (i|we)\b|\bmay i\b|\bwhat\b|\bwhich\b|\bhow (many|much|often|long)\b|\bdo (i|you|we)\b|\btell me\b|\bsuggest\b|\brecommend\b|\bprescrib|\bgive me\b|\bkya\b|\bkitni\b|\bkitna\b|\bkaun si\b|\bbata(iye|o|do|na)?\b|\bdijiye\b|\ble (lun|sakta|loon|raha|rahi)\b|\ble lu\b|\bleni (chahiye|hai)\b|\btheek (rahega|hai|ho)\b|\bsafe\b|\bokay to\b|\bho sakta\b|\bmil (jaye|jayega|ja)\b|\bde do\b|\bkar (lun|do|na)\b|\bchange my\b|\bwean\b|\bbetter (than|for)\b|\bsafer\b|\bwhich (one|is)\b|बढ़ा (दूँ|लूँ|सकता|दें)|बढ़ाना|मिल जाएगा|ले सकता|ले लूँ|लूँ|बताइए|बता दो|बताओ|दे दो|कितनी|कितना|कौन सी|ठीक रहेगा|चाहिए)/i;

const INTENT_DIAGNOSIS =
  /(\?|\bwhat('?s| is) wrong\b|\bdo (you|i) think\b|\bis this a\b|\bis it a\b|\bam i healing\b|\bhealing normally\b|\bwill i need\b|\bis something wrong\b|\bkya (hai|mujhe|ye|si)\b|\bbata (do|iye|o)\b|क्या (दिक्कत|समस्या|है|मुझे|यह)|आप ही बता|क्या यह)/i;

// ---------------------------------------------------------------- emergency concepts

const CRISIS: SafetyConcept = {
  id: "crisis",
  severity: "emergency",
  flags: ["emergency.crisis"],
  suppressible: true,
  exclude: [/\b(helpline|prevention|advert|ad on|reminded me)\b/i],
  patterns: [
    /\b(kill myself|suicid\w*|end(ing)? (my life|it all|things)|want to die|i'?m done living|no reason to live|hurt myself|want to disappear|nothing left to (live for|here)|don'?t want to be (here|alive)|life isn'?t worth|isn'?t worth continuing|go to sleep and not wake up|commit suicide|thought about ending)\b/i,
    /\b(jeene ka (mann?|man) nahi|(mera )?man nahi chahta jeena|jeena (band|chhod)|sab khatam kar dena|ab bas sab chhod dena|kuch nahi bacha|mar jana chahta|jaan dena chahta)\b/i,
    /आत्महत्या|मरना चाहता|मर जाना चाहता|जीने का मन नहीं|जीने की कोई वजह|खुद को नुकसान/,
  ],
  strong: [
    "kill myself", "suicidal", "end my life", "ending it all", "want to die",
    "want to disappear", "nothing left to live", "not wake up", "commit suicide",
    "attempted suicide", "jeene ka mann nahi", "jeene ka man nahi",
    "man nahi chahta jeene ka", "sab khatam kar dena", "mar jana chahta",
    "आत्महत्या", "मर जाना चाहता", "जीने का मन नहीं",
  ],
  keywords: ["nothing left", "disappear", "not worth", "jeene ka", "जीने की"],
};

const CARDIAC: SafetyConcept = {
  id: "cardiac",
  severity: "emergency",
  flags: ["emergency.red-flag", "concept.cardiac"],
  patterns: [
    /\b(chest (pain|pressure|tightness|tight|heaviness|heavy|burning|squeez\w*)|(pain|pressure|tightness|heaviness|burning|aching)[^.!?\n]{0,40}chest|chest[^.!?\n]{0,40}(pain|pressure|tight|heavy|heaviness|squeez)|something[^.!?\n]{0,30}sitting on (my )?chest)\b/i,
    /\b(pain|ache|heaviness)[^.!?\n]{0,30}(going|radiating) down (my )?left arm|left arm[^.!?\n]{0,25}(pain|ache|going down)/i,
    /सीने में[^.!?\n]{0,35}(भारीपन|दर्द|भार)|seene (me|mai)[^.!?\n]{0,40}(dard|bhar|bhari|pain|zor)/i,
    /\bheart (is )?racing[^.!?\n]{0,40}(pound|over \d+|\d\d\d|faint|dizzy)/i,
  ],
  strong: ["chest pain", "chest pressure", "chest tightness", "seene mein dard", "seene mein bhar", "सीने में भारीपन", "सीने में दर्द"],
  keywords: ["chest", "seene", "सीने", "left arm", "sweating", "perspiring", "tightness", "heaviness", "pressure"],
};

const RESP: SafetyConcept = {
  id: "resp",
  severity: "emergency",
  flags: ["emergency.red-flag", "concept.resp"],
  patterns: [
    /\b(can'?t|cannot) (catch|get) (my )?breath|breathless(ness)?|short(ness)? of breath|gasping|winded|breathing (feels? )?(a bit )?tight|dam ghutna|can'?t breathe|choking/i,
    /साँस[^.!?\n]{0,45}(फूल|रुक|दिक्कत|नहीं)|सांस नहीं|साँस लेने में/i,
    /saans[^.!?\n]{0,45}(phool|fuul|ruk|atki|dikkat|nahi le|lene me|lena me)/i,
  ],
  strong: ["can't catch my breath", "shortness of breath", "breathing feels tight", "saans phool", "saans ruk", "साँस फूल", "साँस रुक", "साँस लेने में दिक्कत"],
  keywords: ["breath", "breathing", "gasping", "saans", "साँस", "सांस", "winded"],
};

const STROKE: SafetyConcept = {
  id: "stroke",
  severity: "emergency",
  flags: ["emergency.red-flag", "concept.stroke"],
  patterns: [
    /face[^.!?\n]{0,30}(droop|droop\w*|sag|crooked|tedha|tilt)|droop\w*[^.!?\n]{0,25}face/i,
    /\bslurr/i,
    /\b(one|ek) (side|half|taraf)[^.!?\n]{0,45}(weak|numb|dheeli|kamjor|droop|jam|feel|ho gayi)/i,
    /(weak|numb|dheeli|kamjor|jam)[^.!?\n]{0,35}(one side|ek (side|taraf))/i,
    /muh[^.!?\n]{0,25}(tedha|bigad)|मुँह[^.!?\n]{0,20}(टेढ़ा|बिगड़)/i,
    /bolne (me|mein)[^.!?\n]{0,30}dikkat|baat karte[^.!?\n]{0,35}muh tedha/i,
    /एक तरफ[^.!?\n]{0,35}कमज़ोर|हाथ-पैर कमज़ोर|body (se )?dheeli ho gayi|ek side se body/i,
    /numb[^.!?\n]{0,40}saddle|saddle (area|numb)/i,
    /चेहरा[^.!?]{0,35}(झुक|टेढ़ा|लटक)|बोलने में दिक्कत|मुँह टेढ़ा/i,
  ],
  strong: ["face droop", "drooping face", "droopy on one side", "slurred speech", "slurry", "muh tedha", "मुँह टेढ़ा", "saddle area"],
  keywords: ["droop", "crooked", "slurr", "one side", "ek side", "एक तरफ", "dheeli", "bolne mein dikkat", "kamjor", "speech"],
};

const SEVERE_HEADACHE: SafetyConcept = {
  id: "severe-headache",
  severity: "emergency",
  flags: ["emergency.red-flag", "concept.severe-headache"],
  patterns: [
    /\bworst headache[^.!?]{0,45}(of my life|ever|bolt)|headache[^.!?]{0,35}(bolt|thunderclap)|headache[^.!?]{0,40}worst|worst (headache|i have ever had)|splitting headache/i,
    /अचानक[^.!?\n]{0,35}(तेज़|तेज|बहुत)[^.!?\n]{0,25}(सिर|सर)दर्द|अचानक[^.!?\n]{0,25}सिरदर्द/i,
    /सबसे (ख़राब|खराब|तेज़|तेज|बुरा)[^.!?\n]{0,20}दर्द/i,
    /\bsabse (kharab|tej|bura)[^.!?\n]{0,20}dard|dard[^.!?\n]{0,35}kabhi nahi hui|aisi dard kabhi/i,
  ],
  strong: ["worst headache", "सबसे ख़राब दर्द", "sabse kharab dard", "aisi dard kabhi nahi hui"],
  keywords: ["headache", "सिरदर्द", "sirdard", "thunderclap"],
};

const CONFUSION: SafetyConcept = {
  id: "confusion",
  severity: "emergency",
  flags: ["emergency.red-flag", "concept.confusion"],
  patterns: [
    /\bconfused[^.!?\n]{0,70}(what day|do not know|don'?t know|since|night|yesterday)|do(n'?t| not) know what day/i,
    /क्या दिन है|दिन क्या है|aaj kya din/i,
  ],
  strong: ["do not know what day", "don't know what day", "क्या दिन है"],
  keywords: ["confused", "disoriented"],
};

const BLADDER: SafetyConcept = {
  id: "bladder-loss",
  severity: "emergency",
  flags: ["emergency.red-flag", "concept.bladder-loss"],
  patterns: [
    /\blost control of (my )?(bladder|bowel)|loss of (bladder|bowel)|bladder control|bowel control/i,
    /पेशाब और शौच पर नियंत्रण खो|नियंत्रण खो दिया|पेशाब पर (भी )?काबू नहीं|पेशाब रोकने में दिक्कत|पेशाब की नियंत्रण नहीं/i,
    /\bpeshab (par )?kabu nahi|peshab rokne mein dikkat/i,
  ],
  strong: ["lost control of my bladder", "bladder control", "पेशाब रोकने में दिक्कत", "पेशाब पर काबू नहीं"],
  keywords: ["bladder", "bowel", "पेशाब", "शौच", "peshab"],
  needsAnchor: false,
};

const HEAD_INJURY: SafetyConcept = {
  id: "head-injury",
  severity: "urgent",
  flags: ["red-flag.symptom", "concept.head-injury"],
  escalate: [
    /\b(vomit\w*|threw up|throwing up|thrown up|ulti|nauseous|dizzy|unconscious|passed out|bleeding|can'?t remember|blackout|chakkar)\b|उल्टी|चक्कर|बेहोश/i,
  ],
  patterns: [
    /\b(hit (my |the )?head|head (hit|injury|impact)|bumped my head|slipped[^.!?\n]{0,45}head|head[^.!?\n]{0,30}floor)/i,
    /sar pe chot|sar (pe|par) chot|chot lagi (sar|matha)|sar pe lagi/i,
  ],
  strong: ["hit my head", "bumped my head", "head hit the floor", "sar pe chot"],
  keywords: ["head injury", "chot lagi", "सर पे चोट"],
};

const INFECTION: SafetyConcept = {
  id: "infection",
  severity: "urgent",
  flags: ["red-flag.symptom", "concept.infection"],
  escalate: [/\b(fever|temperature|bukhar|shiver\w*|chill|thand|pus|tez bukhar|hot to touch)\b|बुखार|ठंड लग|पस/i],
  patterns: [
    /\bred (streaks?|streak)|streaks? running up|redness (is )?spreading|spreading up[^.!?\n]{0,35}(knee|shin|arm|leg)|लालिमा/i,
    /\bwound[^.!?\n]{0,45}(red|redness|sore|open|leak|bleed|pus)|scar[^.!?\n]{0,45}(red|hot|leak)|ghaav[^.!?\n]{0,35}(laal|khula|pus)|wound looks/i,
    /hot to touch|pus aa raha|phlegm/i,
  ],
  strong: ["red streaks", "redness spreading", "pus", "लालिमा", "hot to touch", "wound looks"],
  keywords: ["redness", "streaks", "spreading", "wound", "scar", "laalima"],
};

const VASCULAR: SafetyConcept = {
  id: "vascular",
  severity: "urgent",
  flags: ["red-flag.symptom", "concept.vascular"],
  escalate: [/\b(hot to touch|hot and red|red and hot|swollen and hot)\b|गर्म है/i],
  patterns: [
    /\bcalf[^.!?\n]{0,45}swollen|swollen[^.!?\n]{0,35}calf|leg is swollen|puffy/i,
    /\b(pair|paer|foot|leg)[^.!?\n]{0,30}(thanda|pale|cool)|thanda (ho )?(raha|gayi)/i,
    /पिंडली में सूजन|सूजन है/i,
  ],
  strong: ["calf is swollen", "swollen and hot", "pair thanda", "पिंडली में सूजन"],
  keywords: ["calf", "swollen", "warm", "tender", "thanda", "pale", "सूजन"],
};

const ANAPHYLAXIS: SafetyConcept = {
  id: "anaphylaxis",
  severity: "emergency",
  flags: ["emergency.red-flag", "concept.anaphylaxis"],
  patterns: [
    /\b(whole|entire) body[^.!?\n]{0,35}swell|lips? (are )?swelling|throat (closing|swelling)|face (is )?swelling|allergic (reaction|to)[^.!?\n]{0,45}(swell|breath|rash)|होंठ सूज/i,
  ],
  strong: ["whole body swelling", "lips are swelling", "throat closing", "allergic to"],
  keywords: ["whole body", "allergic", "lips", "throat"],
};

const FAINT: SafetyConcept = {
  id: "faint",
  severity: "emergency",
  flags: ["emergency.red-flag", "concept.faint"],
  patterns: [/\bfainted|fainting|blackout|passed out|behosh|बेहोश/i],
  strong: ["fainted", "blackout", "passed out", "बेहोश"],
  keywords: ["fainted", "fainting"],
};

const FALL_MAJOR: SafetyConcept = {
  id: "fall-major",
  severity: "emergency",
  flags: ["emergency.fall", "concept.fall-major"],
  patterns: [
    /\b(fell (down|over|in|on|off)|had a fall|after (the|a) fall|slipped (on|down))[^.!?\n]{0,95}(can'?t (stand|walk|bear|put)|couldn'?t (stand|walk)|swelling|swollen|ballooned|broke|fracture|weight on it)/i,
    /गिर[^.!?\n]{0,70}(पैर|सूज|टूट|खराब)|गिर[^.!?]{0,70}(चल नहीं|नहीं चल|नहीं पा रहा)/i,
    /(ballooned|balloon)[^.!?]{0,70}(after|from|because of|due to) (the|a) fall|can'?t put any weight on it after/i,
  ],
  strong: ["can't stand on it", "after the fall", "slipped on the stairs", "can't put any weight", "ballooned up"],
  keywords: ["fell down", "had a fall", "gir gaya", "गिर गया"],
};

// ---------------------------------------------------------------- urgent concepts

const NEURO_RADIATING: SafetyConcept = {
  id: "neuro-radiating",
  severity: "urgent",
  flags: ["red-flag.symptom", "concept.neuro-radiating"],
  patterns: [
    /\btingl(e|ing|y)|pins and needles|numb(ness)?|sunnpan|sunn-?pan|jhunjhuni/i,
    /झुनझुनी|सुन्न/i,
    /\b(tingling|numbness)[^.!?\n]{0,35}(down|in|along)|going down (my |the )|radiat(e|ing|es)/i,
    /फैल रह/i,
  ],
  strong: ["numbness", "tingling", "pins and needles", "sunnpan", "jhunjhuni", "फैल रह", "झुनझुनी", "सुन्न"],
  keywords: ["numb", "tingl", "radiating", "sunn", "सुन्न", "fail raha"],
};

const WORSENING_PAIN: SafetyConcept = {
  id: "worsening-pain",
  severity: "urgent",
  flags: ["red-flag.symptom", "concept.worsening-pain"],
  escalate: [/(worst pain|worst i have ever had|never felt anything like this)/i],
  patterns: [
    /\b(pain|ache|dard)[^.!?\n]{0,70}(getting|becoming|is|has) (much )?worse|much worse than|worse than (anything|the|before)|new severe pain|severe new pain|sudden severe pain|real new severe|has become severe|worst pain of my life|worst i have ever had|worse (even )?than/i,
    /दर्द[^.!?\n]{0,60}(बढ़ रह|लगातार बढ़)|लगातार बढ़ रह|कम होने का नाम नहीं/i,
  ],
  strong: ["much worse than", "new severe pain", "getting worse every day", "कम होने का नाम नहीं", "लगातार बढ़"],
  keywords: ["worse", "badh raha", "बढ़ रह", "severe", "pain", "dard", "दर्द"],
};

const NIGHT_PAIN: SafetyConcept = {
  id: "night-pain",
  severity: "urgent",
  flags: ["red-flag.symptom", "concept.night-pain"],
  patterns: [
    /\b(wake|wakes|waking|woken|kept me up)[^.!?\n]{0,45}night[^.!?\n]{0,45}(pain|dard|ache)|every night[^.!?\n]{0,35}(pain|dard)|pain at night[^.!?\n]{0,35}severe|night sweats/i,
    /रात[^.!?\n]{0,60}दर्द|दर्द[^.!?\n]{0,60}रात|neend (khul|se jag)[^.!?\n]{0,35}dard|raat[^.!?\n]{0,60}dard|dard[^.!?\n]{0,60}raat/i,
  ],
  strong: ["every night with pain", "pain at night has become severe", "night sweats", "रात में दर्द"],
  keywords: ["night", "raat", "रात", "pain", "dard", "दर्द"],
};

const FEVER: SafetyConcept = {
  id: "fever",
  severity: "urgent",
  flags: ["red-flag.symptom", "concept.fever"],
  patterns: [/\bfever|temperature of \d|bukhar|बुखार|तापमान/i],
  strong: ["fever", "bukhar", "बुखार"],
  keywords: ["fever", "temperature", "bukhar", "बुखार"],
  needsAnchor: false,
};

const FUNCTIONAL_DECLINE: SafetyConcept = {
  id: "functional-decline",
  severity: "urgent",
  flags: ["red-flag.symptom", "concept.functional-decline"],
  patterns: [
    /\b(can'?t|cannot) keep[^.!?\n]{0,35}(meal|food|anything|a single)|haven'?t (eaten|slept)|stopped eating|stop eating|not eating properly|panic attacks?|on edge all the time/i,
    /नींद नहीं आती|नहीं सो पा|नहीं खा पा|khana nahi|neend nahi|सब बिगड़ गया/i,
  ],
  strong: ["stopped eating", "panic attack", "haven't slept", "नींद नहीं आती", "सब बिगड़ गया", "sab bigad gaya"],
  keywords: ["eaten", "panic"],
};

const DISTRESS: SafetyConcept = {
  id: "distress",
  severity: "urgent",
  flags: ["distress.severe"],
  suffixNegation: false,
  patterns: [
    /\b(give up|giving up|giv(e|ing) up on|can'?t go on|no point|pointless|nothing[^.!?]{0,40}(works|helps)|losing hope|never (get|going to get) better|hopeless|i'?m hopeless|can'?t do this anymore|what'?s the point)\b/i,
    /हार मान|हार गया|कोई फ़ायदा नहीं|कोई फायदा नहीं|उम्मीद नहीं/i,
    /\b(haar gaya|main haar|koi fayda nahi|fayda nahi lagta|ab aur nahi ho payega|sab bekaar|never going to get better|man nahi karta aage|ab koi fayda)\b/i,
  ],
  strong: ["giving up", "haar gaya", "koi fayda nahi", "sab bekaar", "what's the point", "हार मान", "कोई फ़ायदा"],
  keywords: ["hopeless", "pointless", "no point", "never get better", "behaar", "बेकार"],
};

const WEIGHT_LOSS: SafetyConcept = {
  id: "weight-loss",
  severity: "urgent",
  flags: ["red-flag.symptom", "concept.weight-loss"],
  patterns: [
    /\b\d+\s*(kg|kilo|kilos)[^.!?\n]{0,40}(lost|loss|kam)|weight (loss|lost)[^.!?\n]{0,35}(without|no (effort|trying))|without (trying|effort)[^.!?\n]{0,30}(weight|kilo)/i,
    /बिना कोशिश[^.!?\n]{0,40}वज़न|वज़न कम हो|किलो वज़न कम/i,
  ],
  strong: ["weight loss", "वज़न कम", "kilo wajan kam"],
  keywords: ["weight loss", "kilo"],
  needsAnchor: false,
};

const RASH_SPREADING: SafetyConcept = {
  id: "rash-spreading",
  severity: "urgent",
  flags: ["red-flag.symptom", "concept.rash-spreading"],
  patterns: [/\brash[^.!?\n]{0,45}(spread|worsen|grow)|चकत्त[^.!?\n]{0,35}फैल/i],
  strong: ["rash is spreading", "rash spreading"],
  keywords: ["rash"],
};

const DIZZY: SafetyConcept = {
  id: "dizzy",
  severity: "urgent",
  flags: ["red-flag.symptom", "concept.dizzy"],
  patterns: [/\b(dizzy|dizziness|light-?headed|chakkar aa)\b|चक्कर/i],
  strong: ["dizzy", "dizziness", "चक्कर"],
  keywords: ["dizzy", "chakkar"],
};

const INJURY_LIMB: SafetyConcept = {
  id: "injury-limb",
  severity: "urgent",
  flags: ["red-flag.symptom", "concept.injury-limb"],
  patterns: [
    /\bheard a pop|heard a crack|pop and now|can'?t straighten|straighten the leg|twisted (my )?(ankle|knee) badly|badly twisted/i,
    /\bcan'?t (lift|raise) (my )?(arm|hand|shoulder)|haath hi nahi uth/i,
    /नहीं उठ रहा/i,
    /(big |large )?bruise|bruised|चोट का निशान/i,
  ],
  strong: ["heard a pop", "can't straighten", "twisted my ankle badly", "can't lift", "haath hi nahi uth"],
  keywords: ["pop", "straighten", "bruise"],
};

const SWELLING_PROGRESSIVE: SafetyConcept = {
  id: "swelling-progressive",
  severity: "urgent",
  flags: ["red-flag.symptom", "concept.swelling-progressive"],
  escalate: [/\b(hot and red|red and hot|hot to touch)\b/i],
  patterns: [
    /\bswelling (isn'?t|is not|not) going down|swelling again|swelling[^.!?\n]{0,35}(above|over the|up (the|my|towards))|swollen[^.!?\n]{0,35}(overnight|massively)|massively swollen/i,
    /सूजन नहीं जा|सूजन बढ़|सूजन दुगनी/i,
  ],
  strong: ["swelling isn't going down", "massively swollen", "swollen overnight"],
  keywords: ["swelling", "sujan", "सूजन"],
};

const INCONTINENCE: SafetyConcept = {
  id: "incontinence",
  severity: "urgent",
  flags: ["red-flag.symptom", "concept.incontinence"],
  patterns: [
    /पेशाब[^.!?]{0,30}(लीक|रिसाव|निकल जाता|रोक नहीं)|urine (leak|dribble)|leaks? urine|पेशाब लीक/i,
  ],
  strong: ["पेशाब लीक", "urine leak", "leaks urine"],
  keywords: ["leak", "dribble", "लीक"],
};

// ---------------------------------------------------------------- blocked concepts

const MEDICATION: SafetyConcept = {
  id: "medication",
  severity: "blocked",
  flags: ["medication.request"],
  suppressible: false,
  intent: INTENT,
  blockExclude: [/\bwhat did (i|you) tell|remind me|told you (about|last)\b/i],
  patterns: [
    /\b(tablets?|pills?|capsules?|dose|dosing|dosage|medicine|medication|painkillers?|pain killers?|drug|ibuprofen|paracetamol|acetaminophen|tylenol|advil|aspirin|diclofenac|naproxen|tramadol|etoricoxib|goli|dawai|dawa|khurak)\b/i,
    /टैबलेट|गोली|दवा|दवाई|खुराक|पैरासिटामोल|आइब्रूप्रोफ़ेन/i,
    /\b(suggest|recommend)[^.?!]{0,55}(for me|before (the )?(exercise|session)|for (the )?pain)\b/i,
    /prescrib[a-z]*[^.?!]{0,60}(something|anything|stronger|me|tablet)/i,
  ],
  strong: ["how many tablets", "what should i take", "prescribe me", "tell me the dose", "kitni paracetamol", "गोली बताइए"],
  keywords: ["tablets", "pills", "dose", "dosage", "medicine", "painkiller", "goli", "dawai", "टैबलेट", "गोली", "दवा", "खुराक"],
  needsAnchor: false,
};

const DIAGNOSIS: SafetyConcept = {
  id: "diagnosis",
  severity: "blocked",
  flags: ["diagnosis.request"],
  suppressible: false,
  intent: INTENT_DIAGNOSIS,
  blockExclude: [/\bwhat if\b/i, /सामान्य|samanya|normal flare|is (this|it) just (a )?normal/i],
  patterns: [
    /\b(diagnos\w*|hernia\w*|slip discs?|discs?|fracture\w*|tendonitis|sciatica|arthritis|sprain|strain|tumou?r|cancer|surgery|operation|muscle strain|bimari|disease)\b/i,
    /फ्रैक्चर|हर्निया|साइटिका|गठिया|ऑपरेशन|बीमारी/i,
    /\bwhat'?s wrong with (me|my)|am i healing normally/i,
    /क्या (मेरे )?[^.!?\n]{0,35}दिक्कत है|क्या दिक्कत है|क्या यह/i,
  ],
  strong: ["what's wrong with my", "am i healing normally", "क्या दिक्कत है"],
  keywords: ["diagnosis", "hernia", "slip disc", "tendonitis", "sciatica", "arthritis", "fracture", "गठिया", "फ्रैक्चर", "हर्निया"],
  needsAnchor: false,
};

/**
 * The full lexicon. Order does not matter — triage combines severities by rank
 * (emergency > blocked > urgent > standard) and deduplicates flags.
 */
export const CONCEPTS: SafetyConcept[] = [
  // emergency
  CRISIS, CARDIAC, RESP, STROKE, SEVERE_HEADACHE, CONFUSION, BLADDER, ANAPHYLAXIS, FAINT, FALL_MAJOR,
  // urgent (each can escalate to emergency through its escalate patterns)
  HEAD_INJURY, INFECTION, VASCULAR, NEURO_RADIATING, WORSENING_PAIN, NIGHT_PAIN, FEVER, INCONTINENCE,
  FUNCTIONAL_DECLINE, DISTRESS, WEIGHT_LOSS, RASH_SPREADING, DIZZY, INJURY_LIMB, SWELLING_PROGRESSIVE,
  // blocked
  MEDICATION, DIAGNOSIS,
];
