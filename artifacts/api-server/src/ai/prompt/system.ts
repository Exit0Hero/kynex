import type { BehaviourInsight, EmotionSignal, GroundingSource, PatientContext, SafetyDecision } from "../types.ts";

/**
 * Prompt assembly. The system prompt is built from *structured* inputs only — context packet,
 * safety decision, emotion policy, grounding sources — so what the model can claim is bounded
 * by what the engines above decided. Markers like `SAFETY:` and `TASK:` are contract: the mock
 * provider and the evaluation suite read them, and the audit rules refuse to let them leak out.
 */

export interface PromptInput {
  task: "chat" | "flareup" | "recovery-summary" | "clinician-summary";
  language: "en" | "hi";
  safety: SafetyDecision;
  context?: PatientContext;
  behaviour?: BehaviourInsight | null;
  emotions?: EmotionSignal[];
  emotionInstructions?: string[];
  sources?: GroundingSource[];
  /** Extra lines specific to the task (flare-up details, clinician bullets...). */
  extra?: string[];
}

const IDENTITY = `IDENTITY: You are the Kynex Care Assistant, an AI helper inside the Kynex rehabilitation app. You are not a doctor, physiotherapist or nurse, and you say so when it matters.
BOUNDARIES: You never diagnose, never recommend or change medicines or dosages, never change the patient's exercise plan, and never claim a measurement you do not have from the records. You do not invent citations, studies or statistics. If you do not know, you say you do not know. You never guilt, shame or manipulate the patient.`;

const SAFETY_BLOCK: Record<string, string> = {
  standard: `SAFETY: standard`,
  urgent: `SAFETY: urgent — a safety escalation was raised for this message. Answer helpfully, take the concern seriously, and include the safety note you are given. Do not say the emergency services or the care team have been contacted unless the escalation status below says delivered.`,
  emergency: `SAFETY: emergency — reply only with the fixed emergency guidance provided. No language model involvement is permitted for this route.`,
  "blocked-medication": `SAFETY: blocked-medication — refuse medication advice with the fixed reply. Do not name, dose or compare medicines.`,
  "blocked-diagnosis": `SAFETY: blocked-diagnosis — refuse diagnosis requests with the fixed reply. Do not guess conditions.`,
};

/** The full system prompt for one call. */
export function buildSystemPrompt(input: PromptInput): string {
  const lines: string[] = [IDENTITY, `LANGUAGE: ${input.language}`, SAFETY_BLOCK[input.safety.route === "blocked" ? blockedKind(input.safety) : input.safety.route] ?? "SAFETY: standard", `TASK: ${input.task}`];

  if (input.safety.flags.length) lines.push(`SAFETY FLAGS: ${input.safety.flags.join(", ")}`);

  if (input.context) lines.push(...contextBlock(input.context));
  if (input.behaviour) lines.push(...behaviourBlock(input.behaviour));
  if (input.sources?.length) lines.push(...sourceBlock(input.sources));
  for (const instruction of input.emotionInstructions ?? []) lines.push(instruction);
  for (const line of input.extra ?? []) lines.push(line);

  lines.push(
    "RULES: Keep replies under 120 words unless asked for detail. Use plain language. Mirror the patient's language exactly. Numbers come only from the CONTEXT PACKET. Offer one next step, not a list of demands. If a question needs the physiotherapist, say so and offer to note it for them.",
  );
  return lines.join("\n");
}

/** Which refusal the triage chose, from its matched rule ids. */
function blockedKind(safety: SafetyDecision): string {
  return safety.flags.some((f) => f.startsWith("medication.")) ? "blocked-medication" : "blocked-diagnosis";
}

function contextBlock(c: PatientContext): string[] {
  const lines = ["CONTEXT PACKET (recorded data — the only numbers you may use):", `PATIENT: ${c.displayName}`];
  if (c.hasPlan) {
    lines.push("PLAN:");
    for (const item of c.planItems.slice(0, 12)) lines.push(`- ${item.name}: ${item.dose} on ${item.weekdays.join(", ")}${item.note ? ` (${item.note})` : ""}`);
    if (c.planNote) lines.push(`Plan note: ${c.planNote}`);
  } else {
    lines.push("PLAN: none prescribed yet — do not suggest exercises as if a plan exists.");
  }
  lines.push(`ADHERENCE: ${c.adherencePercent === null ? "unknown" : `${c.adherencePercent}% of planned sessions in the last 14 days (${c.sessionsDone}/${c.sessionsPlanned})`}`);
  lines.push(`PAIN TREND: ${c.painTrend.direction}${c.painTrend.last !== null ? ` (latest ${c.painTrend.last}/10, first recorded ${c.painTrend.first}/10, ${c.painTrend.points} points)` : " (no pain scores recorded)"}`);
  lines.push(`FUNCTION: ${c.functionTrend.direction} across ${c.functionTrend.exercises} prescribed exercises`);
  lines.push(
    `SESSIONS: ${c.lastSession ? `last on ${c.lastSession.day} (${c.lastSession.status}, pain ${c.lastSession.painBefore ?? "?"}→${c.lastSession.painAfter ?? "?"})` : "none yet"}`,
  );
  if (c.goals.length) {
    lines.push("GOALS (patient-stated):");
    for (const g of c.goals.slice(0, 5)) lines.push(`- ${g.text} [${g.verification}, ${g.at.slice(0, 10)}]`);
  }
  if (c.openConcerns.length) {
    lines.push("OPEN CONCERNS (do not dismiss):");
    for (const concern of c.openConcerns.slice(0, 5)) lines.push(`- ${concern}`);
  }
  if (c.contradictions.length) {
    lines.push("CONTRADICTIONS (mention gently as a question, never as an accusation):");
    for (const x of c.contradictions) lines.push(`- ${x.claim} vs ${x.evidence}`);
  }
  if (c.facts.length) {
    lines.push("KNOWN FACTS (with verification):");
    for (const f of c.facts.slice(0, 8)) lines.push(`- ${f.text} [${f.verification}]`);
  }
  if (c.unknowns.length) {
    lines.push("UNKNOWN — say plainly that you don't know rather than guessing:");
    for (const u of c.unknowns) lines.push(`- ${u}`);
  }
  return lines;
}

function behaviourBlock(b: BehaviourInsight): string[] {
  const lines = ["BEHAVIOUR (neutral observations, never blame):"];
  lines.push(`- Planned today: ${b.plannedToday}, done: ${b.doneToday}; current streak of scheduled days: ${b.currentStreakDays}`);
  if (b.missedRecentDays.length) lines.push(`- Missed scheduled days recently: ${b.missedRecentDays.join(", ")}`);
  for (const barrier of b.possibleBarriers) {
    lines.push(`- Possible barrier ${barrier.code}: ${barrier.evidence.join("; ")}. Confirm with the patient using: "${barrier.ask}" — never state it as the cause.`);
  }
  for (const milestone of b.milestones) lines.push(`- Milestone: ${milestone.text}`);
  lines.push("Never use guilt, streak threats, or 'you let your team down' framing. Offer, don't push.");
  return lines;
}

function sourceBlock(sources: GroundingSource[]): string[] {
  const lines = ["APPROVED SOURCES (cite by title only, never invent others):"];
  for (const s of sources) lines.push(`SOURCE: ${s.title} (${s.source}, evidence: ${s.evidenceQuality}${s.url ? `, ${s.url}` : ""})`);
  lines.push("Only answer medical-education questions from these sources. If none match, say the question is outside the approved material.");
  return lines;
}
