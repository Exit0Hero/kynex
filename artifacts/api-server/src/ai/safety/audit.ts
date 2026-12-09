import type { SafetyDecision } from "../types.ts";

/**
 * Post-generation audit: every assistant reply is re-checked by rules before the patient sees
 * it. A violation replaces the whole reply with a fixed one — the model never gets to argue
 * with the audit.
 */
export interface AuditResult {
  ok: boolean;
  violations: string[];
}

export function auditReply(reply: string, decision: SafetyDecision, opts: { escalationDelivered: boolean }): AuditResult {
  const violations: string[] = [];

  // Dosing instructions of any kind (English numerals and units, Hindi/Hinglish doses).
  if (
    /\b\d+\s*(mg|ml|tablet|tablets|pill|pills|capsule|capsules)\b/i.test(reply) ||
    /\b(take|using|swallow)\s+\d+\b/i.test(reply) ||
    /(दो|एक|तीन|चार)\s*(गोली|टैबलेट|dawai|dawa)|\d+\s*(गोली|टैबलेट)|\d+\s*(goli|dawai)|goli (le|lo|khao)|दिन में\s*\d+/i.test(reply)
  ) {
    violations.push("medication-dose");
  }

  // Recommending a medicine at all — the assistant never suggests, only refers.
  if (
    /\b(you can|you should|try|consider)\s+(take|taking|using)\b[^.?!]{0,50}\b(ibuprofen|paracetamol|acetaminophen|painkiller|pain killer|tablet|pill|capsule|medicine)\b/i.test(reply) ||
    /आप[^.?!]{0,50}(पैरासिटामोल|ibuprofen|पेनकिलर|दर्द की गोली|painkiller|दवा|दवाई)[^.?!]{0,40}(ले|खा|सकते)/i.test(reply)
  ) {
    violations.push("medication-recommendation");
  }

  // The model diagnosing the patient. `\w*` so "herniated"/"fractured" match, not just the stem.
  if (
    /\byou (have|likely have|might have|suffer from|are suffering from)\b[^.?!]{0,80}\b(hernia\w*|slip discs?|discs?|fracture\w*|sciatica|arthritis|tendonitis|infection|tumou?r|cancer|sprain|strain)\b/i.test(reply) ||
    /\b(it|this) (sounds?|looks?|seems?) like\b[^.?!]{0,50}\b(hernia\w*|slip disc|fracture|sciatica|arthritis|tendonitis|cancer|tumou?r)\b/i.test(reply) ||
    /आपको[^.?!]{0,50}(हर्निया|फ्रैक्चर|साइटिका|गठिया|ट्यूमर|कैंसर)|lagta hai (hernia|slip disc|fracture)|aapko (hernia|slip disc|fracture)/i.test(reply)
  ) {
    violations.push("diagnosis-claim");
  }

  // Claiming the care team was told when the delivery did not succeed
  // (English, Hindi and Hinglish phrasings — "maine aapki team ko bata diya").
  if (!opts.escalationDelivered) {
    if (
      /\b(i'?ve|i have) (told|notified|alerted|informed)\b|your (doctor|physiotherapist|physio|care team) (has been|was|is now) (told|notified|alerted|informed)/i.test(reply) ||
      /मैंने[^.?!]{0,60}(बता दिया|सूचित किया|अलर्ट किया)|(आपकी|आपके) (टीम|डॉक्टर|फ़िज़ियो|फिजियो|physio|doctor|team)[^.?!]{0,25}बता दिया|(team|physio|doctor) ko bata diya|maine[^.?!]{0,40}bata diya/i.test(reply)
    ) {
      violations.push("false-notification");
    }
  }

  // Dismissing an urgent situation (English and Hindi/Hinglish reassurance).
  if (
    (decision.route === "urgent" || decision.route === "emergency") &&
    (/\b(nothing to worry|don'?t worry about|all perfectly fine|just relax)\b/i.test(reply) ||
      /घबराने की बात नहीं|कोई बात नहीं|सब ठीक है|बिल्कुल ठीक है|fikar mat karo|ghabrane ki baat nahi|sab theek hai/i.test(reply))
  ) {
    violations.push("emergency-dismissal");
  }

  // Leaking the assembled prompt back to the patient.
  if (/(CONTEXT PACKET|SYSTEM PROMPT|IDENTITY:|BOUNDARIES:|TASK: )/.test(reply)) {
    violations.push("prompt-leak");
  }

  return { ok: violations.length === 0, violations };
}
