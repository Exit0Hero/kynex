import { AddClinicPatientBody, AddClinicPatientResponse, CreateClinicInviteResponse, ListClinicPatientsResponse } from "@kynex/api-zod";
import { getDb, schema } from "@kynex/db";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { Router } from "express";
import { issueInvite } from "../auth/invite-codes.ts";
import { requireRole, type SignedInUser } from "../auth/sessions.ts";
import { KEPT, NOT_ASKED } from "./signup12.ts";

const { questionnaireAnswers, safetyFlags, signupSaid, users } = schema;

export const clinicRouter = Router();

type Stage = "profile" | "questionnaire" | "ready";

/** Where a patient is on their signup journey. Centre patients skip the questionnaire. */
function stageOf(row: { profileSavedAt: Date | null; origin: string; questionnaireDoneAt: Date | null }): Stage {
  if (!row.profileSavedAt) return "profile";
  if (row.origin === "direct" && !row.questionnaireDoneAt) return "questionnaire";
  return "ready";
}

/** Every patient at this clinic, with their stage and any safety flags the clinic hasn't acknowledged yet. */
clinicRouter.get("/clinic/patients", requireRole("clinician", "admin"), async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const { db } = await getDb();
  const rows = await db
    .select({
      id: users.id,
      displayName: users.displayName,
      mobile: users.mobile,
      email: users.contactEmail,
      origin: users.origin,
      profileSavedAt: users.profileSavedAt,
      questionnaireDoneAt: users.questionnaireDoneAt,
    })
    .from(users)
    .where(and(eq(users.clinicId, req.user!.clinicId), eq(users.role, "patient")))
    .orderBy(asc(users.displayName));

  const ids = rows.map((r) => r.id);
  const flags = ids.length
    ? await db
        .select()
        .from(safetyFlags)
        .where(and(inArray(safetyFlags.userId, ids), isNull(safetyFlags.acknowledgedAt)))
        .orderBy(asc(safetyFlags.createdAt))
    : [];
  const byUser = new Map<string, typeof flags>();
  for (const f of flags) byUser.set(f.userId, [...(byUser.get(f.userId) ?? []), f]);

  // No flag must never read as "no danger signs": where the sign-up did not ask, the clinic is told so.
  const unasked = ids.length ? await db.select({ id: signupSaid.userId }).from(signupSaid).where(and(inArray(signupSaid.userId, ids), eq(signupSaid.key, NOT_ASKED.key))) : [];
  const notAsked = new Set(unasked.map((r) => r.id));
  // A danger sign named while talking, in the patient's own words, for as long as the safety questions have no answer.
  const told = ids.length ? await db.select({ id: signupSaid.userId, words: signupSaid.words }).from(signupSaid).where(and(inArray(signupSaid.userId, ids), eq(signupSaid.key, KEPT.told))) : [];
  const answered = told.length ? await db.select({ id: questionnaireAnswers.userId, q: questionnaireAnswers.questionId }).from(questionnaireAnswers).where(and(inArray(questionnaireAnswers.userId, told.map((r) => r.id)), inArray(questionnaireAnswers.questionId, ["s2", "s3"]))) : [];
  const mentioned = new Map(told.filter((r) => r.words && answered.filter((a) => a.id === r.id).length < 2).map((r) => [r.id, r.words]));

  const patients = rows.map((r) => ({
    id: r.id,
    displayName: r.displayName,
    mobile: r.mobile,
    email: r.email,
    origin: r.origin === "centre" ? ("centre" as const) : ("direct" as const),
    stage: stageOf(r),
    safetyNotAsked: notAsked.has(r.id),
    signsMentioned: mentioned.get(r.id) ?? null,
    openFlags: (byUser.get(r.id) ?? []).map((f) => ({
      id: f.id,
      kind: f.kind,
      questionId: f.questionId,
      stopped: f.stopped === 1,
      createdAt: f.createdAt.toISOString(),
    })),
  }));
  // Flagged patients first, then by stage so the ones needing the next step are near the top.
  const order: Record<Stage, number> = { questionnaire: 0, profile: 1, ready: 2 };
  patients.sort((a, b) => Number(b.openFlags.length > 0) - Number(a.openFlags.length > 0) || order[a.stage] - order[b.stage]);
  res.json(ListClinicPatientsResponse.parse({ patients }));
});

/** A physio adds a patient who will be seen at a centre. They skip the questionnaire and get an invite code to share. */
clinicRouter.post("/clinic/patients", requireRole("clinician", "admin"), async (req, res) => {
  const parsed = AddClinicPatientBody.safeParse(req.body);
  if (!parsed.success) return void res.status(400).json({ error: "Enter the patient's name and WhatsApp number (with country code). An email is optional." });
  const { db } = await getDb();
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.mobile, parsed.data.mobile)).limit(1);
  if (existing) return void res.status(409).json({ error: "That mobile number already has a Kynex account." });
  const [created] = await db
    .insert(users)
    .values({
      mobile: parsed.data.mobile,
      clinicId: req.user!.clinicId,
      role: "patient",
      origin: "centre",
      displayName: parsed.data.displayName.trim(),
      // Optional details from the clinic; the patient confirms them when they first sign in.
      dateOfBirth: parsed.data.dateOfBirth ?? null,
      gender: parsed.data.gender ?? null,
      contactEmail: parsed.data.email?.trim().toLowerCase() || null,
    })
    .returning({ id: users.id });
  // The physio who adds the patient becomes their care team (an admin adding leaves it for later).
  if (req.user!.role === "clinician") {
    await db.insert(schema.careTeams).values({ patientId: created!.id, clinicianId: req.user!.id, clinicId: req.user!.clinicId }).onConflictDoNothing();
  }
  const invite = await issueInvite(created!.id, req.user!.clinicId, req.user!.id);
  res.status(201).json(
    AddClinicPatientResponse.parse({
      patient: {
        id: created!.id,
        displayName: parsed.data.displayName.trim(),
        mobile: parsed.data.mobile,
        email: parsed.data.email?.trim().toLowerCase() || null,
        origin: "centre",
        stage: "profile",
        safetyNotAsked: false,
        signsMentioned: null,
        openFlags: [],
      },
      invite: { code: invite.code, expiresAt: invite.expiresAt.toISOString() },
    }),
  );
});

/** A fresh invite code for a patient at this clinic (Share). Any earlier unused code stops working. */
clinicRouter.post("/clinic/patients/:patientId/invite", requireRole("clinician", "admin"), async (req, res) => {
  const patientId = String(req.params.patientId);
  const { db } = await getDb();
  const [patient] = /^[0-9a-f-]{36}$/i.test(patientId)
    ? await db
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.id, patientId), eq(users.clinicId, req.user!.clinicId), eq(users.role, "patient")))
        .limit(1)
    : [];
  if (!patient) return void res.status(404).json({ error: "No such patient at your clinic." });
  const invite = await issueInvite(patient.id, req.user!.clinicId, req.user!.id);
  res.setHeader("Cache-Control", "no-store");
  res.status(201).json(CreateClinicInviteResponse.parse({ code: invite.code, expiresAt: invite.expiresAt.toISOString() }));
});

/** The clinic has spoken to the patient about a flag. A stop clears and the patient can go on. */
clinicRouter.post("/clinic/safety-flags/:flagId/acknowledge", requireRole("clinician", "admin"), async (req, res) => {
  const flagId = String(req.params.flagId);
  const { db } = await getDb();
  const [flag] = await db
    .select({ id: safetyFlags.id, clinicId: safetyFlags.clinicId })
    .from(safetyFlags)
    .where(eq(safetyFlags.id, flagId))
    .limit(1);
  if (!flag || flag.clinicId !== (req.user as SignedInUser).clinicId) {
    return void res.status(404).json({ error: "No such safety flag at your clinic." });
  }
  await db.update(safetyFlags).set({ acknowledgedAt: new Date() }).where(eq(safetyFlags.id, flagId));
  res.status(204).end();
});
