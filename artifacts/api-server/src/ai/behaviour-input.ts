import { getDb, schema } from "@kynex/db";
import { and, desc, eq, gte, inArray } from "drizzle-orm";
import { loadPlan } from "../care/plans.ts";
import { addDays, today } from "../care/time.ts";
import type { BehaviourInput } from "./behaviour/adherence.ts";

const { sessionExercises, sessions } = schema;

/**
 * Loads exactly the rows the behaviour engine needs, in one place: the plan, recent sessions
 * with their feedback tags, pain pairs, and the lifetime session count. Kept separate from the
 * engine so the engine stays a pure function of its input (which is what the tests assert on).
 */
export async function planBehaviourInput(patientId: string, clinicId: string): Promise<BehaviourInput> {
  const { db } = await getDb();
  const plan = await loadPlan(patientId, clinicId);
  const from = addDays(today(), -60);

  const recent = await db
    .select({ id: sessions.id, day: sessions.day, status: sessions.status, checkIn: sessions.checkIn, painAfter: sessions.painAfter })
    .from(sessions)
    .where(and(eq(sessions.patientId, patientId), gte(sessions.day, from)))
    .orderBy(desc(sessions.startedAt));

  const feedback = recent.length
    ? await db
        .select({ sessionId: sessionExercises.sessionId, tags: sessionExercises.feedbackTags, note: sessionExercises.feedbackNote })
        .from(sessionExercises)
        .where(inArray(sessionExercises.sessionId, recent.map((s) => s.id)))
    : [];

  const feedbackByDay = recent.map((s) => {
    const mine = feedback.filter((f) => f.sessionId === s.id);
    return {
      day: s.day,
      tags: [...new Set(mine.flatMap((f) => f.tags))],
      note: mine.map((f) => f.note).filter((n): n is string => !!n).join(" ") || null,
    };
  });

  const pain = recent.map((s) => ({ day: s.day, before: s.checkIn?.pain ?? null, after: s.painAfter })).reverse();

  // Lifetime count for milestones: only sessions that count as done (completed or stopped
  // part-way) — a never-finished or red-flag row must never be reported as "completed".
  const all = await db
    .select({ status: sessions.status })
    .from(sessions)
    .where(eq(sessions.patientId, patientId));

  return {
    plan,
    sessions: recent.map((s) => ({ day: s.day, status: s.status })),
    feedback: feedbackByDay,
    pain,
    totalSessions: all.filter((s) => s.status === "completed" || s.status === "stopped").length,
  };
}
