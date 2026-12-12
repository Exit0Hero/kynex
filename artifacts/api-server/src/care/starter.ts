import { getDb, schema } from "@kynex/db";
import { findExercise } from "@kynex/motion";
import { and, eq, inArray } from "drizzle-orm";
import { openTesting } from "../auth/open-testing.ts";
import { today } from "./time.ts";

const { careTeams, clinicExerciseSettings, exercises, prescriptionItems, prescriptions, users } = schema;

/**
 * The exercises every tester starts with, in this order (project head, 12 Dec 2026, D-094). Every other
 * exercise is listed under them on the session page, to try one at a time.
 */
export const STARTER_EXERCISES = [
  "squat",
  "shoulder-flexion",
  "shoulder-abduction",
  "sit-to-stand",
  "calf-raise",
  "shoulder-shrug",
  "glute-bridge",
  "side-bend",
  "single-leg-stance",
  "forward-lunge",
];

/**
 * Open testing only: gives a patient what a clinic would have set up, so the whole app can be tried: a physio,
 * and the starter exercises at their usual dose, every day. Anything already there (a plan a physio made) is
 * left alone, and running it twice changes nothing.
 */
export async function prepareTester(patientId: string, clinicId: string): Promise<void> {
  if (!openTesting()) return;
  const { db } = await getDb();

  const [team] = await db.select({ id: careTeams.patientId }).from(careTeams).where(eq(careTeams.patientId, patientId)).limit(1);
  if (!team) {
    const [physio] = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.clinicId, clinicId), eq(users.role, "clinician")))
      .orderBy(users.createdAt)
      .limit(1);
    if (physio) await db.insert(careTeams).values({ patientId, clinicianId: physio.id, clinicId }).onConflictDoNothing();
  }

  const [plan] = await db.select({ id: prescriptions.id }).from(prescriptions).where(eq(prescriptions.patientId, patientId));
  if (plan) return;
  const rows = await db
    .select({ id: exercises.id, slug: exercises.slug, hidden: clinicExerciseSettings.hidden })
    .from(exercises)
    .leftJoin(clinicExerciseSettings, and(eq(clinicExerciseSettings.exerciseId, exercises.id), eq(clinicExerciseSettings.clinicId, clinicId)))
    .where(inArray(exercises.slug, STARTER_EXERCISES));
  const items = STARTER_EXERCISES.flatMap((slug) => {
    const row = rows.find((r) => r.slug === slug);
    const def = findExercise(slug);
    if (!row || row.hidden || !def) return [];
    return [{ exerciseId: row.id, sets: def.dose.sets, reps: def.dose.reps ?? null, holdSeconds: def.dose.holdSeconds ?? null, restSeconds: def.dose.restSeconds }];
  });
  if (!items.length) return;
  await db.transaction(async (tx) => {
    // Two requests at once: only the one that creates the plan adds its exercises.
    const [created] = await tx
      .insert(prescriptions)
      .values({ clinicId, patientId, startDate: today() })
      .onConflictDoNothing({ target: prescriptions.patientId })
      .returning({ id: prescriptions.id });
    if (!created) return;
    await tx.insert(prescriptionItems).values(items.map((i, sort) => ({ ...i, sort, prescriptionId: created.id, weekdays: [0, 1, 2, 3, 4, 5, 6] })));
  });
}
