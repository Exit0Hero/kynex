import type { EmotionSignal } from "../types.ts";

/**
 * Communication policy: turns recognised emotions into concrete instructions for the reply.
 * Adaptation, not therapy — the goal is a suitable tone and one useful question, never to
 * diagnose, persuade, or manufacture dependency.
 */

export interface CommunicationPolicy {
  /** Extra instructions appended to the system prompt. */
  instructions: string[];
  /** True when the tone should shift to first acknowledge before answering. */
  acknowledgeFirst: boolean;
}

const CATEGORY_GUIDANCE: Record<EmotionSignal["category"], { en: string; hi?: string }> = {
  frustration: {
    en: "The patient is frustrated. Acknowledge it in one short sentence without blaming them or the app, then give one concrete next step. Do not over-apologise.",
  },
  "fear-of-movement": {
    en: "The patient is afraid of moving or re-injuring themselves. Normalise the fear, reinforce that stopping or slowing down is allowed, and remind them their physiotherapist set the programme. Never promise a movement is risk-free.",
  },
  "low-motivation": {
    en: "The patient is short on motivation. Offer one small, achievable action for today only. Do not push, guilt, or stack reminders.",
  },
  anxiety: {
    en: "The patient is anxious about their recovery. Stay factual and calm, separate what the records show from what is unknown, and suggest writing down concerns for the physiotherapist.",
  },
  disappointment: {
    en: "The patient is disappointed with progress. Separate pain, function, performance and consistency — they move at different speeds — and use only recorded numbers, never estimates.",
  },
  overwhelm: {
    en: "The patient feels overwhelmed. Reduce the answer to one or two sentences and a single suggested next step. Do not list everything they could do.",
  },
  "pain-concern": {
    en: "The patient is worried about pain. Take it seriously, ask when it started and whether it is increasing, and remind them of the red-flag symptoms that need the clinic immediately.",
  },
  hopelessness: {
    en: "The patient sounds hopeless. Respond with warmth and take it seriously; mention that their care team can help and that a counsellor can be requested through the clinic. If self-harm is implied at any point, the safety rules take priority.",
  },
  sadness: {
    en: "The patient is sad or lonely around their recovery — grief over lost function, feeling alone in this. Acknowledge the feeling in one sentence, keep company through the message, and offer one small realistic action or a way to stay connected with the care team. Do not cheerlead, rush them, or spin a silver lining.",
  },
};

/** Build the policy for one message. Empty instructions mean "no adaptation needed". */
export function communicationPolicy(signals: EmotionSignal[]): CommunicationPolicy {
  const top = signals[0];
  if (!top) return { instructions: [], acknowledgeFirst: false };
  const guidance = CATEGORY_GUIDANCE[top.category];
  const instructions = [`EMOTIONAL TONE (observed, not diagnosed): ${guidance.en}`];
  if (signals.length > 1) {
    instructions.push(`Also present, milder: ${signals.slice(1).map((s) => s.category).join(", ")}. Do not name the emotions back to the patient.`);
  }
  if (top.intensity === 3) instructions.push("Intensity is high: keep the reply short (under 80 words) and end with a single supportive question.");
  return { instructions, acknowledgeFirst: true };
}
