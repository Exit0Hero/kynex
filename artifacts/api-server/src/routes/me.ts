import { AcceptConsentBody, GetMeResponse, SaveProfileBody } from "@kynex/api-zod";
import { getDb, schema } from "@kynex/db";
import { eq } from "drizzle-orm";
import { Router } from "express";
import { recordConsent } from "../auth/consent.ts";
import { ageOn } from "../auth/age.ts";
import { isTestAccount, resetPatientJourney } from "../auth/reset-journey.ts";
import { requireRole } from "../auth/sessions.ts";
import { MIN_AGE } from "../questionnaire/logic.ts";
import { signupMode } from "../questionnaire/switch.ts";
import { toMe } from "./auth.ts";

const { users } = schema;

/** The youngest age we let sign up (18, in questionnaire/logic.ts). Adults only for now; QI Spine can change this. */
export { MIN_AGE };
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
  res.json(GetMeResponse.parse(await toMe(req.user!)));
});

/**
 * Patients save the profile: name, date of birth, gender, city and language.
 *
 * Upstream (29 Dec 2026 sync) made date of birth, gender and city optional because its 12-question sign-up asks age,
 * gender and place instead. In this fork date of birth and gender are ALWAYS required, with the adult-only check (owner,
 * 29 Dec 2026): age is worked out from the confirmed date of birth and never asked separately, and gender is asked once,
 * here. Only the city may wait while the 12-question sign-up is on (KYNEX_NEW_SIGNUP=twelve), which asks the place later.
 */
meRouter.put("/me/profile", requireRole("patient"), async (req, res) => {
  const parsed = SaveProfileBody.safeParse(req.body);
  if (!parsed.success) return void res.status(400).json({ error: "Check the highlighted details and try again." });
  const body = parsed.data;
  const city = body.city?.trim() ?? "";
  if (!body.dateOfBirth || !body.gender || (signupMode() !== "twelve" && !city)) {
    return void res.status(400).json({ error: "Check the highlighted details and try again." });
  }
  const age = body.dateOfBirth ? ageOn(body.dateOfBirth, new Date()) : undefined;
  if (body.dateOfBirth && (age === undefined || age < MIN_AGE || age > MAX_AGE)) {
    return void res.status(400).json({ error: `Enter your date of birth. Kynex is for people aged ${MIN_AGE} and over.` });
  }
  const { db } = await getDb();
  const [before] = await db.select({ city: users.city }).from(users).where(eq(users.id, req.user!.id));
  await db
    .update(users)
    .set({
      displayName: body.displayName.trim(),
      ...(body.dateOfBirth ? { dateOfBirth: body.dateOfBirth } : {}),
      ...(body.gender ? { gender: body.gender } : {}),
      // A new place typed in Account: the PIN code from sign-up no longer describes it.
      ...(city ? { city, ...(city !== before?.city ? { homePin: null } : {}) } : {}),
      language: body.language,
      profileSavedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(users.id, req.user!.id));
  // req.user was read before this save, so pass the new name in.
  res.json(GetMeResponse.parse(await toMe({ ...req.user!, displayName: body.displayName.trim() })));
});
