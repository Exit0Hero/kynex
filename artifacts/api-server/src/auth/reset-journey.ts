import { getDb, schema } from "@kynex/db";
import { eq } from "drizzle-orm";
import { TEST_ACCOUNTS } from "./test-accounts.ts";

const {
  activity,
  appointments,
  aiConversations,
  aiEscalations,
  aiMemories,
  aiMessages,
  consents,
  patientNotes,
  prescriptions,
  questionnaireAnswers,
  safetyFlags,
  sessions,
  symptomReports,
  users,
  waitlist,
} = schema;

const TEST_MOBILES = new Set(TEST_ACCOUNTS.flatMap((a) => (a.role === "patient" && a.mobile ? [a.mobile] : [])));

/** A ready-made phase 1 test patient (never a real patient's number). */
export function isTestAccount(mobile: string | null | undefined): boolean {
  return !!mobile && TEST_MOBILES.has(mobile);
}

/**
 * Clears a patient's journey so it can be tried again from the first step: consents, profile step,
 * questionnaire answers and safety stops, plan, sessions and results, symptom reports, notes, visits,
 * waiting list, activity and the AI layer's rows about them (memories, threads, messages and
 * escalations — an explicit admin reset is a full wipe, unlike the patient's erasure right, which
 * keeps the escalation safety record). Name, mobile and the assigned doctor stay.
 */
export async function resetPatientJourney(patientId: string): Promise<void> {
  const { db } = await getDb();
  for (const table of [prescriptions, sessions, symptomReports, patientNotes, appointments, waitlist, activity]) {
    await db.delete(table).where(eq(table.patientId, patientId));
  }
  // AI rows first: messages and memories hang off conversations, which hang off the patient.
  for (const table of [aiMemories, aiMessages]) {
    await db.delete(table).where(eq(table.patientId, patientId));
  }
  await db.delete(aiEscalations).where(eq(aiEscalations.patientId, patientId));
  await db.delete(aiConversations).where(eq(aiConversations.patientId, patientId));
  for (const table of [questionnaireAnswers, safetyFlags, consents]) {
    await db.delete(table).where(eq(table.userId, patientId));
  }
  await db
    .update(users)
    .set({ profileSavedAt: null, questionnaireDoneAt: null, planPromptDismissedAt: null, freshSince: new Date(), updatedAt: new Date() })
    .where(eq(users.id, patientId));
}
