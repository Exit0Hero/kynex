import { getDb, schema } from "@kynex/db";
import { and, desc, eq, gte, inArray } from "drizzle-orm";
import { adherence, adherencePercent } from "../../care/insights.ts";
import { loadPlan, type PlanDto } from "../../care/plans.ts";
import { sessionRows } from "../../care/reports.ts";
import { addDays, today } from "../../care/time.ts";
import { memoriesByLayer } from "../memory/store.ts";
import type { ContextFact, PatientContext } from "../types.ts";

const { sessions, sessionExercises, symptomReports, users } = schema;

/**
 * The patient-context packet: everything the reasoning layer is allowed to know about a
 * patient, assembled from *recorded* data only. Each fact carries its verification status and
 * origin so the prompt can present it honestly, and the packet explicitly lists the questions
 * the data cannot answer (the model must say "I don't know" rather than improvise).
 *
 * Nothing here is inferred from the conversation: claims live in memory as `patient-stated`
 * and are shown as claims, never as facts.
 */
export async function buildPatientContext(patientId: string, clinicId: string): Promise<PatientContext> {
  const { db } = await getDb();
  const [user] = await db
    .select({ displayName: users.displayName })
    .from(users)
    .where(eq(users.id, patientId));
  const plan = await loadPlan(patientId, clinicId);
  const t = today();
  const from = addDays(t, -60);

  const recent = await db
    .select()
    .from(sessions)
    .where(and(eq(sessions.patientId, patientId), gte(sessions.day, from)))
    .orderBy(desc(sessions.startedAt));
  const rows = await sessionRows(recent);
  const days = adherence(plan, recent, addDays(t, -14), t);
  const pct = adherencePercent(days);

  // Per-exercise feedback tags (barriers the patient marked during sessions).
  const feedback = recent.length
    ? await db
        .select({ day: sessions.day, tags: sessionExercises.feedbackTags, note: sessionExercises.feedbackNote })
        .from(sessionExercises)
        .innerJoin(sessions, eq(sessions.id, sessionExercises.sessionId))
        .where(inArray(sessionExercises.sessionId, recent.map((s) => s.id)))
    : [];

  const symptoms = await db
    .select()
    .from(symptomReports)
    .where(eq(symptomReports.patientId, patientId))
    .orderBy(desc(symptomReports.createdAt))
    .limit(10);

  const memories = await memoriesByLayer(patientId);

  // Pain trend across the last sessions that recorded both ends of a session.
  const painPoints = rows
    .filter((r) => r.painBefore !== null || r.painAfter !== null)
    .map((r) => ({ day: r.day, before: r.painBefore, after: r.painAfter }))
    .reverse();
  const painTrend = trendOf(painPoints.map((p) => (p.after ?? p.before)!));

  // Adherence trend: compare the last 7 scheduled days with the 7 before that.
  const recent7 = days.slice(-7);
  const prev7 = days.slice(-14, -7);
  const rate = (list: typeof days) => {
    const planned = list.reduce((a, d) => a + d.planned, 0);
    return planned ? list.reduce((a, d) => a + Math.min(d.done, d.planned), 0) / planned : null;
  };
  const now7 = rate(recent7);
  const before7 = rate(prev7);
  const adherenceDirection =
    now7 === null || before7 === null ? "unknown" : now7 > before7 + 0.1 ? "improving" : now7 < before7 - 0.1 ? "worsening" : "steady";

  const lastSession = rows[0] ?? null;
  const openConcerns = [...(memories.episodic ?? [])].filter((m) => m.kind === "concern").map((m) => m.text);
  // Symptom reports nobody has acknowledged yet are open concerns the model must not dismiss.
  for (const s of symptoms.filter((x) => x.acknowledgedAt === null)) {
    const what = s.text.trim() || `${s.redFlags.length ? s.redFlags.join(", ") : "a symptom"} reported`;
    openConcerns.push(`Unacknowledged symptom report (${s.createdAt.toISOString().slice(0, 10)}): ${what}`);
  }
  const goals = (memories.episodic ?? [])
    .filter((m) => m.kind === "goal")
    .map<ContextFact>((m) => ({ text: m.text, verification: m.verification, at: m.occurredAt, origin: "stated in chat" }));

  const facts: ContextFact[] = [];
  for (const m of [...(memories.preference ?? []), ...(memories.clinical ?? []), ...(memories.timeline ?? [])]) {
    facts.push({ text: m.text, verification: m.verification, at: m.occurredAt, origin: m.source });
  }

  const planItems = (plan?.items ?? []).map((i) => ({
    name: i.exercise.name.en,
    dose: i.reps ? `${i.sets} x ${i.reps} reps` : `${i.sets} x ${i.holdSeconds}s hold`,
    weekdays: i.weekdays.map(weekdayName),
    note: i.note,
  }));

  const unknowns: string[] = [];
  if (!plan) unknowns.push("No exercise plan has been prescribed yet.");
  if (pct === null) unknowns.push("Adherence can't be computed — nothing was scheduled in the last 14 days.");
  if (!painPoints.length) unknowns.push("No pain scores have been recorded yet.");
  if (!lastSession) unknowns.push("No sessions have been completed yet.");

  // Contradictions: a patient claim that recorded data contradicts (shown as a question, not a rebuttal).
  const contradictions: { claim: string; evidence: string }[] = [];
  const lastPain = painPoints[painPoints.length - 1];
  const claimedPain = (memories.timeline ?? []).find((m) => m.kind === "pain.report");
  if (lastPain && claimedPain) {
    const score = (claimedPain.detail as { score?: number }).score;
    const recorded = lastPain.after ?? lastPain.before;
    if (typeof score === "number" && recorded !== null && Math.abs(score - recorded) >= 4) {
      contradictions.push({
        claim: `Patient reported pain ${score}/10 in chat.`,
        evidence: `The most recent recorded session pain is ${recorded}/10 on ${lastPain.day}.`,
      });
    }
  }

  const tags = [...new Set(feedback.flatMap((f) => f.tags))];
  if (tags.length) {
    facts.push({
      text: `Recent exercise feedback tags: ${tags.join(", ")}.`,
      verification: "observed",
      at: new Date().toISOString(),
      origin: "session feedback",
    });
  }

  return {
    patientId,
    displayName: user?.displayName ?? "the patient",
    language: "en", // overridden by the chat route from memory/profile
    hasPlan: !!plan,
    planNote: plan?.note ?? null,
    planItems,
    adherencePercent: pct,
    sessionsPlanned: days.reduce((a, d) => a + d.planned, 0),
    sessionsDone: days.reduce((a, d) => a + Math.min(d.done, d.planned), 0),
    painTrend: { ...painTrend, points: painPoints.length, first: painPoints[0] ? (painPoints[0].after ?? painPoints[0].before) : null, last: lastPain ? (lastPain.after ?? lastPain.before) : null },
    functionTrend: { direction: adherenceDirection, exercises: plan?.items.length ?? 0 },
    lastSession: lastSession
      ? { day: lastSession.day, status: lastSession.status, painBefore: lastSession.painBefore, painAfter: lastSession.painAfter }
      : null,
    openConcerns,
    goals,
    facts,
    contradictions,
    unknowns,
  };
}

function trendOf(values: (number | null)[]): { direction: "improving" | "worsening" | "mixed" | "steady" | "unknown"; points: number; first: number | null; last: number | null } {
  const xs = values.filter((v): v is number => v !== null);
  if (xs.length < 2) return { direction: "unknown", points: xs.length, first: xs[0] ?? null, last: xs[xs.length - 1] ?? null };
  const first = xs[0]!;
  const last = xs[xs.length - 1]!;
  // Compare the average of the first third with the last third, so one noisy point doesn't decide.
  const third = Math.max(1, Math.floor(xs.length / 3));
  const head = xs.slice(0, third).reduce((a, b) => a + b, 0) / third;
  const tail = xs.slice(-third).reduce((a, b) => a + b, 0) / third;
  const delta = tail - head;
  const direction = delta <= -1 ? "improving" : delta >= 1 ? "worsening" : "steady";
  return { direction, points: xs.length, first, last };
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const weekdayName = (n: number) => WEEKDAYS[n] ?? String(n);

/** Plan rows are also useful to the behaviour engine, which wants the same DTO. */
export type { PlanDto };
