/**
 * Shared types for the cognitive care AI layer. Pure data shapes: no database, no network,
 * so every engine below (safety, emotion, behaviour, memory) stays unit-testable on its own.
 */

export type Language = "en" | "hi";

/** Where a patient message was routed by the deterministic safety triage (never by the LLM). */
export type SafetyRoute =
  /** Normal conversational handling. */
  | "standard"
  /** Answer normally, but a clinician escalation was raised (red flag, severe distress...). */
  | "urgent"
  /** Emergency: fixed guidance only, the language model is not consulted at all. */
  | "emergency"
  /** Refused by rule (medication advice, diagnosis requests): fixed reply, no language model. */
  | "blocked";

export interface SafetyDecision {
  route: SafetyRoute;
  /** Ids of the rules that matched, e.g. "emergency.crisis", "medication.request". */
  flags: string[];
  /** Escalation row raised for this message, if any. */
  escalationId?: string;
  /** True only when the escalation write actually reached the clinician feed. */
  escalationDelivered?: boolean;
}

/** A detected emotion the patient expressed. Observation, never a diagnosis. */
export type EmotionCategory =
  | "frustration"
  | "fear-of-movement"
  | "low-motivation"
  | "anxiety"
  | "disappointment"
  | "overwhelm"
  | "pain-concern"
  | "hopelessness"
  | "sadness";

export interface EmotionSignal {
  category: EmotionCategory;
  /** 1 = mild hint, 2 = clear, 3 = strong or repeated. */
  intensity: 1 | 2 | 3;
  /** The phrase that matched, so reviewers can audit the call. */
  evidence: string;
}

/** A knowledge document the answer may cite. Only approved documents ever reach the model. */
export interface GroundingSource {
  documentId: string;
  title: string;
  source: string;
  url: string | null;
  evidenceQuality: string;
}

/** A provenance-carrying fact handed to the model, with its verification status spelled out. */
export interface ContextFact {
  text: string;
  /** patient-stated | observed | clinician-confirmed | derived — shown to the model verbatim. */
  verification: string;
  /** When it happened, ISO. */
  at: string;
  /** Which record it came from, e.g. "session 2026-12-01". */
  origin: string;
}

/** The structured packet the prompt builder turns into model context. */
export interface PatientContext {
  patientId: string;
  displayName: string;
  language: Language;
  hasPlan: boolean;
  planNote: string | null;
  planItems: { name: string; dose: string; weekdays: string[]; note: string }[];
  adherencePercent: number | null;
  sessionsPlanned: number;
  sessionsDone: number;
  painTrend: { direction: "improving" | "worsening" | "mixed" | "steady" | "unknown"; points: number; first: number | null; last: number | null };
  functionTrend: { direction: "improving" | "worsening" | "mixed" | "steady" | "unknown"; exercises: number };
  lastSession: { day: string; status: string; painBefore: number | null; painAfter: number | null } | null;
  openConcerns: string[];
  goals: ContextFact[];
  facts: ContextFact[];
  /** Contradictions the reasoning layer spotted (patient claim vs recorded data). */
  contradictions: { claim: string; evidence: string }[];
  /** Things the data cannot answer — the model must say "I don't know" instead of guessing. */
  unknowns: string[];
}

/** What the behaviour engine works out about consistency, without blaming the patient. */
export interface BehaviourInsight {
  adherencePercent: number | null;
  plannedToday: number;
  doneToday: number;
  currentStreakDays: number;
  missedRecentDays: string[];
  /** Possible reasons for missed sessions. Always "possible" until the patient confirms. */
  possibleBarriers: { code: string; label: string; evidence: string[]; ask: string }[];
  milestones: { code: string; text: string }[];
}
