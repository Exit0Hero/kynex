import { getDb, schema, type FamilyRelation, type FamilySlot } from "@kynex/db";
import { and, desc, eq, inArray, ne, or } from "drizzle-orm";
import { DEMO_MOBILES } from "../auth/test-accounts.ts";
import { loadPlan } from "../care/plans.ts";
import { sessionRows } from "../care/reports.ts";
import { addDays, today } from "../care/time.ts";

const { familyCheers, familyLinks, sessionExercises, sessions, users } = schema;

type Link = typeof familyLinks.$inferSelect;

/** The four fixed places and their fixed first names (D-104). The spouse is a husband for a woman, a wife for a man. */
export function slotsFor(gender: string | null | undefined): { slot: FamilySlot; relation: FamilyRelation; name: string }[] {
  const spouse = gender === "male" ? { relation: "wife" as const, name: "Sunita" } : { relation: "husband" as const, name: "Rajesh" };
  return [
    { slot: "spouse", ...spouse },
    { slot: "son", relation: "son", name: "Arjun" },
    { slot: "daughter", relation: "daughter", name: "Ananya" },
    { slot: "friend", relation: "friend", name: "Meera" },
  ];
}

/** Makes sure the patient has all four places (each starts with no access and no number). */
export async function ensureSlots(patient: { id: string; clinicId: string }): Promise<void> {
  const { db } = await getDb();
  const [row] = await db.select({ gender: users.gender }).from(users).where(eq(users.id, patient.id));
  await db
    .insert(familyLinks)
    .values(slotsFor(row?.gender).map((s) => ({ ...s, clinicId: patient.clinicId, patientId: patient.id })))
    .onConflictDoNothing({ target: [familyLinks.patientId, familyLinks.slot] });
}

const maskMobile = (m: string | null) => (m ? `•••• ${m.slice(-4)}` : null);

const toMember = (l: Link) => ({
  id: l.id,
  slot: l.slot,
  relation: l.relation,
  name: l.name,
  maskedMobile: maskMobile(l.mobile),
  access: l.access,
  requested: l.requested && !l.access,
  joined: l.joinedAt !== null,
  permissions: { progress: l.permProgress, reports: l.permReports, messages: l.permMessages },
});

const SLOT_ORDER: FamilySlot[] = ["spouse", "son", "daughter", "friend"];

/** The patient's Kin: the four places, and the cheers from people who still have access. */
export async function familyOverview(patient: { id: string; clinicId: string }) {
  await ensureSlots(patient);
  const { db } = await getDb();
  const links = (await db.select().from(familyLinks).where(eq(familyLinks.patientId, patient.id))).sort((a, b) => SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot));
  const cheers = await db.select().from(familyCheers).where(eq(familyCheers.patientId, patient.id)).orderBy(desc(familyCheers.createdAt)).limit(20);
  const byId = new Map(links.map((l) => [l.id, l]));
  return {
    members: links.map(toMember),
    cheers: cheers.flatMap((c) => {
      const l = byId.get(c.linkId);
      return l?.access ? [{ id: c.id, from: l.name, relation: l.relation, text: c.text, createdAt: c.createdAt.toISOString(), thanked: c.thankedAt !== null }] : [];
    }),
  };
}

/** Pain, streak and today's exercises, worked out from the patient's real sessions. */
async function progressOf(patientId: string, clinicId: string) {
  const { db } = await getDb();
  const all = await db.select().from(sessions).where(eq(sessions.patientId, patientId)).orderBy(sessions.startedAt);
  const done = all.filter((s) => s.status !== "red-flag" && s.status !== "in-progress");
  const pains = done.map((s) => s.checkIn?.pain).filter((p): p is number => typeof p === "number");
  const days = new Set(done.map((s) => s.day));
  const now = today();
  let cursor = days.has(now) ? now : addDays(now, -1);
  let streakDays = 0;
  while (days.has(cursor)) {
    streakDays++;
    cursor = addDays(cursor, -1);
  }
  const plan = await loadPlan(patientId, clinicId, now);
  const todays = done.filter((s) => s.day === now).map((s) => s.id);
  const finished = todays.length
    ? await db.select({ item: sessionExercises.prescriptionItemId }).from(sessionExercises).where(inArray(sessionExercises.sessionId, todays))
    : [];
  return {
    painFirst: pains[0] ?? null,
    painLatest: pains[pains.length - 1] ?? null,
    streakDays,
    sessionsDone: done.length,
    todayDone: new Set(finished.map((f) => f.item).filter((x): x is string => !!x)).size,
    todayPlanned: plan?.items.length ?? 0,
  };
}

/** Finished sessions, newest first, with only what the drawing shows: day, exercises done, pain before and after. */
async function reportsOf(patientId: string) {
  const { db } = await getDb();
  const rows = await db
    .select()
    .from(sessions)
    .where(and(eq(sessions.patientId, patientId), ne(sessions.status, "red-flag"), ne(sessions.status, "in-progress")))
    .orderBy(desc(sessions.startedAt))
    .limit(10);
  return (await sessionRows(rows)).map((r) => ({ id: r.id, day: r.day, startedAt: r.startedAt, status: r.status, exercises: r.exercises, painBefore: r.painBefore, painAfter: r.painAfter }));
}

/**
 * What a family member sees. The server only ever sends what the patient allows: with access off,
 * or a permission off, that part is null and nothing about the patient's recovery leaves the server.
 */
export async function followingFor(user: { id: string; mobile: string | null }) {
  const { db } = await getDb();
  const where = user.mobile ? or(eq(familyLinks.memberUserId, user.id), eq(familyLinks.mobile, user.mobile)) : eq(familyLinks.memberUserId, user.id);
  const links = await db
    .select({ link: familyLinks, patientName: users.displayName })
    .from(familyLinks)
    .innerJoin(users, eq(users.id, familyLinks.patientId))
    .where(where);
  const out = [];
  for (const { link, patientName } of links) {
    // Linked to this account by their number; the first time they open it is when they "join".
    if (link.mobile === user.mobile && (link.memberUserId !== user.id || !link.joinedAt)) {
      await db.update(familyLinks).set({ memberUserId: user.id, joinedAt: link.joinedAt ?? new Date(), updatedAt: new Date() }).where(eq(familyLinks.id, link.id));
    }
    const allow = link.access;
    const permissions = { progress: allow && link.permProgress, reports: allow && link.permReports, messages: allow && link.permMessages };
    out.push({
      linkId: link.id,
      patientName,
      relation: link.relation,
      memberName: link.name,
      access: link.access,
      requested: link.requested && !link.access,
      permissions,
      progress: permissions.progress ? await progressOf(link.patientId, link.clinicId) : null,
      reports: permissions.reports ? await reportsOf(link.patientId) : null,
    });
  }
  return { following: out };
}

/**
 * Management demo (D-104, test set-up): each of the ten demo patients has a ready family. Spouse and friend have
 * access, the son sees progress and can send cheers, the daughter has no access. Family numbers are
 * +91 99999 10{patient 11..20}{place 1..4}; they sign in with the fixed test code like the patients.
 */
export const demoFamilyMobile = (patientIndex: number, place: number) => `+919999910${11 + patientIndex}${place}`;

const DEMO_STATE: { slot: FamilySlot; access: boolean; progress: boolean; reports: boolean; messages: boolean }[] = [
  { slot: "spouse", access: true, progress: true, reports: true, messages: true },
  { slot: "son", access: true, progress: true, reports: false, messages: true },
  { slot: "daughter", access: false, progress: false, reports: false, messages: false },
  { slot: "friend", access: true, progress: true, reports: false, messages: false },
];

/** Gives the demo patients their ready family, once (it never overwrites what a tester has since changed). */
export async function ensureDemoFamily(): Promise<void> {
  const { db } = await getDb();
  for (const [i, mobile] of DEMO_MOBILES.entries()) {
    const [patient] = await db.select({ id: users.id, clinicId: users.clinicId }).from(users).where(eq(users.mobile, mobile));
    if (!patient) continue;
    await ensureSlots(patient);
    const links = await db.select().from(familyLinks).where(eq(familyLinks.patientId, patient.id));
    for (const link of links) {
      if (link.mobile) continue; // already set up, by the demo or by a tester
      const place = SLOT_ORDER.indexOf(link.slot) + 1;
      const state = DEMO_STATE.find((d) => d.slot === link.slot)!;
      await db
        .update(familyLinks)
        .set({
          mobile: demoFamilyMobile(i, place),
          access: state.access,
          permProgress: state.progress,
          permReports: state.reports,
          permMessages: state.messages,
          allowedAt: state.access ? new Date() : null,
          updatedAt: new Date(),
        })
        .where(eq(familyLinks.id, link.id));
    }
  }
}
