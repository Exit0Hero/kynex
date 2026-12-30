import { GetMyMobilityResponse, SaveMobilityTestBody, SaveMobilityTestResponse, SetMobilityPermissionBody } from "@kynex/api-zod";
import { getDb, schema } from "@kynex/db";
import { desc, eq } from "drizzle-orm";
import { Router } from "express";
import { isTestAccount } from "../auth/reset-journey.ts";
import { requireRole } from "../auth/sessions.ts";
import { isUuid, patientFor } from "../care/access.ts";
import { logActivity } from "../care/activity.ts";

const { mobilityPermissions, mobilityTests, symptomReports, users } = schema;

/**
 * Mobility tests (owner approved 31 Dec 2026, docs/mobility/). On trial: test accounts only. The forward bend is off
 * until the physio allows it, and that is checked here, not only on the phone.
 */
export const mobilityRouter = Router();
const NOT_FOUND = { error: "No such patient in your list." };
const ON_TRIAL = { error: "The mobility test is not available yet." };
const MAX_TESTS = 50;

const dto = (t: typeof mobilityTests.$inferSelect) => ({
  id: t.id,
  createdAt: t.createdAt.toISOString(),
  protocol: t.protocol,
  status: t.status,
  stoppedDuring: t.stoppedDuring,
  painAfter: t.painAfter,
  results: t.results,
  ...(t.cervical ? { cervical: t.cervical } : {}),
});
async function allowed(patientId: string): Promise<boolean> {
  const { db } = await getDb();
  const [p] = await db.select({ on: mobilityPermissions.forwardBend }).from(mobilityPermissions).where(eq(mobilityPermissions.patientId, patientId));
  return p?.on ?? false;
}
async function onTrial(patientId: string): Promise<boolean> {
  const { db } = await getDb();
  const [u] = await db.select({ mobile: users.mobile }).from(users).where(eq(users.id, patientId));
  return isTestAccount(u?.mobile);
}
async function mobilityOf(patientId: string) {
  const { db } = await getDb();
  const available = await onTrial(patientId);
  const tests = available ? await db.select().from(mobilityTests).where(eq(mobilityTests.patientId, patientId)).orderBy(desc(mobilityTests.createdAt)).limit(MAX_TESTS) : [];
  return GetMyMobilityResponse.parse({ available, forwardBend: available && (await allowed(patientId)), tests: tests.map(dto) });
}

mobilityRouter.get("/me/mobility", requireRole("patient"), async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json(await mobilityOf(req.user!.id));
});

mobilityRouter.post("/me/mobility", requireRole("patient"), async (req, res) => {
  const me = req.user!;
  if (!(await onTrial(me.id))) return void res.status(403).json(ON_TRIAL);
  const body = SaveMobilityTestBody.safeParse(req.body);
  if (!body.success) return void res.status(400).json({ error: "The mobility test could not be read. Please try again." });
  const t = body.data;
  // The hip has no side; every other joint has one; each joint and side appears once; "best" is one of the tries.
  const keys = t.results.map((r) => `${r.joint}:${r.side}`);
  const wellFormed =
    new Set(keys).size === keys.length &&
    t.results.every((r) => (r.joint === "hip") === (r.side === null) && (r.best === null ? r.tries.length === 0 : r.tries.length > 0 && Math.abs(Math.max(...r.tries) - r.best) <= 1)) &&
    (t.status === "stopped") === (t.stoppedDuring !== null);
  if (!wellFormed) return void res.status(400).json({ error: "The mobility test could not be read. Please try again." });
  // A measurement may never claim more than it is: a number needs a method and confidence, comparison needs both and a valid neutral.
  const honest = (t.cervical?.results ?? []).every(
    (r) =>
      (r.peakROMDegrees === null) === (r.confidenceLevel === "unavailable") &&
      (r.peakROMDegrees === null || r.measurementMethod !== "UNAVAILABLE") &&
      r.completedRepetitions <= r.detectedRepetitions &&
      (!r.longitudinalComparisonEligible || (r.calibrationValid && (r.confidenceLevel === "high" || r.confidenceLevel === "moderate"))),
  );
  if (!honest) return void res.status(400).json({ error: "The mobility test could not be read. Please try again." });
  // Permission may be taken away during a test. The hip result is then left out, never the rest: a pain report must arrive.
  const results = (await allowed(me.id)) ? t.results : t.results.filter((r) => r.joint !== "hip");
  const { db } = await getDb();
  const told = t.status === "stopped" ? `Mobility test: the patient pressed "Stop, it hurts" during the ${t.stoppedDuring} movement.` : t.painAfter === "worse" ? "Mobility test: pain was worse afterwards." : null;
  const row = await db.transaction(async (tx) => {
    const [saved] = await tx
      .insert(mobilityTests)
      .values({ clinicId: me.clinicId, patientId: me.id, protocol: t.protocol, status: t.status, stoppedDuring: t.stoppedDuring, painAfter: t.painAfter, results, cervical: (t.cervical as Record<string, unknown> | undefined) ?? null, appBuild: t.appBuild })
      .returning();
    if (told) await tx.insert(symptomReports).values({ clinicId: me.clinicId, patientId: me.id, sessionId: null, source: "home", pain: null, text: told });
    return saved!;
  });
  await logActivity({
    user: me,
    patientId: me.id,
    kind: told ? "symptom.reported" : "session.mobility",
    summary: told ? `${me.displayName}: ${told}` : `${me.displayName} finished a mobility test.`,
  });
  res.json(SaveMobilityTestResponse.parse(dto(row)));
});

mobilityRouter.get("/patients/:patientId/mobility", requireRole("clinician", "admin"), async (req, res) => {
  const patient = isUuid(req.params.patientId) ? await patientFor(req.user!, req.params.patientId) : null;
  if (!patient) return void res.status(404).json(NOT_FOUND);
  res.setHeader("Cache-Control", "no-store");
  res.json(await mobilityOf(patient.id));
});

mobilityRouter.put("/patients/:patientId/mobility", requireRole("clinician", "admin"), async (req, res) => {
  const patient = isUuid(req.params.patientId) ? await patientFor(req.user!, req.params.patientId) : null;
  if (!patient) return void res.status(404).json(NOT_FOUND);
  if (!(await onTrial(patient.id))) return void res.status(403).json(ON_TRIAL);
  const body = SetMobilityPermissionBody.safeParse(req.body);
  if (!body.success) return void res.status(400).json({ error: "Choose allowed or not allowed." });
  const set = { forwardBend: body.data.forwardBend, setBy: req.user!.id, updatedAt: new Date() };
  const { db } = await getDb();
  await db.insert(mobilityPermissions).values({ patientId: patient.id, clinicId: patient.clinicId, ...set }).onConflictDoUpdate({ target: mobilityPermissions.patientId, set });
  await logActivity({
    user: req.user!,
    patientId: patient.id,
    kind: "plan.mobility",
    summary: `${req.user!.displayName} ${set.forwardBend ? "allowed" : "stopped"} the forward bend in ${patient.displayName}'s mobility test.`,
  });
  res.json(await mobilityOf(patient.id));
});
