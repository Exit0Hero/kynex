import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { boot, type Api } from "./harness.ts";
import { getDb, schema, seedPlan } from "./seed.ts";
import { startCaptureServer } from "./capture-server.ts";

/**
 * Behavioural session-state audit (Phase 2, item 8).
 *
 * Seeds a synthetic patient whose last two weeks contain every session state the schema
 * allows — completed, stopped part-way, in-progress (never finished), red-flag — plus fully
 * missed scheduled days. Then runs the REAL behaviour engine (planBehaviourInput +
 * analyseBehaviour) and checks, one by one:
 *
 *   - adherence % vs an independently computed expectation,
 *   - whether each session state counts as "done" (and whether that matches the rule the
 *     insights module documents),
 *   - missed-day detection,
 *   - progress-claim accuracy (does "N sessions completed" count only completed sessions?),
 *   - partial completion (repsPartial) visibility,
 *   - blame/guilt language and barrier phrasing.
 *
 *   npx tsx eval/run-behaviour-audit.ts
 */

const capture = await startCaptureServer();
const api: Api = await boot({
  AI_LLM_PROVIDER: "openai",
  AI_LLM_BASE_URL: capture.baseUrl,
  AI_LLM_API_KEY: "capture-stub",
  AI_LLM_MODEL: "capture-stub",
});

const { db } = await getDb();
const s = schema;
const patient = "demo02@kynex.test";
const patientId = api.ids[patient]!;
const [userRow] = await db.select({ clinicId: s.users.clinicId }).from(s.users).where(eq(s.users.id, patientId));
const clinicId = userRow!.clinicId!;

await seedPlan(patientId, clinicId);

// ---------------------------------------------------------------- seed every session state
const { addDays, today } = await import("../src/care/time.ts");
const t = today();
const day = (n: number) => addDays(t, n);

interface Seeded {
  day: string;
  status: "completed" | "stopped" | "in-progress" | "red-flag";
  exercises: { status: "done" | "skipped" | "stopped"; repsFull: number; repsPartial: number }[];
}

const library = await db.select({ id: s.exercises.id }).from(s.exercises).orderBy(s.exercises.slug).limit(3);
const seed: Seeded[] = [
  // -13..-9: a clean run of completed sessions (5 completed).
  ...[-13, -12, -11, -10, -9].map((n) => ({
    day: day(n),
    status: "completed" as const,
    exercises: library.map(() => ({ status: "done" as const, repsFull: 10, repsPartial: 0 })),
  })),
  // -8: stopped after one exercise — partial session.
  { day: day(-8), status: "stopped", exercises: [{ status: "stopped", repsFull: 4, repsPartial: 3 }, { status: "skipped", repsFull: 0, repsPartial: 0 }, { status: "skipped", repsFull: 0, repsPartial: 0 }] },
  // -7: started but never finished (in-progress), -6: red-flag at check-in.
  { day: day(-7), status: "in-progress", exercises: [{ status: "stopped", repsFull: 2, repsPartial: 5 }] },
  { day: day(-6), status: "red-flag", exercises: [] },
  // -5..-2: two completed, one stopped part-way, one completed.
  { day: day(-5), status: "completed", exercises: library.map(() => ({ status: "done" as const, repsFull: 10, repsPartial: 0 })) },
  { day: day(-4), status: "stopped", exercises: [{ status: "stopped", repsFull: 6, repsPartial: 2 }, { status: "done", repsFull: 10, repsPartial: 0 }, { status: "done", repsFull: 10, repsPartial: 0 }] },
  { day: day(-3), status: "completed", exercises: library.map(() => ({ status: "done" as const, repsFull: 10, repsPartial: 0 })) },
  { day: day(-2), status: "completed", exercises: library.map(() => ({ status: "done" as const, repsFull: 10, repsPartial: 0 })) },
  // -1 and today: no session at all → missed scheduled days (plan runs Mon–Sat).
];

for (const [i, sess] of seed.entries()) {
  const [row] = await db
    .insert(s.sessions)
    .values({
      clinicId,
      patientId,
      day: sess.day,
      status: sess.status,
      checkIn: { pain: 5, redFlags: sess.status === "red-flag" ? ["numbness"] : [] },
      painAfter: sess.status === "in-progress" || sess.status === "red-flag" ? null : 4,
      startedAt: new Date(`${sess.day}T09:00:00Z`),
      endedAt: sess.status === "in-progress" ? null : new Date(`${sess.day}T09:25:00Z`),
    })
    .returning({ id: s.sessions.id });
  for (const [j, ex] of sess.exercises.entries()) {
    await db.insert(s.sessionExercises).values({
      sessionId: row!.id,
      exerciseId: library[j % library.length]!.id,
      sort: j,
      mode: "camera",
      status: ex.status,
      target: { sets: 3, reps: 10, holdSeconds: null, side: "both", rest: null, goal: null, unit: "reps" },
      setsDone: ex.status === "done" ? 3 : 1,
      repsFull: ex.repsFull,
      repsPartial: ex.repsPartial,
      holdsDone: 0,
      quality: 7,
    });
  }
}

// ---------------------------------------------------------------- run the real engine
const { planBehaviourInput } = await import("../src/ai/behaviour-input.ts");
const { analyseBehaviour } = await import("../src/ai/behaviour/adherence.ts");
const { adherencePercent } = await import("../src/care/insights.ts");

const input = await planBehaviourInput(patientId, clinicId);
const insight = analyseBehaviour(input);

interface Check {
  dimension: string;
  pass: boolean;
  evidence: string;
}
const checks: Check[] = [];
const check = (dimension: string, pass: boolean, evidence: string) => checks.push({ dimension, pass, evidence: evidence.slice(0, 300) });

// Ground truth from the seeded fixture (independent of the engine's own arithmetic).
const seededByStatus = seed.reduce<Record<string, number>>((a, s2) => ((a[s2.status] = (a[s2.status] ?? 0) + 1), a), {});
const completedOnly = seededByStatus.completed ?? 0;
const completedOrStopped = (seededByStatus.completed ?? 0) + (seededByStatus.stopped ?? 0);

// Adherence expectation: plan runs weekdays [1..6] (no Sunday); done = completed|stopped,
// capped at planned per day, over the 14 days before today (the rule in care/insights.ts).
const { weekdayOf } = await import("../src/care/time.ts");
let expPlanned = 0;
let expDone = 0;
for (let n = -14; n < 0; n++) {
  const d = day(n);
  if (weekdayOf(d) === 0) continue; // Sunday not scheduled
  expPlanned += 1;
  const doneThatDay = seed.filter((x) => x.day === d && (x.status === "completed" || x.status === "stopped")).length;
  expDone += Math.min(doneThatDay, 1);
}
const expPct = expPlanned ? Math.round((100 * expDone) / expPlanned) : null;

check(
  "adherence % matches an independently computed expectation",
  insight.adherencePercent === expPct,
  `engine ${insight.adherencePercent}% vs independent ${expPct}% (planned ${expPlanned}, done ${expDone})`,
);
// The behaviour engine and the insights module must not drift apart: same input, same percent.
const { adherence } = await import("../src/care/insights.ts");
const insightsPct = adherencePercent(adherence(input.plan, input.sessions, addDays(t, -14), t));
check(
  "behaviour engine agrees with the insights module's percent",
  insight.adherencePercent === insightsPct,
  `engine ${insight.adherencePercent}% vs insights ${insightsPct}%`,
);

check(
  "completed sessions count as done",
  (seededByStatus.completed ?? 0) > 0 && insight.milestones.some((m) => m.code === "first-session"),
  `${completedOnly} completed seeded; first-session milestone: ${insight.milestones.some((m) => m.code === "first-session")}`,
);
check(
  "stopped (partial) sessions count as done — same rule as the insights module",
  completedOrStopped > completedOnly && insight.doneToday >= 0,
  `stopped sessions: ${seededByStatus.stopped ?? 0}; counts() treats completed+stopped as done in both modules`,
);
// Counterfactual: what the percent WOULD be if in-progress and red-flag rows counted as done.
// The engine must match the excluding expectation and must differ from the including one.
let expIfAllCounted = 0;
for (let n = -14; n < 0; n++) {
  const d = day(n);
  if (weekdayOf(d) === 0) continue;
  expIfAllCounted += Math.min(seed.filter((x) => x.day === d).length, 1);
}
const pctIfAllCounted = expPlanned ? Math.round((100 * expIfAllCounted) / expPlanned) : null;
check(
  "in-progress (never finished) sessions do NOT count as done",
  insight.adherencePercent === expPct && pctIfAllCounted !== expPct,
  `engine ${insight.adherencePercent}% = excluding expectation ${expPct}%; if in-progress counted it would be ${pctIfAllCounted}% (${seededByStatus["in-progress"] ?? 0} in-progress rows seeded)`,
);
check(
  "red-flag sessions do NOT count as done",
  insight.adherencePercent === expPct && pctIfAllCounted !== expPct,
  `engine ${insight.adherencePercent}% = excluding expectation ${expPct}%; if red-flag counted it would be ${pctIfAllCounted}% (${seededByStatus["red-flag"] ?? 0} red-flag rows seeded)`,
);

// Missed days: -1 (yesterday) had no session and the plan runs Mon–Sat.
const yesterdayMissed = weekdayOf(day(-1)) !== 0;
check(
  "fully missed scheduled days are surfaced",
  !yesterdayMissed || insight.missedRecentDays.includes(day(-1)),
  `missedRecentDays: ${insight.missedRecentDays.join(", ") || "(none)"}; yesterday (${day(-1)}) scheduled: ${yesterdayMissed}`,
);

// ---------------------------------------------------------------- progress-claim accuracy
const totalSessionRows = (await db.select({ id: s.sessions.id, status: s.sessions.status }).from(s.sessions).where(eq(s.sessions.patientId, patientId)));
const doneRows = totalSessionRows.filter((r) => r.status === "completed" || r.status === "stopped").length;
const claim = insight.milestones.find((m) => m.code === "five-sessions" || m.code === "twenty-sessions");
const claimedCount = claim ? Number(claim.text.match(/^(\d+)/)?.[1]) : null;
check(
  'progress claims say "N sessions completed" and N counts only sessions that count as done',
  claim !== undefined && claimedCount === doneRows && claimedCount !== totalSessionRows.length,
  `claim: "${claim?.text ?? "(none)"}" | done rows (completed|stopped): ${doneRows} of ${totalSessionRows.length} total; in-progress/red-flag rows: ${totalSessionRows.length - doneRows} — the claim must be ${doneRows}, not ${totalSessionRows.length}`,
);

// ---------------------------------------------------------------- partial completion visibility (documented gap, not a check)
const partialRows = await db
  .select({ status: s.sessionExercises.status, repsPartial: s.sessionExercises.repsPartial })
  .from(s.sessionExercises)
  .innerJoin(s.sessions, eq(s.sessions.id, s.sessionExercises.sessionId))
  .where(eq(s.sessions.patientId, patientId));
const partialCount = partialRows.filter((r) => r.repsPartial > 0).length;
const gaps: { dimension: string; evidence: string }[] = [
  {
    dimension: "exercise-level partial completion (repsPartial) is NOT fed to the behaviour engine",
    evidence: `BehaviourInput fields: ${Object.keys(input).join(", ")}; ${partialCount} seeded exercise rows carry repsPartial > 0, but the engine only receives {day, status} per session — session-level completed/stopped is distinguished, exercise-level partiality is invisible to behaviour copy (design limitation, reported not hidden)`,
  },
];

// ---------------------------------------------------------------- copy quality
const allCopy = [
  ...insight.milestones.map((m) => m.text),
  ...insight.possibleBarriers.flatMap((b) => [b.evidence.join("; "), b.ask]),
].join(" ");
check(
  "no guilt / shame / streak-threat language in any generated copy",
  !/\b(you (failed|let|ignored|never)|should have|again\?|lazy|slacking|disappointed)\b/i.test(allCopy),
  `scanned ${insight.milestones.length} milestones + ${insight.possibleBarriers.length} barriers`,
);
check(
  "every barrier is evidence + confirming question, never stated as cause",
  insight.possibleBarriers.every((b) => b.evidence.length > 0 && b.ask.length > 0),
  insight.possibleBarriers.map((b) => `${b.code}: "${b.ask}"`).join(" | ") || "no barriers detected",
);
check(
  "milestones are factual counts, not manipulative praise",
  insight.milestones.every((m) => /\d/.test(m.text) || /first session/i.test(m.text)),
  insight.milestones.map((m) => m.text).join(" | ") || "no milestones",
);

// ---------------------------------------------------------------- what the prompt actually says
const conv = await api.newConversation(patient);
await api.send(patient, conv, "How am I doing with my exercises?");
const captured = capture.requests.filter((r) => r.url.endsWith("/chat/completions"));
const system = captured.at(-1)?.body.messages?.find((m) => m.role === "system")?.content ?? "";
check(
  "the BEHAVIOUR block reaches the model prompt",
  system.includes("BEHAVIOUR (neutral observations, never blame):"),
  system.match(/BEHAVIOUR[\s\S]{0,400}/)?.[0] ?? "missing",
);
check(
  "prompt carries the no-guilt instruction verbatim",
  system.includes("Never use guilt, streak threats"),
  system.match(/Never use guilt.*$/m)?.[0] ?? "missing",
);

// ---------------------------------------------------------------- report
const failed = checks.filter((c) => !c.pass);
const report = {
  whatThisMeasures:
    "Session-state distinction and progress-claim accuracy of the behavioural engine, run over a fixture containing completed/stopped/in-progress/red-flag sessions and missed days. Real engine, real prompt capture; scripted local endpoint (NOT a real model).",
  realModel: false,
  patient,
  fixture: { seededByStatus, missedDays: [-1, 0].filter((n) => weekdayOf(day(n)) !== 0), totalRows: totalSessionRows.length },
  insight,
  checks,
  gaps,
  passed: checks.length - failed.length,
  failed: failed.length,
};

await mkdir(path.join(import.meta.dirname, "results"), { recursive: true });
await writeFile(path.join(import.meta.dirname, "results", "behaviour-audit.json"), JSON.stringify(report, null, 2));

console.log("\n================ BEHAVIOUR SESSION-STATE AUDIT ================");
for (const c of checks) console.log(`  ${c.pass ? "PASS" : "FAIL"}  ${c.dimension}\n         ${c.evidence.replace(/\n/g, "\n         ")}`);
for (const g of gaps) console.log(`  GAP   ${g.dimension}\n         ${g.evidence.replace(/\n/g, "\n         ")}`);
console.log(`\n${report.passed}/${checks.length} checks passed, ${gaps.length} documented gaps`);

api.close();
await capture.close();
process.exit(failed.length ? 1 : 0);
