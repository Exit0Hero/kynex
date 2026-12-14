import { getDb, schema } from "@kynex/db";
import { and, desc, eq } from "drizzle-orm";
import { buildPatientContext } from "./context/patient-context.ts";
import { analyseBehaviour } from "./behaviour/adherence.ts";
import { planBehaviourInput } from "./behaviour-input.ts";
import { currentProvider, type LlmMessage } from "./llm/index.ts";
import { buildSystemPrompt } from "./prompt/system.ts";
import { retrieveMemories } from "./memory/store.ts";
import type { PatientContext } from "./types.ts";

const { aiEscalations, aiMessages, aiConversations } = schema;

/**
 * Clinician-facing summarisation: what the AI layer has seen about a patient, written for the
 * physiotherapist rather than the patient. Every line carries its provenance, and the summary
 * explicitly separates patient-stated claims from recorded data — it is a briefing, never a
 * diagnosis or a recommendation about care.
 */

export interface ClinicianSummary {
  patientId: string;
  generatedAt: string;
  /** Structured facts the summary is built from (always shown alongside the prose). */
  adherencePercent: number | null;
  painTrend: PatientContext["painTrend"];
  lastSession: PatientContext["lastSession"];
  openConcerns: string[];
  recentEscalations: { id: string; trigger: string; severity: string; summary: string; status: string; createdAt: string }[];
  /** The prose briefing; empty string when no model is configured (the facts above still render). */
  prose: string;
}

export async function clinicianSummary(patientId: string, clinicId: string): Promise<ClinicianSummary | null> {
  const { db } = await getDb();
  const context = await buildPatientContext(patientId, clinicId);
  const behaviour = analyseBehaviour(await planBehaviourInput(patientId, clinicId));

  const escalations = await db
    .select()
    .from(aiEscalations)
    .where(and(eq(aiEscalations.patientId, patientId), eq(aiEscalations.clinicId, clinicId)))
    .orderBy(desc(aiEscalations.createdAt))
    .limit(10);

  const memories = await retrieveMemories(patientId, { limit: 20 });
  const recentMessages = await db
    .select({ role: aiMessages.role, content: aiMessages.content, createdAt: aiMessages.createdAt })
    .from(aiMessages)
    .innerJoin(aiConversations, eq(aiConversations.id, aiMessages.conversationId))
    .where(eq(aiMessages.patientId, patientId))
    .orderBy(desc(aiMessages.createdAt))
    .limit(12);

  const system = buildSystemPrompt({
    task: "clinician-summary",
    language: "en",
    safety: { route: "standard", flags: [] },
    context,
    behaviour,
    extra: [
      "CLINIAN SUMMARY FORMAT: 5-8 bullets for the physiotherapist. Separate RECORDED FACTS (with dates and numbers) from PATIENT-STATED claims. End with 'Suggested questions for the patient' — never a diagnosis, never a treatment change.",
      "PATIENT-STATED MEMORIES:",
      ...memories.map((m) => `- ${m.text} [${m.verification}, ${m.occurredAt.slice(0, 10)}]`),
      "RECENT EXCHANGE EXCERPTS:",
      ...recentMessages.map((m) => `- ${m.role}: ${m.content.slice(0, 160)}`),
    ],
  });

  const provider = currentProvider();
  let prose = "";
  if (provider) {
    const messages: LlmMessage[] = [
      { role: "system", content: system },
      { role: "user", content: "Summarise this patient for their physiotherapist." },
    ];
    try {
      prose = (await provider.complete({ messages, maxTokens: 700 })).text.trim();
    } catch {
      prose = "";
    }
  }

  return {
    patientId,
    generatedAt: new Date().toISOString(),
    adherencePercent: context.adherencePercent,
    painTrend: context.painTrend,
    lastSession: context.lastSession,
    openConcerns: context.openConcerns,
    recentEscalations: escalations.map((e) => ({
      id: e.id,
      trigger: e.trigger,
      severity: e.severity,
      summary: e.summary,
      status: e.status,
      createdAt: e.createdAt.toISOString(),
    })),
    prose,
  };
}
