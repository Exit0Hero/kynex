import { GetMeResponse, RequestSignInCodeBody, SignInBody, SignInResponse, SignInWithInviteBody, VerifySignInCodeBody } from "@kynex/api-zod";
import { getDb, schema } from "@kynex/db";
import { eq, sql } from "drizzle-orm";
import { Router } from "express";
import { isTestAccount } from "../auth/reset-journey.ts";
import rateLimit from "express-rate-limit";
import { DUMMY_HASH, verifyPassword } from "../auth/passwords.ts";
import {
  CODE_LOCK_MINUTES,
  CodesNotReadyError,
  LockedError,
  MAX_WRONG_CODES,
  TooManyCodesError,
  TooSoonError,
  activeCode,
  hashCode,
  issueCode,
  maskMobile,
} from "../auth/sign-in-codes.ts";
import { hasFullConsent } from "../auth/consent.ts";
import { DEMO_INVITE_CODES, redeemInvite } from "../auth/invite-codes.ts";
import { openTesting } from "../auth/open-testing.ts";
import { prepareTester } from "../care/starter.ts";

/** "Remind me later" hides the dashboard sheet for this many hours. */
export const PLAN_PROMPT_HOURS = 24;
import { CLINIC_NAME } from "../auth/test-accounts.ts";
import { endSession, requireRole, startSession, type SignedInUser } from "../auth/sessions.ts";

const { clinics, signInCodes, users } = schema;

export const MAX_WRONG_PASSWORDS = 5;
export const LOCK_MINUTES = 15;
const WRONG = "Email or password is wrong.";
const WRONG_CODE = "That code is wrong or has expired. Ask for a new one.";

export const authRouter = Router();

// On top of the per-account lock: at most 20 sign-in attempts per 15 minutes from one network address.
// SIGN_IN_LIMIT is only changed by the test suite, which signs in many times in a few seconds.
const signInLimit = rateLimit({
  windowMs: 15 * 60_000,
  limit: Number(process.env.SIGN_IN_LIMIT ?? 20),
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many sign-in attempts from this network. Please wait 15 minutes." },
});

// Patients' codes have their own count. In open testing a whole office may sign in from one network at once.
const codeLimit = rateLimit({
  windowMs: 15 * 60_000,
  limit: () => (openTesting() ? 600 : Number(process.env.SIGN_IN_LIMIT ?? 20)),
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many sign-in attempts from this network. Please wait 15 minutes." },
});

/** Staff sign in with email and password. Patients can't use this; they sign in with a code. */
authRouter.post("/auth/sign-in", signInLimit, async (req, res) => {
  const parsed = SignInBody.safeParse(req.body);
  if (!parsed.success) return void res.status(400).json({ error: "Enter your email and password." });
  const email = parsed.data.email.trim().toLowerCase();

  const { db } = await getDb();
  const [user] = await db
    .select({ user: users, clinicName: clinics.name })
    .from(users)
    .innerJoin(clinics, eq(clinics.id, users.clinicId))
    .where(eq(users.email, email))
    .limit(1);

  if (!user || user.user.role === "patient" || user.user.role === "family" || !user.user.passwordHash) {
    await verifyPassword(parsed.data.password, DUMMY_HASH); // same delay as a real check
    return void res.status(401).json({ error: WRONG });
  }
  const account = user.user;
  if (account.lockedUntil && account.lockedUntil > new Date()) {
    return void res.status(423).json(lockedBody(account.lockedUntil));
  }

  if (!(await verifyPassword(parsed.data.password, account.passwordHash ?? DUMMY_HASH))) {
    // Count the miss in the database itself, so two attempts at once can't both slip through.
    const [after] = await db
      .update(users)
      .set({ failedSignIns: sql`${users.failedSignIns} + 1`, updatedAt: new Date() })
      .where(eq(users.id, account.id))
      .returning({ failedSignIns: users.failedSignIns });
    if ((after?.failedSignIns ?? 0) >= MAX_WRONG_PASSWORDS) {
      const lockedUntil = new Date(Date.now() + LOCK_MINUTES * 60_000);
      await db.update(users).set({ failedSignIns: 0, lockedUntil, updatedAt: new Date() }).where(eq(users.id, account.id));
      return void res.status(423).json(lockedBody(lockedUntil));
    }
    return void res.status(401).json({ error: WRONG });
  }

  await db
    .update(users)
    .set({ failedSignIns: 0, lockedUntil: null, lastSignInAt: new Date(), updatedAt: new Date() })
    .where(eq(users.id, account.id));
  await startSession(res, account);
  res.json(SignInResponse.parse(await toMe({ ...account, clinicName: user.clinicName, sessionId: "" })));
});

/** Patients: send a one-time code by SMS to their mobile number. */
authRouter.post("/auth/code", codeLimit, async (req, res) => {
  const parsed = RequestSignInCodeBody.safeParse(req.body);
  if (!parsed.success) return void res.status(400).json({ error: "Enter a mobile number with its country code, like +91 98765 43210." });
  const mobile = parsed.data.mobile;
  try {
    await issueCode(mobile);
    res.status(202).json({ maskedMobile: maskMobile(mobile), resendInSeconds: 30 });
  } catch (err) {
    if (err instanceof LockedError) {
      return void res.status(423).json(lockedBody(err.lockedUntil));
    }
    if (err instanceof TooSoonError) {
      return void res.status(429).json({ error: `Wait ${err.waitSeconds} seconds before asking for another code.`, resendInSeconds: err.waitSeconds });
    }
    if (err instanceof TooManyCodesError) {
      return void res.status(429).json({ error: "Too many codes asked for this number this hour. Try again later." });
    }
    if (err instanceof CodesNotReadyError) {
      return void res.status(503).json({ error: "Codes can't be sent yet. Please try again later." });
    }
    throw err;
  }
});

/** Patients: check the code. The first successful sign in creates the patient's account. */
authRouter.post("/auth/code/verify", codeLimit, async (req, res) => {
  const parsed = VerifySignInCodeBody.safeParse(req.body);
  if (!parsed.success) return void res.status(400).json({ error: "Enter the 6-digit code." });
  const { mobile, code } = parsed.data;
  const { db } = await getDb();

  const row = await activeCode(mobile);
  if (!row) return void res.status(401).json({ error: WRONG_CODE });
  if (row.lockedUntil && row.lockedUntil > new Date()) {
    return void res.status(423).json(lockedBody(row.lockedUntil));
  }

  if (hashCode(row.id, code) !== row.codeHash) {
    const [after] = await db
      .update(signInCodes)
      .set({ wrongTries: sql`${signInCodes.wrongTries} + 1` })
      .where(eq(signInCodes.id, row.id))
      .returning({ wrongTries: signInCodes.wrongTries });
    if ((after?.wrongTries ?? 0) >= MAX_WRONG_CODES) {
      const lockedUntil = new Date(Date.now() + CODE_LOCK_MINUTES * 60_000);
      await db.update(signInCodes).set({ lockedUntil }).where(eq(signInCodes.id, row.id));
      return void res.status(423).json(lockedBody(lockedUntil));
    }
    return void res.status(401).json({ error: WRONG_CODE });
  }

  // Use the code once. The condition stops two requests with the same code both getting in.
  const used = await db
    .update(signInCodes)
    .set({ usedAt: new Date() })
    .where(sql`${signInCodes.id} = ${row.id} and ${signInCodes.usedAt} is null`)
    .returning({ id: signInCodes.id });
  if (used.length === 0) return void res.status(401).json({ error: WRONG_CODE });

  const [found] = await db
    .select({ user: users, clinicName: clinics.name })
    .from(users)
    .innerJoin(clinics, eq(clinics.id, users.clinicId))
    .where(eq(users.mobile, mobile))
    .limit(1);
  let account = found;

  if (account && account.user.role !== "patient" && account.user.role !== "family") {
    // Staff don't sign in by code.
    return void res.status(401).json({ error: WRONG_CODE });
  }
  // A number a patient has given to a family member opens a family account, not a patient one.
  if (!account && (await isFamilyNumber(mobile))) {
    const [clinic] = await db.select({ id: clinics.id, name: clinics.name }).from(clinics).where(eq(clinics.name, CLINIC_NAME)).limit(1);
    if (!clinic) return void res.status(503).json({ error: "Kynex isn't set up yet. Please try again later." });
    const [link] = await db.select({ name: schema.familyLinks.name }).from(schema.familyLinks).where(eq(schema.familyLinks.mobile, mobile)).limit(1);
    const [created] = await db.insert(users).values({ mobile, clinicId: clinic.id, role: "family", displayName: link?.name ?? "Family" }).returning();
    account = { user: created!, clinicName: clinic.name };
  }
  if (!account) {
    const [clinic] = await db.select({ id: clinics.id, name: clinics.name }).from(clinics).where(eq(clinics.name, CLINIC_NAME)).limit(1);
    if (!clinic) return void res.status(503).json({ error: "Kynex isn't set up yet. Please try again later." });
    const [created] = await db
      .insert(users)
      .values({ mobile, clinicId: clinic.id, role: "patient", displayName: "Patient" })
      .returning();
    account = { user: created!, clinicName: clinic.name };
  }
  if (account.user.role === "patient") await prepareTester(account.user.id, account.user.clinicId);

  await db
    .update(users)
    .set({ lastSignInAt: new Date(), updatedAt: new Date() })
    .where(eq(users.id, account.user.id));
  await startSession(res, account.user);
  res.json(SignInResponse.parse(await toMe({ ...account.user, clinicName: account.clinicName, sessionId: "" })));
});

/**
 * Clinic patients: sign in with the 8-digit code the clinic sent on WhatsApp or email.
 * Their account is ready (name, physio, plan), so the details step is skipped; consent is still theirs to give.
 */
authRouter.post("/auth/invite", signInLimit, async (req, res) => {
  const parsed = SignInWithInviteBody.safeParse({ code: String(req.body?.code ?? "").replace(/\s/g, "") });
  if (!parsed.success) return void res.status(400).json({ error: "Enter the 8-digit code from your clinic." });
  const { code } = parsed.data;
  const { db } = await getDb();

  const demoMobile = DEMO_INVITE_CODES.get(code);
  let where;
  if (demoMobile) where = eq(users.mobile, demoMobile);
  else {
    const patientId = await redeemInvite(code);
    if (patientId) where = eq(users.id, patientId);
  }
  const [account] = where
    ? await db.select({ user: users, clinicName: clinics.name }).from(users).innerJoin(clinics, eq(clinics.id, users.clinicId)).where(where).limit(1)
    : [];
  if (!account || account.user.role !== "patient") {
    return void res.status(401).json({ error: "That code is wrong, used or expired. Ask your clinic to send a new one." });
  }

  const now = new Date();
  await db
    .update(users)
    .set({ lastSignInAt: now, updatedAt: now, ...(account.user.profileSavedAt || account.user.origin !== "centre" ? {} : { profileSavedAt: now }) })
    .where(eq(users.id, account.user.id));
  await startSession(res, account.user);
  res.json(SignInResponse.parse(await toMe({ ...account.user, clinicName: account.clinicName, sessionId: "" })));
});

authRouter.post("/auth/sign-out", async (req, res) => {
  await endSession(req, res);
  res.status(204).end();
});

authRouter.get("/auth/me", requireRole("patient", "clinician", "admin", "family"), async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json(GetMeResponse.parse(await toMe(req.user!)));
});

async function isFamilyNumber(mobile: string): Promise<boolean> {
  const { db } = await getDb();
  const [row] = await db.select({ id: schema.familyLinks.id }).from(schema.familyLinks).where(eq(schema.familyLinks.mobile, mobile)).limit(1);
  return !!row;
}

function lockedBody(lockedUntil: Date) {
  return {
    error: `Too many wrong entries. This is locked for ${LOCK_MINUTES} minutes.`,
    lockedUntil: lockedUntil.toISOString(),
  };
}

/** The patient's physio (their care team clinician), for the "Invited by" card and Care. */
async function physioOf(patientId: string): Promise<string | null> {
  const { db } = await getDb();
  const [row] = await db
    .select({ name: users.displayName })
    .from(schema.careTeams)
    .innerJoin(users, eq(users.id, schema.careTeams.clinicianId))
    .where(eq(schema.careTeams.patientId, patientId))
    .limit(1);
  return row?.name ?? null;
}

/** The signed-in person as the app sees them, with what they still have to do (consent, profile). */
export async function toMe(user: Omit<SignedInUser, "sessionId"> & { sessionId?: string }) {
  const { db } = await getDb();
  const [profile] = await db
    .select({
      dateOfBirth: users.dateOfBirth,
      gender: users.gender,
      city: users.city,
      language: users.language,
      profileSavedAt: users.profileSavedAt,
      origin: users.origin,
      questionnaireDoneAt: users.questionnaireDoneAt,
      planPromptDismissedAt: users.planPromptDismissedAt,
    })
    .from(users)
    .where(eq(users.id, user.id));
  const patient = user.role === "patient";
  return {
    id: user.id,
    email: user.email ?? null,
    mobile: user.mobile ?? null,
    displayName: user.displayName,
    role: user.role,
    clinic: { id: user.clinicId, name: user.clinicName },
    freshSince: user.freshSince.toISOString(),
    language: (profile?.language === "hi" ? "hi" : "en") as "en" | "hi",
    dateOfBirth: profile?.dateOfBirth ?? null,
    gender: (profile?.gender as "female" | "male" | "other" | "prefer_not_to_say" | undefined) ?? null,
    city: profile?.city ?? null,
    origin: patient ? ((profile?.origin === "centre" ? "centre" : "direct") as "centre" | "direct") : null,
    physioName: patient ? await physioOf(user.id) : null,
    testAccount: patient && isTestAccount(user.mobile),
    assessmentDoneAt: patient ? (profile?.questionnaireDoneAt?.toISOString() ?? null) : null,
    // Staff never see the signup steps.
    onboarding: {
      consented: patient ? await hasFullConsent(user.id) : true,
      profileDone: patient ? !!profile?.profileSavedAt : true,
      // Direct patients see the questionnaire card; centre patients already have their details from the physio.
      questionnaireNeeded: patient && profile?.origin === "direct" && !profile.questionnaireDoneAt,
      planPromptHidden: patient && !!profile?.planPromptDismissedAt && Date.now() - profile.planPromptDismissedAt.getTime() < PLAN_PROMPT_HOURS * 3600_000,
    },
  };
}
