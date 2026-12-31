import { getDb, schema } from "@kynex/db";
import { and, eq } from "drizzle-orm";
import { TEST_ACCOUNTS } from "./test-accounts.ts";

const {
  activity,
  appointments,
  aiConversations,
  aiEscalations,
  aiMemories,
  aiMessages,
  basketItems,
  consents,
  orders,
  notifications,
  notificationChoices,
  notificationSettings,
  patientNotes,
  payments,
  mobilityPermissions,
  mobilityTests,
  prescriptions,
  productSuggestions,
  pushDevices,
  questionnaireAnswers,
  safetyFlags,
  scanReports,
  sessions,
  signupSaid,
  subscriptions,
  symptomReports,
  users,
  waitlist,
} = schema;

const TEST_MOBILES = new Set(TEST_ACCOUNTS.flatMap((a) => (a.role === "patient" && a.mobile ? [a.mobile] : [])));

/** A ready-made phase 1 test patient (never a real patient's number). This fork has no open testing. */
export function isTestAccount(mobile: string | null | undefined): boolean {
  return !!mobile && TEST_MOBILES.has(mobile);
}

/**
 * Clears a patient's journey so it can be tried again from the first step: consents, profile step,
 * questionnaire answers and safety stops, sign-up words, scan reports, plan, sessions and results, symptom reports,
 * notes, visits, waiting list, activity, notifications and saved devices, basket, product suggestions, test orders,
 * test payments and the test subscription, the journey and centre chosen in sign-up, and the AI layer's rows about
 * them (memories, threads, messages and escalations — an explicit admin reset is a full wipe, unlike the patient's
 * erasure right, which keeps the escalation safety record). Name, mobile, the assigned doctor and the patient's own
 * Kin contacts stay (this fork seeds no family, so there is nothing to put back).
 */
export async function resetPatientJourney(patientId: string): Promise<void> {
  const { db } = await getDb();
  for (const table of [mobilityTests, mobilityPermissions, productSuggestions, prescriptions, sessions, symptomReports, patientNotes, appointments, waitlist, activity]) {
    await db.delete(table).where(eq(table.patientId, patientId));
  }
  // AI rows first: messages and memories hang off conversations, which hang off the patient.
  for (const table of [aiMemories, aiMessages]) {
    await db.delete(table).where(eq(table.patientId, patientId));
  }
  await db.delete(aiEscalations).where(eq(aiEscalations.patientId, patientId));
  await db.delete(aiConversations).where(eq(aiConversations.patientId, patientId));
  for (const table of [questionnaireAnswers, safetyFlags, signupSaid, scanReports, consents, basketItems, notifications, notificationSettings, notificationChoices, pushDevices]) {
    await db.delete(table).where(eq(table.userId, patientId));
  }
  // Only what the test pay step made. A real order or payment is a record that must stay.
  for (const table of [payments, orders, subscriptions]) {
    await db.delete(table).where(and(eq(table.userId, patientId), eq(table.test, true)));
  }
  await db
    .update(users)
    .set({ journey: null, centreId: null, profileSavedAt: null, questionnaireDoneAt: null, planPromptDismissedAt: null, freshSince: new Date(), updatedAt: new Date() })
    .where(eq(users.id, patientId));
}
