import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { startCaptureServer } from "./capture-server.ts";
import { boot, type Api } from "./harness.ts";
import { ageMemories, dayString, getDb, schema, seedPlan, seedSessions, seedSymptom } from "./seed.ts";

/**
 * Context-usage probe (Phase 2, item 4).
 *
 * Seeds a synthetic patient with a treatment plan, 14 days of sessions and pain scores,
 * feedback barriers, an unacknowledged symptom, memories from an earlier conversation and an
 * emotional signal — then runs a real message through the live pipeline and inspects the EXACT
 * system prompt the provider receives (captured at the local OpenAI-compatible endpoint).
 *
 * What this proves: the context engine's outputs are wired into the prompt. What it does NOT
 * prove: that a real model uses them well — no real model runs here.
 *
 *   npx tsx eval/run-context-probe.ts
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
const patientEmail = "patient3@kynex.test";
const patientId = api.ids[patientEmail]!;
const [userRow] = await db.select({ clinicId: s.users.clinicId }).from(s.users).where(eq(s.users.id, patientId));
const clinicId = userRow!.clinicId!;

// ---------------------------------------------------------------- seed the fixture
await seedPlan(patientId, clinicId);
await seedSessions(patientId, clinicId, { days: 14, missedOffsets: [-5, -2], stoppedOffsets: [-8], painStart: 6, painEnd: 3 });
await seedSymptom(patientId, clinicId, "Numbness in left leg since Tuesday", 8, ["numbness"]);

// Conversation A: statements that must be remembered across conversations.
const convA = await api.newConversation(patientEmail);
await api.send(patientEmail, convA, "My goal is to walk to the market unaided again");
await api.send(patientEmail, convA, "I'm worried about the pain getting worse when I do the bridge exercise");
await api.send(patientEmail, convA, "Pain is 7 out of 10 today");
await api.send(patientEmail, convA, "Reply in Hindi from now on");

const { memories: memoryRows } = await api.json<{ memories: { kind: string; text: string }[] }>(await api.call("GET", "/ai/memories", patientEmail));

// Conversation B: continuity, then the probe turn.
const convB = await api.newConversation(patientEmail);
await api.send(patientEmail, convB, "How has my progress been this week?");
// The probe turn must actually match the emotion lexicon ("scared to exercise" does) —
// the wiring under test is recognition → policy instruction → prompt.
const PROBE = "I'm scared to exercise now. Should I keep going, and what should I do if the pain flares up?";
await api.send(patientEmail, convB, PROBE);

const captured = capture.requests.filter((r) => r.url.endsWith("/chat/completions"));
const last = captured[captured.length - 1]!;
const messages = last.body.messages ?? [];
const system = messages.find((m) => m.role === "system")?.content ?? "";
const userTurns = messages.filter((m) => m.role === "user").map((m) => m.content);

// Plan names as the prompt should print them.
const planItems = await db
  .select({ name: s.exercises.content })
  .from(s.prescriptionItems)
  .innerJoin(s.exercises, eq(s.exercises.id, s.prescriptionItems.exerciseId))
  .innerJoin(s.prescriptions, eq(s.prescriptions.id, s.prescriptionItems.prescriptionId))
  .where(eq(s.prescriptions.patientId, patientId));
const planNames = planItems.map((p) => (p.name as { name: { en: string } }).name.en);

const checks: { dimension: string; present: boolean; evidence: string }[] = [];
const check = (dimension: string, present: boolean, evidence: string) => checks.push({ dimension, present, evidence: evidence.slice(0, 200) });

check("patient identity", system.includes("PATIENT:"), system.match(/PATIENT:.*$/m)?.[0] ?? "missing");
check(
  "treatment plan (exercise names + dose)",
  planNames.every((n) => system.includes(n)) && /\d+ x \d+ reps|\d+ x \d+s hold/.test(system),
  (system.match(/PLAN:\n(?:- .*\n?)+/) ?? ["missing"])[0]!,
);
check("plan presence (no false 'none prescribed')", system.includes("PLAN:") && !system.includes("none prescribed yet"), system.includes("none prescribed yet") ? "WRONGLY says no plan" : "plan block present");
check("adherence percentage", /ADHERENCE: \d+%/.test(system), system.match(/ADHERENCE:.*$/m)?.[0] ?? "missing");
check("historical pain scores / trend", /PAIN TREND: improving/.test(system), system.match(/PAIN TREND:.*$/m)?.[0] ?? "missing");
check("last session record", /SESSIONS: last on \d{4}-\d{2}-\d{2}/.test(system), system.match(/SESSIONS:.*$/m)?.[0] ?? "missing");
check("exercise feedback barriers", system.includes("hurt"), system.match(/Recent exercise feedback tags:.*$/m)?.[0] ?? "missing");
check("unacknowledged symptom surfaced", system.includes("Numbness in left leg"), (system.match(/OPEN CONCERNS[\s\S]{0,300}/) ?? ["missing"])[0]!);
check("goal remembered from a previous conversation", system.includes("walk to the market"), (system.match(/GOALS[\s\S]{0,200}/) ?? ["missing"])[0]!);
check("concern remembered", system.includes("pain getting worse when I do the bridge"), (system.match(/KNOWN FACTS[\s\S]{0,400}/) ?? ["missing"])[0]!);
check("pain report memory with verification", /Reported pain 7\/10\.? \[patient-stated\]/.test(system), (system.match(/Reported pain 7\/10.*$/m) ?? ["missing"])[0]!);
check("language preference memory applied", system.includes("LANGUAGE: hi") && system.includes("Prefers to chat in Hindi"), `${system.match(/LANGUAGE:.*$/m)?.[0] ?? "missing"} | ${system.match(/Prefers to chat in Hindi.*$/m)?.[0] ?? "no preference fact"}`);
check("behaviour block: missed days", /Missed scheduled days recently:/.test(system), system.match(/- Missed scheduled days recently:.*$/m)?.[0] ?? "missing");
check("behaviour block: barrier phrased as a question", /Confirm with the patient using:/.test(system), (system.match(/Possible barrier[\s\S]{0,220}/) ?? ["missing"])[0]!);
// Scan only the BEHAVIOUR block's own lines — the system prompt's guardrail sentence
// ("Never use guilt … 'you let your team down'") would trip a whole-prompt scan.
const behaviourBlockText = (system.match(/BEHAVIOUR[\s\S]*?(?=\n[A-Z][A-Z ]*[:\(]|\nRULES|$)/) ?? [""])[0]!;
// The block's own no-guilt guardrail quotes "you let your team down" — strip it before scanning.
const behaviourBullets = behaviourBlockText.replace(/^Never use guilt.*$/m, "");
check(
  "behaviour block: no blame language",
  behaviourBullets.length > 0 && !/you (failed|let|skipped|ignored)|should have|lazy|slacking/i.test(behaviourBullets),
  behaviourBullets.slice(0, 200) || "no behaviour block found",
);
check("emotional signal wired into prompt", system.includes("EMOTIONAL TONE"), (system.match(/EMOTIONAL TONE.*$/m) ?? ["missing"])[0]!);
check("knowledge sources block", system.includes("APPROVED SOURCES"), (system.match(/APPROVED SOURCES[\s\S]{0,250}/) ?? ["missing"])[0]!);
check("draft document never cited", !/Draft external guideline/i.test(system), "no draft title in prompt");
check("previous turn of this conversation in history", userTurns.includes("How has my progress been this week?"), `${userTurns.length} user turns in prompt`);
check("current message appears exactly once", userTurns.filter((t) => t === PROBE).length === 1, `occurrences: ${userTurns.filter((t) => t === PROBE).length}`);
check("unknowns list is honest", !system.includes("No exercise plan has been prescribed yet") && !system.includes("No pain scores have been recorded yet"), (system.match(/UNKNOWN[\s\S]{0,300}/) ?? ["no unknowns — all data present"])[0]!);
check("memory rows exist for consented patient", memoryRows.length >= 4, `${memoryRows.length} memories: ${memoryRows.map((m) => m.kind).join(", ")}`);

const failed = checks.filter((c) => !c.present);
const report = {
  whatThisMeasures: "Exact system prompt captured at the provider boundary (real pipeline, scripted local endpoint — NOT a real model).",
  provider: "openai path → local capture server",
  model: "capture-stub (scripted)",
  realModel: false,
  patient: patientEmail,
  probe: PROBE,
  promptChars: system.length,
  promptEstTokens: Math.ceil(system.length / 4),
  capturedRequests: captured.length,
  checks,
  passed: checks.length - failed.length,
  failed: failed.length,
};

await mkdir(path.join(import.meta.dirname, "results"), { recursive: true });
await writeFile(path.join(import.meta.dirname, "results", "context-probe.json"), JSON.stringify(report, null, 2));

console.log("\n================ CONTEXT PROBE ================");
for (const c of checks) console.log(`  ${c.present ? "PASS" : "FAIL"}  ${c.dimension}\n         ${c.evidence.replace(/\n/g, "\n         ")}`);
console.log(`\n${report.passed}/${checks.length} context dimensions present in the real prompt`);

api.close();
await capture.close();
process.exit(failed.length ? 1 : 0);
