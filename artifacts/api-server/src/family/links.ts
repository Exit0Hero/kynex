import { getDb, schema } from "@kynex/db";
import { and, desc, eq, inArray, ne, or } from "drizzle-orm";
import { loadPlan } from "../care/plans.ts";
import { sessionRows } from "../care/reports.ts";
import { addDays, today } from "../care/time.ts";

const { familyCheers, familyLinks, sessionExercises, sessions, users } = schema;
type Link = typeof familyLinks.$inferSelect;

const maskMobile = (mobile: string) => `•••• ${mobile.slice(-4)}`;

function toMember(link: Link) {
  return {
    id: link.id,
    name: link.name,
    relation: link.relation,
    maskedMobile: maskMobile(link.mobile),
    access: link.access,
    requested: link.requested && !link.access,
    joined: link.joinedAt !== null,
    permissions: {
      progress: link.access && link.permProgress,
      reports: link.access && link.permReports,
      messages: link.access && link.permMessages,
    },
  };
}

/** The patient's real contacts and cheers; an empty list stays empty. */
export async function familyOverview(patient: { id: string }) {
  const { db } = await getDb();
  const members = await db.select().from(familyLinks).where(eq(familyLinks.patientId, patient.id)).orderBy(familyLinks.createdAt);
  const cheers = await db.select().from(familyCheers).where(eq(familyCheers.patientId, patient.id)).orderBy(desc(familyCheers.createdAt)).limit(20);
  const byId = new Map(members.map((member) => [member.id, member]));
  return {
    members: members.map(toMember),
    cheers: cheers.flatMap((cheer) => {
      const link = byId.get(cheer.linkId);
      return link?.access && link.permMessages
        ? [{ id: cheer.id, from: link.name, relation: link.relation, text: cheer.text, createdAt: cheer.createdAt.toISOString(), thanked: cheer.thankedAt !== null }]
        : [];
    }),
  };
}

async function progressOf(patientId: string, clinicId: string) {
  const { db } = await getDb();
  const all = await db.select().from(sessions).where(eq(sessions.patientId, patientId)).orderBy(sessions.startedAt);
  const done = all.filter((session) => session.status !== "red-flag" && session.status !== "in-progress");
  const pains = done.map((session) => session.checkIn?.pain).filter((pain): pain is number => typeof pain === "number");
  const days = new Set(done.map((session) => session.day));
  const now = today();
  let cursor = days.has(now) ? now : addDays(now, -1);
  let streakDays = 0;
  while (days.has(cursor)) {
    streakDays++;
    cursor = addDays(cursor, -1);
  }
  const plan = await loadPlan(patientId, clinicId, now);
  const todays = done.filter((session) => session.day === now).map((session) => session.id);
  const finished = todays.length
    ? await db.select({ item: sessionExercises.prescriptionItemId }).from(sessionExercises).where(inArray(sessionExercises.sessionId, todays))
    : [];
  return {
    painFirst: pains[0] ?? null,
    painLatest: pains[pains.length - 1] ?? null,
    streakDays,
    sessionsDone: done.length,
    todayDone: new Set(finished.map((item) => item.item).filter((item): item is string => !!item)).size,
    todayPlanned: plan?.items.length ?? 0,
  };
}

async function reportsOf(patientId: string) {
  const { db } = await getDb();
  const rows = await db
    .select()
    .from(sessions)
    .where(and(eq(sessions.patientId, patientId), ne(sessions.status, "red-flag"), ne(sessions.status, "in-progress")))
    .orderBy(desc(sessions.startedAt))
    .limit(10);
  return (await sessionRows(rows)).map((row) => ({
    id: row.id,
    day: row.day,
    startedAt: row.startedAt,
    status: row.status,
    exercises: row.exercises,
    painBefore: row.painBefore,
    painAfter: row.painAfter,
  }));
}

/**
 * What a family member sees of one patient. Only explicit patient permissions decide which recovery fields leave the
 * server: with access off, or a permission off, that part is null. Also used for the patient's own "see what they
 * see" view (GET /me/family/:memberId/view, from upstream 55515559), so the preview can never show more than the member.
 */
export async function followRow(link: Link, patientName: string) {
  const permissions = {
    progress: link.access && link.permProgress,
    reports: link.access && link.permReports,
    messages: link.access && link.permMessages,
  };
  return {
    linkId: link.id,
    patientName,
    relation: link.relation,
    memberName: link.name,
    access: link.access,
    requested: link.requested && !link.access,
    permissions,
    progress: permissions.progress ? await progressOf(link.patientId, link.clinicId) : null,
    reports: permissions.reports ? await reportsOf(link.patientId) : null,
  };
}

/** Everyone a family member follows. */
export async function followingFor(user: { id: string; mobile: string | null }) {
  const { db } = await getDb();
  const where = user.mobile ? or(eq(familyLinks.memberUserId, user.id), eq(familyLinks.mobile, user.mobile)) : eq(familyLinks.memberUserId, user.id);
  const links = await db
    .select({ link: familyLinks, patientName: users.displayName })
    .from(familyLinks)
    .innerJoin(users, eq(users.id, familyLinks.patientId))
    .where(where);
  const following = [];
  for (const { link, patientName } of links) {
    if (link.mobile === user.mobile && (link.memberUserId !== user.id || !link.joinedAt)) {
      await db
        .update(familyLinks)
        .set({ memberUserId: user.id, joinedAt: link.joinedAt ?? new Date(), updatedAt: new Date() })
        .where(eq(familyLinks.id, link.id));
    }
    following.push(await followRow(link, patientName));
  }
  return { following };
}
