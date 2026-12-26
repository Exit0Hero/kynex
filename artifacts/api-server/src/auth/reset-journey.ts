import { getDb, schema } from "@kynex/db";
import { eq } from "drizzle-orm";
import { resetFamily } from "../family/links.ts";
import { openTesting } from "./open-testing.ts";
import { TEST_ACCOUNTS } from "./test-accounts.ts";

const {
  activity,
  appointments,
  consents,
  patientNotes,
  prescriptions,
  questionnaireAnswers,
  safetyFlags,
  scanReports,
  sessions,
  signupSaid,
  symptomReports,
  users,
  waitlist,
} = schema;

const TEST_MOBILES = new Set(TEST_ACCOUNTS.flatMap((a) => (a.role === "patient" && a.mobile ? [a.mobile] : [])));

/** A test patient: one of the ready-made numbers, or, in open testing, anyone who signs in with a mobile number. */
export function isTestAccount(mobile: string | null | undefined): boolean {
  return !!mobile && (openTesting() || TEST_MOBILES.has(mobile));
}

/**
 * Clears a patient's journey so it can be tried again from the first step: consents, profile step,
 * questionnaire answers and safety stops, scan reports, plan, sessions and results, symptom reports, notes, visits,
 * waiting list, activity, family access and cheers, and their own details (name, birthday, gender, city). Only the mobile number and the
 * assigned doctor stay.
 */
export async function resetPatientJourney(patientId: string): Promise<void> {
  const { db } = await getDb();
  for (const table of [prescriptions, sessions, symptomReports, patientNotes, appointments, waitlist, activity]) {
    await db.delete(table).where(eq(table.patientId, patientId));
  }
  for (const table of [questionnaireAnswers, safetyFlags, signupSaid, scanReports, consents]) {
    await db.delete(table).where(eq(table.userId, patientId));
  }
  await db
    .update(users)
    .set({ displayName: "Patient", dateOfBirth: null, gender: null, city: null, homePin: null, journey: null, centreId: null, profileSavedAt: null, questionnaireDoneAt: null, planPromptDismissedAt: null, freshSince: new Date(), updatedAt: new Date() })
    .where(eq(users.id, patientId));
  await resetFamily(patientId);
}
