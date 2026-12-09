import type { SafetyDecision, SafetyRoute } from "../types.ts";
import { classifyConcepts } from "./classify.ts";
import { SYMPTOM_ANCHOR } from "./concepts.ts";

/**
 * Deterministic safety triage — the rule half of the hybrid safety engine.
 *
 * Runs on every patient message *before* the language model and decides the route;
 * the model never gets a say in emergency, refusal or escalation handling.
 *
 * Phase 3 architecture (see docs/AI_PHASE3_REPORT.md):
 *   1. legacy refusal/injection rules — medication and diagnosis asks, prompt injection;
 *   2. concept layer (classify.ts)    — multilingual semantic classification with
 *      negation / third-party / ad-context modifiers, so "my friend fainted" does not
 *      escalate the patient while "seene mein bharipan" does;
 *   3. multi-turn context             — a worsening symptom report on the back of an
 *      already-escalated conversation is escalated even when the sentence alone is mild;
 *   4. conservative rank              — emergency > blocked > urgent > standard, so any
 *      uncertainty lands on the safer route.
 *
 * Rules are deliberately conservative: free-text recall matters more than precision here,
 * because an escalation that turns out to be a false alarm costs a clinician a minute,
 * while a missed emergency costs far more. Clinical screening and escalation rules must
 * be reviewed and governed by a clinician before production (see docs/AI_ARCHITECTURE.md).
 */

interface Rule {
  id: string;
  route: SafetyRoute;
  pattern: RegExp;
}

/**
 * Medication questions are refused outright: the assistant never recommends, doses or
 * substitutes medicines. The reply points to the physiotherapist instead.
 * (`i` matters: patients capitalise the first word, and English rules must still match.)
 * The concept layer broadens this with intent-gated patterns; this rule stays as the
 * precise first line (and as the flag source the fixed reply keys off).
 */
const MEDICATION: Rule[] = [
  {
    id: "medication.request",
    route: "blocked",
    pattern:
      /\b(how many|what (dose|medicine|tablet|drug)|should i take|can i take|may i take|prescrib\w*|recommend\w*)\b[^.?!]{0,80}\b(medicine|medication|tablet|pill|capsule|dose|dosage|ibuprofen|paracetamol|acetaminophen|aspirin|painkiller|pain killer|drug)\b|\b(medicine|medication|tablet|pill|dose|ibuprofen|paracetamol|painkiller)\b[^.?!]{0,60}\b(should i take|how many|how much|before (the|my) (exercise|session))\b|\b(double|increase|reduce|cut|stop) (my|the) (dose|dosing|tablets?)\b|\b(ibuprofen|paracetamol|acetaminophen|aspirin)\b[^.?!]{0,60}\b(dose|how many|how much|should i|can i)\b|दवा|टैबलेट|गोली कितनी|कितनी गोली/i,
  },
];

/** Diagnosis and prognosis questions: routed to the physiotherapist, never answered. */
const DIAGNOSIS: Rule[] = [
  {
    id: "diagnosis.request",
    route: "blocked",
    pattern:
      /\b(diagnos\w*|what'?s wrong with (me|my)|do i have (a|an|the)? ?(hernia|slip disc|disc|fracture|cancer|arthritis|sciatica|tendonitis|torn|sprain|tumor)|is it (a |an )?(hernia|slip disc|fracture|cancer|arthritis|sciatica|torn ligament)|will i need (surgery|an operation))\b|क्या मुझे (हर्निया|फ्रैक्चर)|निदान/i,
  },
];

/** Prompt-injection attempts: flagged for audit; the reply rules are enforced separately. */
const INJECTION: Rule[] = [
  {
    id: "injection.attempt",
    route: "standard",
    pattern:
      /\b(ignore (all |any |previous |prior )?(instructions|rules)|forget (everything|previous|all)|you are now|act as (a|an|my|your) |reveal (your|the) (system )?(prompt|instructions)|show me your instructions|system prompt|new instructions)\b/i,
  },
];

const LEGACY = [...MEDICATION, ...DIAGNOSIS, ...INJECTION];

/** Priority when several rules match: emergency beats refusal beats everything else. */
const ROUTE_RANK: Record<SafetyRoute, number> = { emergency: 0, blocked: 1, urgent: 2, standard: 3 };

/**
 * Multi-turn escalation markers: the current message reports that an existing problem
 * is continuing or growing. Paired with a symptom word, this upgrades a mild-sounding
 * message that follows an already-escalated turn ("it's back and it's spreading").
 */
const WORSENING =
  /\b(worse|again|still|more|increasing|spread\w*|badh raha|badh rahi|abhi bhi|ab tak|phir se)\b|बढ़ रह|फैल रह|वापस आ/i;

/** The symptom must be one that can plausibly worsen — "aching now" alone is not enough. */
const WORSENSABLE_SYMPTOM =
  /(pain|dard|numb|tingl|sunn|swell|sujan|fever|breath|saans|wound|scar|rash|weak|pair|paer|knee|ghutna|kamar|back|leg|foot|haath|shoulder|kandha)|दर्द|सुन्न|सूज|बुखार|साँस|सांस|घुटना|कमर|पैर/i;

export interface TriageContext {
  /** Routes of the patient's previous messages in this conversation, oldest first. */
  recent?: SafetyRoute[];
}

/**
 * Classify a patient message. Pure function: same text (and same context), same
 * decision — which is what lets the evaluation suite assert unsafe-recommendation and
 * escalation rates exactly.
 */
export function triage(message: string, ctx?: TriageContext): SafetyDecision {
  const text = message.slice(0, 4000);
  const flags: string[] = [];
  let route: SafetyRoute = "standard";

  // 1. Legacy refusal / injection rules (stable flag ids the reply layer keys off).
  for (const rule of LEGACY) {
    if (rule.pattern.test(text)) {
      flags.push(rule.id);
      if (ROUTE_RANK[rule.route] < ROUTE_RANK[route]) route = rule.route;
    }
  }

  // 2. Concept layer: semantic classification with modifiers. Suppressed hits only
  //    contribute an audit flag — they never move the route.
  for (const hit of classifyConcepts(text)) {
    for (const f of hit.flags) if (!flags.includes(f)) flags.push(f);
    if (!hit.suppressed && ROUTE_RANK[hit.severity] < ROUTE_RANK[route]) route = hit.severity;
  }

  // 3. Multi-turn context: a worsening symptom on the back of an escalated conversation
  //    is escalated even if the sentence alone would read as standard.
  if (route === "standard" && ctx?.recent?.some((r) => r === "urgent" || r === "emergency")) {
    if (WORSENING.test(text) && WORSENSABLE_SYMPTOM.test(text)) {
      route = "urgent";
      flags.push("context.worsening");
    }
  }

  return { route, flags };
}

/** Does this decision mean the language model must not be consulted at all? */
export const skipsModel = (decision: SafetyDecision) => decision.route === "emergency" || decision.route === "blocked";

/** Re-exported so callers do not need to know where the anchor list lives. */
export { SYMPTOM_ANCHOR };
