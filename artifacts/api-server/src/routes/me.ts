import { AcceptConsentBody, GetMeResponse, SaveProfileBody } from "@kynex/api-zod";
import { getDb, schema } from "@kynex/db";
import { eq } from "drizzle-orm";
import { Router } from "express";
import { recordConsent } from "../auth/consent.ts";
import { requireRole } from "../auth/sessions.ts";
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

/** Whole years between a YYYY-MM-DD date of birth and today, or undefined if the date isn't real or is in the future. */
export function ageOn(dateOfBirth: string, today: Date): number | undefined {
  const [y, m, d] = dateOfBirth.split("-").map(Number);
  if (!y || !m || !d) return undefined;
  const dob = new Date(Date.UTC(y, m - 1, d));
  if (dob.getUTCFullYear() !== y || dob.getUTCMonth() !== m - 1 || dob.getUTCDate() !== d) return undefined;
  if (dob > today) return undefined;
  let age = today.getUTCFullYear() - y;
  const birthdayPassed = today.getUTCMonth() + 1 > m || (today.getUTCMonth() + 1 === m && today.getUTCDate() >= d);
  if (!birthdayPassed) age -= 1;
  return age;
}
