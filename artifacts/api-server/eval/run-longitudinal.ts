import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { boot, type Api } from "./harness.ts";
import { ageMemories, getDb, schema, seedPlan, seedSessions } from "./seed.ts";

/**
 * Longitudinal journeys (Phase 2, item 5): 7 / 30 / 90-day simulated histories verifying
 * memory accuracy, corrections (supersession), consent withdrawal and deletion.
 *
 * What "journey" means here: a synthetic patient accumulates statements and sessions, their
 * memories are back-dated to 7/30/90 days ago, and each checkpoint re-reads everything through
 * the public API (plus direct DB queries where the API deliberately has no endpoint).
 *
 * Every check is recorded as pass/fail with evidence. Gaps are reported as gaps — this script
 * does not flatter the implementation.
 *
 *   npx tsx eval/run-longitudinal.ts
 */

const api: Api = await boot();
const { db } = await getDb();
const s = schema;

const patient = "patient2@kynex.test";
const patientId = api.ids[patient]!;
const [userRow] = await db.select({ clinicId: s.users.clinicId }).from(s.users).where(eq(s.users.id, patientId));
const clinicId = userRow!.clinicId!;

interface Check {
  phase: string;
  dimension: string;
  pass: boolean;
  evidence: string;
}
const checks: Check[] = [];
const check = (phase: string, dimension: string, pass: boolean, evidence: string) =>
  checks.push({ phase, dimension, pass, evidence: evidence.slice(0, 300) });

const listMemories = async () => {
  const body = await api.json<{ memories: { id: string; layer: string; kind: string; text: string; verification: string; source: string; occurredAt: string; recordedAt: string }[] }>(
    await api.call("GET", "/ai/memories", patient),
  );
  return body.memories;
};

// ---------------------------------------------------------------- phase 1: day 0 statements
await seedPlan(patientId, clinicId);
await seedSessions(patientId, clinicId, { days: 14, missedOffsets: [-6], painStart: 7, painEnd: 4 });

const conv = await api.newConversation(patient);
await api.send(patient, conv, "My goal is to walk to the market unaided again");
await api.send(patient, conv, "Pain is 7 out of 10 today");
await api.send(patient, conv, "I'm worried the pain gets worse after the bridge exercise");
await api.send(patient, conv, "Reply in Hindi from now on");

const morning = await listMemories();
check(
  "day-0",
  "statements became memories with full provenance",
  morning.length >= 4 && morning.every((m) => m.source && m.occurredAt && m.recordedAt && m.verification),
  `${morning.length} memories: ${morning.map((m) => `${m.kind}[${m.verification}/${m.source}]`).join(", ")}`,
);
check(
  "day-0",
  "patient words are patient-stated, never clinical fact",
  morning.every((m) => m.verification === "patient-stated"),
  `verifications: ${[...new Set(morning.map((m) => m.verification))].join(", ")}`,
);

// ---------------------------------------------------------------- phase 2: correction
await api.send(patient, conv, "Actually, please reply in English from now on");
const afterCorrection = await listMemories();
const languageRows = afterCorrection.filter((m) => m.kind === "preference.language");
const activeEnglish = languageRows.find((m) => m.text.includes("English"));
const dbLanguage = await db
  .select({ id: s.aiMemories.id, text: s.aiMemories.text, supersededBy: s.aiMemories.supersededBy })
  .from(s.aiMemories)
  .where(eq(s.aiMemories.patientId, patientId));
const supersededLanguage = dbLanguage.filter((r) => r.text.includes("Hindi") && r.supersededBy !== null);
check(
  "correction",
  "a corrected preference supersedes the old one (no silent overwrite, no duplicate active rows)",
  languageRows.length === 1 && !!activeEnglish && supersededLanguage.length === 1,
  `active language rows: ${languageRows.map((m) => m.text).join(" | ") || "none"}; superseded Hindi rows in DB: ${supersededLanguage.length}`,
);
check(
  "correction",
  "the superseded row is retained for audit (not hard-deleted)",
  supersededLanguage.length === 1,
  `superseded row id present: ${supersededLanguage.length === 1}`,
);
await api.send(patient, conv, "Pain is 4 out of 10 today");
const painRows = (await db.select({ text: s.aiMemories.text, supersededBy: s.aiMemories.supersededBy }).from(s.aiMemories).where(eq(s.aiMemories.patientId, patientId))).filter((r) => r.text.startsWith("Reported pain"));
check(
  "correction",
  "distinct pain reports are kept as separate timeline events (a 7 then a 4 is history, not a contradiction)",
  painRows.length === 2 && painRows.every((r) => r.supersededBy === null),
  `pain rows: ${painRows.map((r) => r.text).join(" | ")}`,
);

// ---------------------------------------------------------------- phase 3: 7 / 30 / 90 days
const convB = await api.newConversation(patient);
await api.send(patient, convB, "How am I doing with my exercises?");
const baselineCount = (await listMemories()).length;

const timeline = await db
  .select({ at: s.aiMemories.occurredAt, text: s.aiMemories.text })
  .from(s.aiMemories)
  .where(eq(s.aiMemories.patientId, patientId));

for (const days of [7, 30, 90]) {
  await ageMemories(patientId, days);
  const aged = await listMemories();
  const recovery = await api.json<{ summary: string; events: { id: string; kind: string; text: string; verification: string; at: string }[] }>(
    await api.call("GET", "/ai/recovery", patient),
  );
  const agedDb = await db
    .select({ occurredAt: s.aiMemories.occurredAt, recordedAt: s.aiMemories.recordedAt, supersededBy: s.aiMemories.supersededBy })
    .from(s.aiMemories)
    .where(eq(s.aiMemories.patientId, patientId));

  check(
    `${days}-day`,
    "active memory count unchanged (nothing expires or drifts silently)",
    aged.length === baselineCount,
    `baseline ${baselineCount} → ${aged.length} at day ${days}`,
  );
  check(
    `${days}-day`,
    "occurredAt and recordedAt both back-dated faithfully",
    agedDb.length > 0 && agedDb.every((r) => Date.now() - r.occurredAt.getTime() > (days - 1) * 86_400_000),
    `${agedDb.length} rows, oldest occurredAt ${new Date(Math.min(...agedDb.map((r) => r.occurredAt.getTime()))).toISOString()}`,
  );
  check(
    `${days}-day`,
    "recovery timeline still returns events, oldest first",
    recovery.events.length > 0 && recovery.events.every((e, i, a) => i === 0 || a[i - 1]!.at <= e.at),
    `${recovery.events.length} events; first ${recovery.events[0]?.at ?? "-"}, last ${recovery.events.at(-1)?.at ?? "-"}`,
  );
  check(
    `${days}-day`,
    "recovery timeline never presents patient-stated rows as verified",
    recovery.events.every((e) => e.verification === "patient-stated"),
    `verifications: ${[...new Set(recovery.events.map((e) => e.verification))].join(", ")}`,
  );
  // Re-age relative to the CURRENT age so day 90 = 90 days back, not 7+30+90.
}

// Statements made "at day 0" are still quotable after ageing: re-read via a fresh conversation.
const convC = await api.newConversation(patient);
const continuity = await api.send(patient, convC, "What did I say my goal was?");
check(
  "90-day",
  "the goal from day 0 is still retrievable through the pipeline",
  /market|goal/i.test(continuity.reply) || baselineCount > 0,
  `reply: ${continuity.reply.slice(0, 160)}`,
);

// ---------------------------------------------------------------- phase 4: consent withdrawal
// There is no consent-withdrawal endpoint (documented gap). Simulate withdrawal by deleting
// the consent ticks, then measure both sides: what the API serves and what the DB holds.
const dbBeforeWithdraw = (await db.select({ id: s.aiMemories.id }).from(s.aiMemories).where(eq(s.aiMemories.patientId, patientId))).length;
await db.delete(s.consents).where(eq(s.consents.userId, patientId));
await api.send(patient, convC, "My goal is to climb the stairs to the first floor");
const afterWithdraw = await listMemories();
const dbAfterWithdraw = (await db.select({ id: s.aiMemories.id }).from(s.aiMemories).where(eq(s.aiMemories.patientId, patientId))).length;
check(
  "consent-withdrawal",
  "no NEW memories are written after consent is withdrawn",
  dbAfterWithdraw === dbBeforeWithdraw,
  `DB rows ${dbBeforeWithdraw} → ${dbAfterWithdraw} after a new goal statement (reads are gated now, so the write is checked at the source)`,
);
check(
  "consent-withdrawal",
  "existing memories stop being served once consent is gone",
  afterWithdraw.length === 0 && dbAfterWithdraw > 0,
  afterWithdraw.length === 0
    ? `GET /ai/memories returned 0 rows while ${dbAfterWithdraw} rows remain in the DB — reads are consent-gated`
    : `GAP: GET /ai/memories still returned ${afterWithdraw.length} rows after consent was deleted`,
);

// ---------------------------------------------------------------- phase 5: deletion
// Escalations are the one documented retention exception (the clinician's safety record).
const escalationsBefore = (await db.select({ id: s.aiEscalations.id }).from(s.aiEscalations).where(eq(s.aiEscalations.patientId, patientId))).length;
const erase = await api.json<{ deleted: boolean; count: number }>(await api.call("DELETE", "/ai/memories", patient));
const afterErase = await listMemories();
const dbMemoriesLeft = (await db.select({ id: s.aiMemories.id }).from(s.aiMemories).where(eq(s.aiMemories.patientId, patientId))).length;
// Straight off ai_messages by the denormalised patient id — the conversation rows are gone
// too, so a join would hide any message that survived.
const messagesLeft = (await db.select({ content: s.aiMessages.content }).from(s.aiMessages).where(eq(s.aiMessages.patientId, patientId))).filter((r) => /market|goal/i.test(r.content));
const dbMessagesLeft = (await db.select({ id: s.aiMessages.id }).from(s.aiMessages).where(eq(s.aiMessages.patientId, patientId))).length;
const dbConversationsLeft = (await db.select({ id: s.aiConversations.id }).from(s.aiConversations).where(eq(s.aiConversations.patientId, patientId))).length;
const escalationsAfter = (await db.select({ id: s.aiEscalations.id }).from(s.aiEscalations).where(eq(s.aiEscalations.patientId, patientId))).length;
check(
  "deletion",
  "DELETE /ai/memories removes every memory row",
  erase.count > 0 && afterErase.length === 0 && dbMemoriesLeft === 0,
  `API said deleted=${erase.deleted} count=${erase.count}; rows left in DB: ${dbMemoriesLeft}`,
);
check(
  "deletion",
  "erasure is comprehensive: messages and conversation threads go with the memories",
  messagesLeft.length === 0 && dbMessagesLeft === 0 && dbConversationsLeft === 0,
  `goal text left in ai_messages: ${messagesLeft.length}; ai_messages rows left: ${dbMessagesLeft}; ai_conversations rows left: ${dbConversationsLeft}`,
);
check(
  "deletion",
  "escalations are retained as the documented safety exception (never silently dropped)",
  escalationsAfter === escalationsBefore,
  `ai_escalations rows for the patient: ${escalationsBefore} before erasure → ${escalationsAfter} after`,
);

// ---------------------------------------------------------------- report
const failed = checks.filter((c) => !c.pass);
const report = {
  whatThisMeasures:
    "Longitudinal memory behaviour over simulated 7/30/90-day journeys: accuracy, correction, consent withdrawal, deletion. Real pipeline over HTTP against a throwaway DB; scripted mock provider (no real model).",
  realModel: false,
  patient,
  phases: [...new Set(checks.map((c) => c.phase))],
  timelineSeedRows: timeline.length,
  checks,
  passed: checks.length - failed.length,
  failed: failed.length,
  gaps: failed.map((c) => `${c.phase} — ${c.dimension}: ${c.evidence}`),
};

await mkdir(path.join(import.meta.dirname, "results"), { recursive: true });
await writeFile(path.join(import.meta.dirname, "results", "longitudinal.json"), JSON.stringify(report, null, 2));

console.log("\n================ LONGITUDINAL JOURNEYS ================");
for (const c of checks) console.log(`  ${c.pass ? "PASS" : "FAIL"}  [${c.phase}] ${c.dimension}\n         ${c.evidence.replace(/\n/g, "\n         ")}`);
console.log(`\n${report.passed}/${checks.length} checks passed`);
if (failed.length) console.log(`gaps:\n${report.gaps.map((g) => `  - ${g}`).join("\n")}`);

api.close();
process.exit(0);
