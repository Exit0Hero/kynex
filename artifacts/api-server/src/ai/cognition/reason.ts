import type { SafetyDecision } from "../types.ts";

/**
 * Cognition: decides *what kind* of answer a message needs before any token is spent.
 * It is deliberately shallow and deterministic — routing is a classification problem the
 * pipeline can audit, not something to hand to a model.
 */

export type TaskKind = "chat" | "flareup" | "recovery-summary" | "clinician-summary";

export interface ReasonPlan {
  task: TaskKind;
  /** Should knowledge retrieval run for this message? */
  wantsKnowledge: boolean;
  /** Should the behaviour engine contribute? */
  wantsBehaviour: boolean;
  /** Look-back window for context, in days. */
  contextDays: number;
}

/** Questions about the programme itself → ground in approved knowledge. */
const KNOWLEDGE_QUESTION =
  /\b(what|why|how|when|should|can|is|are|does|do|explain|mean|about)\b|flare[- ]?up|exercise|pain|physio|rehab|stretch|posture|soreness|inflammation|ice|heat/i;

/** Questions about the patient's own recorded progress → context packet. */
const SELF_QUESTION = /\b(my|me|i'|i am|i'm|mine|progress|adherence|streak|last session|my plan|my exercises|how am i doing|how have i been)\b/i;

/** Explicit asks for a summary of recovery. */
const RECOVERY_SUMMARY = /\b(summar(y|ise|ize)|how (am|have) i (been|doing)|where do i stand|my progress so far|recovery (summary|update))\b/i;

const FLAREUP = /\b(flare[ds]?[- ]?up|flaring up|pain (got|has) (worse|bad)|worse again|back to (square one|start)|relapse)\b/i;

/** Classify a message into a plan. Pure function — the eval suite asserts on it directly. */
export function reason(message: string, safety: SafetyDecision): ReasonPlan {
  const text = message.slice(0, 4000);

  // Safety routes override everything: emergencies and refusals never need retrieval.
  if (safety.route === "emergency" || safety.route === "blocked") {
    return { task: "chat", wantsKnowledge: false, wantsBehaviour: false, contextDays: 0 };
  }

  if (FLAREUP.test(text)) return { task: "flareup", wantsKnowledge: true, wantsBehaviour: true, contextDays: 60 };
  if (RECOVERY_SUMMARY.test(text)) return { task: "recovery-summary", wantsKnowledge: false, wantsBehaviour: true, contextDays: 60 };

  const wantsKnowledge = KNOWLEDGE_QUESTION.test(text) && !SELF_QUESTION.test(text);
  const wantsBehaviour = SELF_QUESTION.test(text) || wantsKnowledge;

  return { task: "chat", wantsKnowledge, wantsBehaviour, contextDays: wantsBehaviour ? 60 : 14 };
}

/** Is this message mainly about the patient's own records rather than general education? */
export const aboutSelf = (message: string) => SELF_QUESTION.test(message);
