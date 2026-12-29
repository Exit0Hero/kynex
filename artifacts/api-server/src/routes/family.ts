import {
  AskToFollowParams,
  AddFamilyMemberBody,
  GetFollowingResponse,
  GetMyFamilyResponse,
  SendFamilyCheerBody,
  SendFamilyCheerParams,
  ThankFamilyCheerParams,
  UpdateFamilyMemberBody,
  UpdateFamilyMemberParams,
  ViewAsFamilyMemberParams,
  ViewAsFamilyMemberResponse,
} from "@kynex/api-zod";
import { getDb, schema } from "@kynex/db";
import { and, eq, ne } from "drizzle-orm";
import { Router } from "express";
import { requireRole } from "../auth/sessions.ts";
import { familyOverview, followRow, followingFor } from "../family/links.ts";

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

familyRouter.post("/me/family", requireRole("patient"), async (req, res) => {
  const body = AddFamilyMemberBody.safeParse(req.body);
  if (!body.success) return void res.status(400).json({ error: "Enter the person's name, relationship and mobile number." });
  const me = req.user!;
  const name = body.data.name.trim();
  if (!name) return void res.status(400).json({ error: "Enter the person's name." });
  const mobile = normaliseMobile(body.data.mobile);
  if (!mobile) return void res.status(400).json({ error: "Enter a mobile number with ten digits, like 98765 43210." });
  if (mobile === me.mobile) return void res.status(400).json({ error: "That is your own number. Enter the number of the person you are adding." });

  const { db } = await getDb();
  const [existingLink] = await db.select({ id: familyLinks.id }).from(familyLinks).where(and(eq(familyLinks.patientId, me.id), eq(familyLinks.mobile, mobile)));
  if (existingLink) return void res.status(409).json({ error: "That number is already in your Kin." });
  const [account] = await db.select({ role: users.role }).from(users).where(eq(users.mobile, mobile));
  if (account && account.role !== "family") return void res.status(409).json({ error: "That number already has a Kynex account of its own. Use a different number." });

  await db.insert(familyLinks).values({
    clinicId: me.clinicId,
    patientId: me.id,
    name,
    relation: body.data.relation,
    mobile,
  });
  res.status(201).json(GetMyFamilyResponse.parse(await familyOverview(me)));
});

/** Give or stop access, change what they can see, set their number, or answer their request. */
familyRouter.put("/me/family/:memberId", requireRole("patient"), async (req, res) => {
  const params = UpdateFamilyMemberParams.safeParse(req.params);
  const body = UpdateFamilyMemberBody.safeParse(req.body);
  if (!params.success) return void res.status(404).json(NOT_FOUND);
  if (!body.success) return void res.status(400).json({ error: "Check what you entered and try again." });
  const me = req.user!;
  const { db } = await getDb();
  const [link] = await db.select().from(familyLinks).where(and(eq(familyLinks.id, params.data.memberId), eq(familyLinks.patientId, me.id)));
  if (!link) return void res.status(404).json(NOT_FOUND);

  const change: Partial<typeof familyLinks.$inferInsert> = { updatedAt: new Date() };
  let mobileChanged = false;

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
      change.access = false;
      change.requested = false;
      change.requestedAt = null;
      change.permProgress = false;
      change.permReports = false;
      change.permMessages = false;
      change.allowedAt = null;
      mobileChanged = true;
    }
  }
  if (body.data.access === true) {
    change.access = true;
    change.requested = false;
    if (!link.allowedAt || mobileChanged) {
      change.allowedAt = new Date();
    }
  } else if (body.data.access === false) {
    change.access = false;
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

/**
 * What this person sees: the patient's own recovery, cut down to exactly what they have allowed this person
 * (the same followRow the family member gets). Patient only, own Kin only.
 */
familyRouter.get("/me/family/:memberId/view", requireRole("patient"), async (req, res) => {
  const params = ViewAsFamilyMemberParams.safeParse(req.params);
  if (!params.success) return void res.status(404).json(NOT_FOUND);
  const { db } = await getDb();
  const [link] = await db.select().from(familyLinks).where(and(eq(familyLinks.id, params.data.memberId), eq(familyLinks.patientId, req.user!.id)));
  if (!link) return void res.status(404).json(NOT_FOUND);
  res.setHeader("Cache-Control", "no-store");
  res.json(ViewAsFamilyMemberResponse.parse(await followRow(link, req.user!.displayName)));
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
  return link.memberUserId === user.id || (!!user.mobile && link.mobile === user.mobile) ? link : undefined;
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
  const params = SendFamilyCheerParams.safeParse(req.params);
  const body = SendFamilyCheerBody.safeParse(req.body);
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
