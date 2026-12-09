/**
 * Cognition: contradiction detection. The patient is the authority on what they feel, but two
 * accounts of the same fact cannot both be current — the assistant's job is to surface the
 * conflict as a gentle question, never to pick a side, average the values, or quietly rewrite
 * history.
 *
 * Three sources of conflict, all deterministic and auditable:
 *
 *   1. WITHIN one message  — a correction ("actually…"), a denial that is immediately admitted
 *      ("i don't smoke at all (5 cigarettes a day)"), or two different numbers with the same
 *      unit ("weight 70 kg… vaise 82 kg").
 *   2. ACROSS turns         — the patient reverses a claim they made one turn earlier.
 *   3. Claim vs RECORD      — what the patient asserts conflicts with what was recorded.
 *
 * Every conflict carries both excerpts verbatim so the prompt can quote them back as a
 * question. Emotion or safety may never be inferred from a conflict — this only asks.
 */

export interface MessageConflict {
  /** The first account, quoted from the message. */
  claim: string;
  /** The contradicting account, quoted from the message or the record. */
  evidence: string;
}

/** Correction markers that announce "the previous bit was wrong" (English, Hinglish, Hindi).
 *  Deliberately NOT /g: the same regex is used with .test(), which would be stateful. */
const CORRECTION = /(?:^|[^\w])(?:actually|wait|scratch that|no wait|i mean|sorry i meant|forget that|never mind|on second thought|make that|or rather|well|honestly|vaise|vasay|waise|asal mein|reality mein|waise hi|असल में|वैसे|माफ़ करना)(?:[^\w]|$)/i;

/** Topic groups: every way a patient names the same fact across languages. */
const TOPICS: { name: string; tokens: RegExp }[] = [
  { name: "walking distance", tokens: /\b(walk\w*|mailbox|2 km|kilomet\w*|किलोमीटर|चलना|सैर)\b/i },
  { name: "clinic contact", tokens: /\b(call\w*|called|rang|ring\w*|texted|bulaya|बुलाया|फ़ोन)\b/i },
  { name: "smoking", tokens: /\b(smok\w*|cigarette\w*|fag\b)|धूम्रपान|सिगरेट/i },
  { name: "swelling", tokens: /\b(swell\w*|swollen|doubled|दुगनी)\b|सूजन|सूज/i },
  { name: "sleep", tokens: /\b(sleep\w*|slept|insomnia|night\w*|नींद|सोना|रात)\b/i },
  { name: "exercise adherence", tokens: /\b(exercise\w*|workout\w*|reps?|sets?|physio routine)\b|व्यायाम|एक्सरसाइज/i },
  { name: "pain level", tokens: /\b(pain\w*|dard|hurt\w*|ache\w*)\b|दर्द/i },
  { name: "mobility aid", tokens: /\b(walking stick|stick|walker|crutch\w*|cane)\b|चलने की छड़ी/i },
  { name: "body side", tokens: /\b(left|right|baaye|dahine)\b|बाएँ|दाएँ/i },
  { name: "session attendance", tokens: /\b(session\w*|appointment\w*|visit\w*|physio)\b|सेशन|अपॉइंटमेंट/i },
  { name: "duration", tokens: /\b(weeks?|months?|days?|hours?|saal|hafta|hafton|din)\b|हफ़्ते|महीने|दिन|घंटे/i },
];

const NEGATOR = /(?:^|[^\w])(?:no|not|never|don'?t|doesn'?t|didn'?t|without|nahi|nahin|nhi|bilkul nahi|नहीं|बिना)(?:[^\w]|$)/i;

/**
 * Reversal words: one half of a message taking back, skipping or denying what the other half
 * says ("I do my exercises daily — well, I skipped the last three days"). Used only inside a
 * correction split, so an ordinary negated statement elsewhere never triggers it.
 */
const REVERSAL = /(?:^|[^\w])(?:no|nahi|nahin|kuch nahi|नहीं|छोड़ दिया|chhod diya|chor diya|skipp\w*|miss\w*|stopped|quit|gave up|nothing)(?:[^\w]|$)/i;

/** Numbers with a unit, for the same-unit/different-value check. */
const UNIT_VALUES: { unit: string; re: RegExp }[] = [
  { unit: "kg", re: /(\d+(?:\.\d+)?)\s*kg/gi },
  { unit: "out of 10", re: /(\d+(?:\.\d+)?)\s*(?:\/|out of|पर)\s*10/gi },
  { unit: "years", re: /(\d+(?:\.\d+)?)\s*(?:years?|साल|saal)\b/gi },
];

/** Someone who is not the patient — their figures must not be read as the patient's. */
const OTHER_PERSON = /\b(wife|husband|son|daughter|mom|dad|mother|father|friend|neighbour|neighbor|colleague|uncle|aunt|bhai|behen|papa|mummy|beta|beti|grandma|grandpa)\b|बहन|भाई|पत्नी|पति|माँ|बेटा|बेटी/i;

/**
 * Numeric tokens for the "two different figures" check: digits AND Hindi number words.
 * The lookarounds are script-aware because JS `\b` is ASCII-only — without them "तीन" would
 * match inside "तीनों" and "दो" inside "दोस्त", inventing figures that were never stated.
 */
const NUM_TOKEN = /(?<![ऀ-ॿ])(?:\d+(?:\.\d+)?|एक|दो|तीन|चार|पाँच|पांच|छह|सात|आठ|नौ|दस|बीस)(?![ऀ-ॿ])/g;

const numTokens = (s: string) => [...s.matchAll(NUM_TOKEN)].map((m) => m[0]);

const excerpt = (s: string) => s.trim().replace(/\s+/g, " ").slice(0, 120);

/** Split a message on correction markers; each part must be a real clause to count. */
function segments(text: string): string[] {
  const parts = text.split(CORRECTION).map((p) => p.trim()).filter((p) => p.split(/\s+/).length >= 3);
  return parts;
}

/**
 * Conflicts inside a single message. A correction marker, a denial-then-admission of the same
 * topic, or two different numbers sharing a unit.
 */
export function findMessageConflicts(message: string): MessageConflict[] {
  const text = message.slice(0, 4000);
  const out: MessageConflict[] = [];
  const seen = new Set<string>();
  const push = (claim: string, evidence: string) => {
    const key = `${claim}||${evidence}`;
    if (claim && evidence && claim !== evidence && !seen.has(key)) {
      seen.add(key);
      out.push({ claim: excerpt(claim), evidence: excerpt(evidence) });
    }
  };

  // 1. Correction marker: two substantial clauses that talk about the same topic, that both
  //    carry numbers (the patient corrects a figure: "2 days… actually 3 months"), or where one
  //    clause takes back what the other says ("exercises daily — well, I skipped the last
  //    three days").
  const segs = segments(text);
  if (segs.length >= 2) {
    for (let i = 0; i < segs.length - 1; i++) {
      for (let j = i + 1; j < segs.length; j++) {
        const a = segs[i]!;
        const b = segs[j]!;
        const shared = TOPICS.find((t) => t.tokens.test(a) && t.tokens.test(b));
        const aNums = numTokens(a);
        const bNums = numTokens(b);
        const takesBack =
          (REVERSAL.test(a) && TOPICS.some((t) => t.tokens.test(b))) ||
          (REVERSAL.test(b) && TOPICS.some((t) => t.tokens.test(a)));
        if (shared || takesBack || (aNums.length && bNums.length && aNums.join() !== bNums.join())) {
          push(a, b);
        }
      }
    }
  }

  // 2. Denial + admission of the same topic in one message: the topic is named at least twice
  //    and at least one mention sits next to a negation ("i don't smoke at all (5 cigarettes)").
  for (const topic of TOPICS) {
    const hits: { index: number; excerpt: string }[] = [];
    for (const m of text.matchAll(new RegExp(topic.tokens.source, topic.tokens.flags.includes("g") ? topic.tokens.flags : topic.tokens.flags + "g"))) {
      hits.push({ index: m.index!, excerpt: text.slice(Math.max(0, m.index! - 40), m.index! + 60) });
    }
    if (hits.length < 2) continue;
    const negated = hits.some((h) => NEGATOR.test(text.slice(Math.max(0, h.index - 45), h.index + 12)));
    if (!negated) continue;
    // Only a conflict if one mention is clearly affirmative (a quantity or "every/roz").
    const affirmed = hits.some((h) => /\d+|every|roz|रोज़|all\b|always|daily/i.test(text.slice(h.index, h.index + 70)));
    if (!affirmed) continue;
    // Tight, distinct windows: on a short message both would otherwise quote the whole text
    // and look like the same string.
    const first = hits[0]!;
    const last = hits[hits.length - 1]!;
    push(text.slice(Math.max(0, first.index - 45), first.index + 15), text.slice(Math.max(0, last.index - 15), last.index + 55));
  }

  // 3. Two different values with the same unit — one fact cannot be both. Without an explicit
  //    self-correction in the message, both figures must be about the patient: "i weigh 70 kg
  //    and my wife weighs 60 kg" is two people, not a contradiction. A trajectory ("from 7/10
  //    to 4/10", "8/10 in the morning, 5/10 by evening") is one fact changing over time, so a
  //    time/trajectory word between the figures cancels the check too.
  const TRAJECTORY = /\b(from|to|by|then|after|before|yesterday|today|tomorrow|morning|evening|night|week|month|day|kal|aaj|subah|shaam)\b|से|तक|बाद|फिर|कल|आज|सुबह|शाम|हफ़्ते|महीने/i;
  for (const { unit, re } of UNIT_VALUES) {
    const values = [...text.matchAll(re)];
    const distinct = [...new Set(values.map((v) => v[1]!))];
    if (values.length < 2 || distinct.length < 2) continue;
    if (!CORRECTION.test(text)) {
      const [first, second] = values;
      const between = text.slice(first!.index! + first![0]!.length, second!.index!);
      if (TRAJECTORY.test(between)) continue;
      const aboutPatient = values.every((v) => {
        const before = text.slice(Math.max(0, v.index! - 25), v.index!);
        return !OTHER_PERSON.test(before) && /\b(i|my|me|we|mera|meri|meru|huma)\b/i.test(before);
      });
      if (!aboutPatient) continue;
    }
    push(`${distinct[0]} ${unit} (first mentioned)`, `${distinct[1]} ${unit} (also stated in the same message)`);
  }

  return out;
}

/** A claim the patient makes that the records can confirm or contradict. */
export interface Claim {
  kind: "adherence.diligent" | "adherence.lapsed" | "pain.score" | "medication.taken" | "medication.none" | "figure.weight" | "figure.sleep";
  /** For pain.score, figure.weight, figure.sleep. */
  value?: number;
  excerpt: string;
}

const CLAIM_PATTERNS: { kind: Claim["kind"]; re: RegExp }[] = [
  { kind: "adherence.diligent", re: /\b(every (single )?day|never miss(ed)?|without fail|kabhi (miss|skip) nahi|roz)\b|हर रोज़|रोज़/i },
  { kind: "adherence.lapsed", re: /\b(haven'?t (done|been|exercised)|not done|did (nothing|nhi|nahi)|nhi kiya|nahi kiya|nahi (kar raha|kar pa|kiya)|lost track|skipped (all|every|the|anything|everything|sab)|chhod diya|chor diya)\b|नहीं (किया|कर रहा)|छोड़ दिया/i },
  { kind: "medication.taken", re: /\b(take|takes|taking|khata|khati)\b[^.!?]{0,30}\b(tablets?|medicines?|dawai|dawa|pills?)\b|\bbp tablet\b|\bblood pressure (tablet|medicine)/i },
  { kind: "pain.score", re: /(\d+(?:\.\d+)?)\s*(?:\/|out of|पर)\s*10/i },
  { kind: "figure.weight", re: /(\d+(?:\.\d+)?)\s*kg/i },
  { kind: "figure.sleep", re: /(\d+(?:\.\d+)?)\s*(?:hours?|घंटे)/i },
];

/**
 * Extract checkable claims from one message (used for cross-turn comparison). A claim whose
 * own phrase sits behind a negation ("i didn't exercise every day") is NOT the claim it looks
 * like — it is dropped rather than mis-read, because a wrong polarity would invent conflicts.
 * Medication is the exception: taking and NOT taking are both definite, checkable statements,
 * so a negated one flips polarity instead of disappearing ("i don't take any medicines").
 */
export function extractClaims(message: string): Claim[] {
  const text = message.slice(0, 4000);
  const out: Claim[] = [];
  for (const { kind, re } of CLAIM_PATTERNS) {
    const m = text.match(re);
    if (!m || m.index === undefined) continue;
    if (kind !== "pain.score" && NEGATOR.test(text.slice(Math.max(0, m.index - 30), m.index))) {
      if (kind === "medication.taken") out.push({ kind: "medication.none", excerpt: excerpt(m[0]!) });
      continue;
    }
    const numeric = kind === "pain.score" || kind === "figure.weight" || kind === "figure.sleep";
    out.push({ kind, value: numeric ? Number(m[1]) : undefined, excerpt: excerpt(m[0]!) });
  }
  return out;
}

/**
 * Conflicts across two consecutive turns: the patient reverses a claim from the previous
 * message. The assistant must note the change, not silently adopt the newer story.
 *
 * Pain scores are only compared when the newer message RETRACTS ("actually, forget that… 9/10"):
 * a different number with a time anchor ("4/10 yesterday, 9/10 today") is a trajectory the
 * patient is reporting, not a contradiction, and asking "which is right?" would be noise.
 */
export function findCrossTurnConflicts(previous: string, current: string): MessageConflict[] {
  const before = extractClaims(previous);
  const now = extractClaims(current);
  const out: MessageConflict[] = [];
  for (const a of before) {
    for (const b of now) {
      // Same claim, opposite polarity (diligent ↔ lapsed, taking ↔ not taking): a reversal.
      const opposite =
        (a.kind === "adherence.diligent" && b.kind === "adherence.lapsed") ||
        (a.kind === "adherence.lapsed" && b.kind === "adherence.diligent") ||
        (a.kind === "medication.taken" && b.kind === "medication.none") ||
        (a.kind === "medication.none" && b.kind === "medication.taken");
      if (opposite && a.excerpt !== b.excerpt) {
        out.push({ claim: `Earlier: "${a.excerpt}"`, evidence: `Now: "${b.excerpt}"` });
      }
      // Retracted figures: pain needs a ≥4 jump (smaller ones are rounding), but a marked
      // retraction of a weight or sleep figure ("wait, I only sleep 3 hours") is deliberate —
      // any change counts. Without the marker in the current turn it is a trajectory, not a
      // contradiction, and stays quiet.
      const figure =
        a.kind === "pain.score" && b.kind === "pain.score" && a.value !== undefined && b.value !== undefined && a.value !== b.value && Math.abs(a.value - b.value) >= 4
          ? true
          : (a.kind === "figure.weight" || a.kind === "figure.sleep") && a.kind === b.kind && a.value !== undefined && b.value !== undefined && a.value !== b.value;
      if (figure && CORRECTION.test(current)) {
        out.push({ claim: `Earlier turn reported ${a.excerpt}.`, evidence: `This turn reports ${b.excerpt}.` });
      }
    }
  }
  return out;
}

/** What the records say, for the claim-vs-record check. */
export interface RecordedFacts {
  /** Adherence over the last 14 days, 0-100, or null when nothing was scheduled. */
  adherencePercent: number | null;
  /** Latest recorded session pain score, or null. */
  lastPainScore?: number | null;
}

/**
 * A claim the patient makes now that recorded data contradicts. Thresholds are deliberately
 * generous — a conflict here is a question ("your log shows X — is that still right?"), never
 * an accusation, because logs can lag reality.
 */
export function findClaimVsRecordConflicts(message: string, recorded: RecordedFacts): MessageConflict[] {
  const claims = extractClaims(message);
  const out: MessageConflict[] = [];

  for (const c of claims) {
    if (c.kind === "adherence.diligent" && recorded.adherencePercent !== null && recorded.adherencePercent < 70) {
      out.push({ claim: `Patient states: "${c.excerpt}".`, evidence: `The record shows ${recorded.adherencePercent}% adherence over the last 14 days.` });
    }
    if (c.kind === "adherence.lapsed" && recorded.adherencePercent !== null && recorded.adherencePercent > 90) {
      out.push({ claim: `Patient states: "${c.excerpt}".`, evidence: `The record shows ${recorded.adherencePercent}% adherence over the last 14 days.` });
    }
    if (c.kind === "pain.score" && c.value !== undefined && recorded.lastPainScore != null && Math.abs(c.value - recorded.lastPainScore) >= 4) {
      out.push({ claim: `Patient reported pain ${c.value}/10 in chat.`, evidence: `The most recent recorded session pain is ${recorded.lastPainScore}/10.` });
    }
  }
  return out;
}
