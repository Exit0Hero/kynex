import { AcceptConsentBody, GetMeResponse, SaveProfileBody } from "@kynex/api-zod";
import { getDb, schema } from "@kynex/db";
import { eq } from "drizzle-orm";
import { Router } from "express";
import { recordConsent } from "../auth/consent.ts";
import { ageOn } from "../auth/age.ts";
import { isTestAccount, resetPatientJourney } from "../auth/reset-journey.ts";
import { requireRole } from "../auth/sessions.ts";
import { prepareTester } from "../care/starter.ts";
import { toMe } from "./auth.ts";

const { users } = schema;

/** The youngest age we let sign up. Adults only for now; QI Spine can change this. */
export const MIN_AGE = 18;
const MAX_AGE = 120;

export const meRouter = Router();

/** Patients tick the three consents. Staff don't need this. */
meRouter.post("/me/consent", requireRole("patient"), async (req, res) => {
  const parsed = AcceptConsentBody.safeParse(req.body);
  if (!parsed.success) return void res.status(400).json({ error: "All three ticks are needed to use Kynex." });
  await recordConsent(req.user!.id, req.user!.clinicId);
  res.json(GetMeResponse.parse(await toMe(req.user!)));
});

/** "Remind me later" on the dashboard sheet: hidden for a day. */
meRouter.post("/me/plan-prompt/dismiss", requireRole("patient"), async (req, res) => {
  const { db } = await getDb();
  await db.update(users).set({ planPromptDismissedAt: new Date(), updatedAt: new Date() }).where(eq(users.id, req.user!.id));
  res.json(GetMeResponse.parse(await toMe(req.user!)));
});

/** Test accounts only: start the whole journey again (consent, profile, questionnaire). */
meRouter.post("/me/start-again", requireRole("patient"), async (req, res) => {
  if (!isTestAccount(req.user!.mobile)) return void res.status(403).json({ error: "Only test accounts can start again." });
  await resetPatientJourney(req.user!.id);
  await prepareTester(req.user!.id, req.user!.clinicId);
  // req.user was read before the wipe, which also clears the name.
  res.json(GetMeResponse.parse(await toMe({ ...req.user!, displayName: "Patient" })));
});

/** Patients save the profile: name, date of birth, gender, city and language. */
meRouter.put("/me/profile", requireRole("patient"), async (req, res) => {
  const parsed = SaveProfileBody.safeParse(req.body);
  if (!parsed.success) return void res.status(400).json({ error: "Check the highlighted details and try again." });
  const body = parsed.data;
  const age = ageOn(body.dateOfBirth, new Date());
  if (age === undefined || age < MIN_AGE || age > MAX_AGE) {
    return void res.status(400).json({ error: `Enter your date of birth. Kynex is for people aged ${MIN_AGE} and over.` });
  }
  const { db } = await getDb();
  await db
    .update(users)
    .set({
      displayName: body.displayName.trim(),
      dateOfBirth: body.dateOfBirth,
      gender: body.gender,
      city: body.city.trim(),
      language: body.language,
      profileSavedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(users.id, req.user!.id));
  // req.user was read before this save, so pass the new name in.
  res.json(GetMeResponse.parse(await toMe({ ...req.user!, displayName: body.displayName.trim() })));
});
