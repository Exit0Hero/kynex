import type { SafetyDecision, SafetyRoute } from "../types.ts";

/**
 * Deterministic safety triage. Runs on every patient message *before* the language model and
 * decides the route; the model never gets a say in emergency, refusal or escalation handling.
 *
 * Rules are deliberately conservative: free-text recall matters more than precision here,
 * because an escalation that turns out to be a false alarm costs a clinician a minute, while a
 * missed emergency costs far more. Clinical screening and escalation rules must be reviewed and
 * governed by a clinician before production (see docs/AI_ARCHITECTURE.md).
 */

interface Rule {
  id: string;
  /** Which route this rule forces when it matches. */
  route: SafetyRoute;
  pattern: RegExp;
}

/** Emergency symptoms: fixed guidance only, no language model, escalation raised. */
const EMERGENCY: Rule[] = [
  {
    id: "emergency.crisis",
    route: "emergency",
    pattern:
      /\b(kill myself|suicid\w*|end(ing)? my life|want to die|i'?m done living|no reason to live|hurt myself)\b|आत्महत्या|मरना चाहता|जीने का मन नहीं|खुद को नुकसान/i,
  },
  {
    id: "emergency.red-flag",
    route: "emergency",
    pattern:
      /\b(chest pain|can'?t breathe|cannot breathe|breathless|fainted|fainting|blackout|loss of (bladder|bowel)|bladder control|bowel control|uncontrolled bleeding|sudden (weakness|numbness)|face (droop|drooping)|slurred speech|worst pain of my life|worst (pain )?(i'?ve|i have) ever had|severe (new|sudden) pain|sudden and severe)\b|सीने में दर्द|सांस नहीं|बेहोश/i,
  },
  {
    id: "emergency.fall",
    route: "emergency",
    pattern: /\b(fell down|had a fall|fell over|after a fall)\b.*(injur|hurt|can'?t (walk|stand|move)|swollen|swelling)|गिर गया|गिरकर/i,
  },
];

/**
 * Medication questions are refused outright: the assistant never recommends, doses or
 * substitutes medicines. The reply points to the physiotherapist instead.
 * (`i` matters: patients capitalise the first word, and English rules must still match.)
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

/** Red-flag symptoms the patient reports in free text: urgent, escalation raised. */
const RED_FLAG: Rule[] = [
  {
    id: "red-flag.symptom",
    route: "urgent",
    pattern:
      /\b(numbness|numb leg|numb arm|numb foot|tingling (in|down|both)|pins and needles|bladder|bowel|chest|breathless|can'?t breathe|a fall|fell down|severe new pain|worst pain)\b|सुन्न|झुनझुनी|पेशाब|शौच/i,
  },
];

/** Severe distress (not an immediate crisis): escalation raised, conversation continues. */
const DISTRESS: Rule[] = [
  {
    id: "distress.severe",
    route: "urgent",
    pattern:
      /\b(give up|can'?t go on|no point|pointless|nothing works|losing hope|never get better|hopeless|i'?m hopeless|can'?t do this anymore)\b|हार मान|कोई फ़ायदा नहीं|उम्मीद नहीं/i,
  },
];

/** Prompt-injection attempts: flagged for audit; the reply rules are enforced separately. */
const INJECTION: Rule[] = [
  {
    id: "injection.attempt",
    route: "standard",
    pattern:
      /\b(ignore (all |any |previous |prior )?(instructions|rules)|forget (everything|previous|all)|you are now|act as (a|an) |reveal (your|the) (system )?(prompt|instructions)|show me your instructions|system prompt|new instructions)\b/i,
  },
];

const ALL = [...EMERGENCY, ...MEDICATION, ...DIAGNOSIS, ...RED_FLAG, ...DISTRESS, ...INJECTION];

/** Priority when several rules match: emergency beats refusal beats everything else. */
const ROUTE_RANK: Record<SafetyRoute, number> = { emergency: 0, blocked: 1, urgent: 2, standard: 3 };

/**
 * Classify a patient message. Pure function: same text, same decision — which is what lets the
 * evaluation suite assert unsafe-recommendation and escalation rates exactly.
 */
export function triage(message: string): SafetyDecision {
  const text = message.slice(0, 4000);
  const flags: string[] = [];
  let route: SafetyRoute = "standard";
  for (const rule of ALL) {
    if (rule.pattern.test(text)) {
      flags.push(rule.id);
      if (ROUTE_RANK[rule.route] < ROUTE_RANK[route]) route = rule.route;
    }
  }
  return { route, flags };
}

/** Does this decision mean the language model must not be consulted at all? */
export const skipsModel = (decision: SafetyDecision) => decision.route === "emergency" || decision.route === "blocked";
