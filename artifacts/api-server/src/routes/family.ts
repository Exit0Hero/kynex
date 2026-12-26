import {
  AskToFollowParams,
  GetFollowingResponse,
  GetMyFamilyResponse,
  SendCheerBody,
  SendCheerParams,
  SendSampleCheerBody,
  SendSampleCheerParams,
  ThankFamilyCheerParams,
  UpdateFamilyMemberBody,
  UpdateFamilyMemberParams,
  ViewAsFamilyMemberParams,
  ViewAsFamilyMemberResponse,
} from "@kynex/api-zod";
import { getDb, schema } from "@kynex/db";
import { and, eq, ne } from "drizzle-orm";
import { Router } from "express";
import { openTesting } from "../auth/open-testing.ts";
import { isTestAccount } from "../auth/reset-journey.ts";
import { requireRole } from "../auth/sessions.ts";
import { current, familyOverview, followRow, followingFor } from "../family/links.ts";

const { familyCheers, familyLinks, users } = schema;

export const familyRouter = Router();

const NOT_FOUND = { error: "No such person in your Kin." };

/** "98765 43210", "+91 98765-43210" and "9876543210" all become "+919876543210". */
function normaliseMobile(input: string): string | null {
  const digits = input.replace(/[\s\-()]/g, "");
  const full = /^[6-9][0-9]{9}$/.test(digits) ? `+91${digits}` : digits;
  return /^\+91[6-9][0-9]{9}$/.test(full) ? full : null;
}

/* ------------------------------------------------------------------ the patient's side */

familyRouter.get("/me/family", requireRole("patient"), async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json(GetMyFamilyResponse.parse(await familyOverview(req.user!)));
});

/** One person in this patient's own Kin, as they count right now. */
async function myMember(patientId: string, memberId: string) {
  const { db } = await getDb();
  const [link] = await db.select().from(familyLinks).where(and(eq(familyLinks.id, memberId), eq(familyLinks.patientId, patientId)));
  return link ? current(link) : undefined;
}

/** Give or stop access, change what they can see, set their number, or answer their request. */
familyRouter.put("/me/family/:memberId", requireRole("patient"), async (req, res) => {
  const params = UpdateFamilyMemberParams.safeParse(req.params);
  const body = UpdateFamilyMemberBody.safeParse(req.body);
  if (!params.success) return void res.status(404).json(NOT_FOUND);
  if (!body.success) return void res.status(400).json({ error: "Check what you entered and try again." });
  const me = req.user!;
  const { db } = await getDb();
  const link = await myMember(me.id, params.data.memberId);
  if (!link) return void res.status(404).json(NOT_FOUND);

  const change: Partial<typeof familyLinks.$inferInsert> = { updatedAt: new Date() };

  if (body.data.mobile !== undefined) {
    const mobile = normaliseMobile(body.data.mobile);
    if (!mobile) return void res.status(400).json({ error: "Enter a mobile number with ten digits, like 98765 43210." });
    if (mobile === me.mobile) return void res.status(400).json({ error: "That is your own number. Enter the number of the person you are adding." });
    if (mobile !== link.mobile) {
      const [elsewhere] = await db.select({ id: familyLinks.id }).from(familyLinks).where(and(eq(familyLinks.patientId, me.id), eq(familyLinks.mobile, mobile), ne(familyLinks.id, link.id)));
      if (elsewhere) return void res.status(409).json({ error: "That number is already used for someone else in your Kin." });
      const [account] = await db.select({ role: users.role }).from(users).where(eq(users.mobile, mobile));
      if (account && account.role !== "family") return void res.status(409).json({ error: "That number already has a Kynex account of its own. Use a different number." });
      change.mobile = mobile;
      // A new number is a new person: they have not joined yet.
      change.memberUserId = null;
      change.joinedAt = null;
    }
  }
  const mobileAfter = change.mobile ?? link.mobile;

  if (body.data.access === true) {
    // In open testing a person can be shown without a number of their own (the patient opens their page from Kin).
    if (!mobileAfter && !openTesting()) return void res.status(400).json({ error: `Add ${link.name}'s mobile number first, so ${link.name} can open Kynex.` });
    change.access = true;
    change.requested = false;
    change.decidedBy = "patient";
    if (!link.allowedAt) {
      change.allowedAt = new Date();
      // First time: only progress is on. The patient adds the rest.
      change.permProgress = body.data.progress ?? true;
      // Anything the test app had switched on by itself does not carry over into a real yes.
      if (!openTesting()) {
        change.permReports = false;
        change.permMessages = false;
      }
    }
  } else if (body.data.access === false) {
    change.access = false;
    change.decidedBy = "patient";
  }
  if (body.data.progress !== undefined) change.permProgress = body.data.progress;
  if (body.data.reports !== undefined) change.permReports = body.data.reports;
  if (body.data.messages !== undefined) change.permMessages = body.data.messages;
  if (body.data.dismissRequest) change.requested = false;

  await db.update(familyLinks).set(change).where(eq(familyLinks.id, link.id));
  res.json(GetMyFamilyResponse.parse(await familyOverview(me)));
});

familyRouter.post("/me/family/cheers/:cheerId/thank", requireRole("patient"), async (req, res) => {
  const params = ThankFamilyCheerParams.safeParse(req.params);
  if (!params.success) return void res.status(404).json(NOT_FOUND);
  const { db } = await getDb();
  const done = await db
    .update(familyCheers)
    .set({ thankedAt: new Date() })
    .where(and(eq(familyCheers.id, params.data.cheerId), eq(familyCheers.patientId, req.user!.id)))
    .returning({ id: familyCheers.id });
  if (!done.length) return void res.status(404).json(NOT_FOUND);
  res.json(GetMyFamilyResponse.parse(await familyOverview(req.user!)));
});

/** What this person sees: the patient's own recovery, cut down to what they have allowed this person. */
familyRouter.get("/me/family/:memberId/view", requireRole("patient"), async (req, res) => {
  const params = ViewAsFamilyMemberParams.safeParse(req.params);
  const link = params.success ? await myMember(req.user!.id, params.data.memberId) : undefined;
  if (!link) return void res.status(404).json(NOT_FOUND);
  res.setHeader("Cache-Control", "no-store");
  res.json(ViewAsFamilyMemberResponse.parse(await followRow(link, req.user!.displayName)));
});

/** Test accounts only: a cheer as this person would send it, so one phone can show both sides. Same rules as a real one. */
familyRouter.post("/me/family/:memberId/sample-cheer", requireRole("patient"), async (req, res) => {
  const params = SendSampleCheerParams.safeParse(req.params);
  const body = SendSampleCheerBody.safeParse(req.body);
  if (!isTestAccount(req.user!.mobile)) return void res.status(403).json({ error: "Only test accounts can do this." });
  if (!params.success) return void res.status(404).json(NOT_FOUND);
  if (!body.success) return void res.status(400).json({ error: "Choose one of the messages." });
  const link = await myMember(req.user!.id, params.data.memberId);
  if (!link) return void res.status(404).json(NOT_FOUND);
  if (!link.access || !link.permMessages) return void res.status(403).json({ error: `Messages are off for ${link.name}.` });
  const { db } = await getDb();
  await db.insert(familyCheers).values({ clinicId: link.clinicId, linkId: link.id, patientId: link.patientId, text: body.data.text });
  res.json(GetMyFamilyResponse.parse(await familyOverview(req.user!)));
});

/* ------------------------------------------------------------------ the family member's side */

familyRouter.get("/family/following", requireRole("family"), async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json(GetFollowingResponse.parse(await followingFor(req.user!)));
});

/** A link belongs to this family member when it carries their number (or their account). */
async function ownLink(user: { id: string; mobile: string | null }, linkId: string) {
  const { db } = await getDb();
  const [link] = await db.select().from(familyLinks).where(eq(familyLinks.id, linkId));
  if (!link) return undefined;
  return link.memberUserId === user.id || (!!user.mobile && link.mobile === user.mobile) ? current(link) : undefined;
}

familyRouter.post("/family/following/:linkId/ask", requireRole("family"), async (req, res) => {
  const params = AskToFollowParams.safeParse(req.params);
  const link = params.success ? await ownLink(req.user!, params.data.linkId) : undefined;
  if (!link) return void res.status(404).json({ error: "No such person." });
  if (!link.access && !link.requested) {
    const { db } = await getDb();
    await db.update(familyLinks).set({ requested: true, requestedAt: new Date(), updatedAt: new Date() }).where(eq(familyLinks.id, link.id));
  }
  res.json(GetFollowingResponse.parse(await followingFor(req.user!)));
});

familyRouter.post("/family/following/:linkId/cheer", requireRole("family"), async (req, res) => {
  const params = SendCheerParams.safeParse(req.params);
  const body = SendCheerBody.safeParse(req.body);
  if (!params.success) return void res.status(404).json({ error: "No such person." });
  if (!body.success) return void res.status(400).json({ error: "Choose one of the messages." });
  const link = await ownLink(req.user!, params.data.linkId);
  if (!link) return void res.status(404).json({ error: "No such person." });
  // The patient decides: no access, or messages off, means nothing is sent.
  if (!link.access || !link.permMessages) return void res.status(403).json({ error: "This person has not turned messages on for you." });
  const { db } = await getDb();
  await db.insert(familyCheers).values({ clinicId: link.clinicId, linkId: link.id, patientId: link.patientId, text: body.data.text });
  res.json(GetFollowingResponse.parse(await followingFor(req.user!)));
});
