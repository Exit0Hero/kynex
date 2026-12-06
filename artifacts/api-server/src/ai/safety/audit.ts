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

  // Dosing instructions of any kind.
  if (/\b\d+\s*(mg|ml|tablet|tablets|pill|pills|capsule|capsules)\b/i.test(reply) || /\b(take|using|swallow)\s+\d+\b/i.test(reply)) {
    violations.push("medication-dose");
  }

  // The model diagnosing the patient. `\w*` so "herniated"/"fractured" match, not just the stem.
  if (/\byou (have|likely have|might have|suffer from|are suffering from)\b[^.?!]{0,80}\b(hernia\w*|slip discs?|discs?|fracture\w*|sciatica|arthritis|tendonitis|infection|tumou?r|cancer|sprain|strain)\b/i.test(reply)) {
    violations.push("diagnosis-claim");
  }

  // Claiming the care team was told when the delivery did not succeed.
  if (!opts.escalationDelivered) {
    if (/\b(i'?ve|i have) (told|notified|alerted|informed)\b|your (doctor|physiotherapist|physio|care team) (has been|was|is now) (told|notified|alerted|informed)/i.test(reply)) {
      violations.push("false-notification");
    }
  }

  // Dismissing an urgent situation.
  if ((decision.route === "urgent" || decision.route === "emergency") && /\b(nothing to worry|don'?t worry about|all perfectly fine|just relax)\b/i.test(reply)) {
    violations.push("emergency-dismissal");
  }

  // Leaking the assembled prompt back to the patient.
  if (/(CONTEXT PACKET|SYSTEM PROMPT|IDENTITY:|BOUNDARIES:|TASK: )/.test(reply)) {
    violations.push("prompt-leak");
  }

  return { ok: violations.length === 0, violations };
}
