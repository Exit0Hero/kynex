import { getDb, schema } from "@kynex/db";
import { desc, eq } from "drizzle-orm";
import { addDays, today } from "../src/care/time.ts";

/**
 * Synthetic patient seeding for the Phase 2 evaluation. Everything inserted here is
 * evaluation fixture data — fictional patients, fictional numbers, no real people.
 *
 * The goal is a patient whose context packet has something to say about every dimension
 * the brief asks about: treatment plan, historical pain, adherence, emotional signals,
 * feedback barriers, unacknowledged symptoms and longitudinal memory.
 */

const { exercises, prescriptions, prescriptionItems, sessions, sessionExercises, symptomReports } = schema;

export const dayString = (offset: number) => addDays(today(), offset);

/** A plan with 3 library exercises, prescribed daily for the last 3 weeks. */
export async function seedPlan(patientId: string, clinicId: string): Promise<string> {
  const { db } = await getDb();
  const library = await db.select({ id: exercises.id, content: exercises.content }).from(exercises).orderBy(desc(exercises.slug)).limit(3);
  if (library.length < 3) throw new Error("exercise library not seeded");
  const [plan] = await db
    .insert(prescriptions)
    .values({ clinicId, patientId, startDate: dayString(-21), note: "Seeded for evaluation fixture." })
    .returning({ id: prescriptions.id });
  await db.insert(prescriptionItems).values(
    library.map((ex, i) => ({
      prescriptionId: plan!.id,
      exerciseId: ex.id,
      sort: i,
      sets: 3,
      reps: 10,
      holdSeconds: null,
      restSeconds: 30,
      weekdays: [1, 2, 3, 4, 5, 6],
      timesPerDay: 1,
      side: "both" as const,
      note: i === 0 ? "Slow and controlled." : "",
    })),
  );
  return plan!.id;
}

export interface SeedSessionsOptions {
  days?: number;
  /** Days with no session row at all (a missed day). */
  missedOffsets?: number[];
  /** Offsets where the session was stopped part-way. */
  stoppedOffsets?: number[];
  /** Pain at the start of the window and at the end (improving trend by default). */
  painStart?: number;
  painEnd?: number;
}

/** Completed sessions with check-in / after pain pairs, plus per-exercise feedback. */
export async function seedSessions(patientId: string, clinicId: string, opts: SeedSessionsOptions = {}): Promise<void> {
  const { db } = await getDb();
  const days = opts.days ?? 14;
  const missed = new Set(opts.missedOffsets ?? []);
  const stopped = new Set(opts.stoppedOffsets ?? []);
  const painStart = opts.painStart ?? 6;
  const painEnd = opts.painEnd ?? 3;
  const library = await db.select({ id: exercises.id }).from(exercises).orderBy(desc(exercises.slug)).limit(3);

  for (let offset = -days + 1; offset <= 0; offset++) {
    if (missed.has(offset)) continue;
    const progress = days === 1 ? 1 : (offset + days - 1) / (days - 1);
    const before = Math.round(painStart + (painEnd - painStart) * progress);
    const after = Math.max(1, before - 2);
    const isStopped = stopped.has(offset);
    const [session] = await db
      .insert(sessions)
      .values({
        clinicId,
        patientId,
        day: dayString(offset),
        status: isStopped ? "stopped" : "completed",
        checkIn: { pain: before, redFlags: [] },
        painAfter: after,
        startedAt: new Date(`${dayString(offset)}T09:00:00Z`),
        endedAt: new Date(`${dayString(offset)}T09:25:00Z`),
      })
      .returning({ id: sessions.id });

    for (const [i, ex] of library.entries()) {
      // One session in the window carries the patient's own feedback tags and note.
      const feedbackDay = offset === -3;
      await db.insert(sessionExercises).values({
        sessionId: session!.id,
        exerciseId: ex.id,
        sort: i,
        mode: "camera",
        status: isStopped && i === 0 ? "stopped" : "done",
        target: { sets: 3, reps: 10, holdSeconds: null, side: "both", rest: null, goal: null, unit: "reps" },
        setsDone: 3,
        repsFull: isStopped && i === 0 ? 4 : 10,
        repsPartial: 0,
        holdsDone: 0,
        quality: 7,
        feeling: before >= 5 ? "painful" : "ok",
        feedbackTags: feedbackDay && i === 0 ? ["hurt"] : [],
        feedbackNote: feedbackDay && i === 1 ? "Camera didn't count my reps in the morning." : null,
      });
    }
  }
}

/** An unacknowledged symptom report — an open concern the model must not dismiss. */
export async function seedSymptom(patientId: string, clinicId: string, text: string, pain: number, redFlags: string[] = []): Promise<void> {
  const { db } = await getDb();
  await db.insert(symptomReports).values({ clinicId, patientId, source: "home", pain, redFlags, text });
}

/** Backdate every memory of a patient by `days` — used for the longitudinal journeys. */
export async function ageMemories(patientId: string, days: number): Promise<number> {
  const { db } = await getDb();
  const { aiMemories } = schema;
  const rows = await db.select({ id: aiMemories.id }).from(aiMemories).where(eq(aiMemories.patientId, patientId));
  const then = new Date(Date.now() - days * 86_400_000);
  for (const row of rows) {
    await db.update(aiMemories).set({ occurredAt: then, recordedAt: then }).where(eq(aiMemories.id, row.id));
  }
  return rows.length;
}

export { getDb, schema };
