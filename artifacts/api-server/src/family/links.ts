import { getDb, schema, type FamilyRelation, type FamilySlot } from "@kynex/db";
import { and, desc, eq, inArray, isNull, ne, or } from "drizzle-orm";
import { openTesting } from "../auth/open-testing.ts";
import { DEMO_MOBILES } from "../auth/test-accounts.ts";
import { loadPlan } from "../care/plans.ts";
import { sessionRows } from "../care/reports.ts";
import { addDays, today } from "../care/time.ts";

const { familyCheers, familyLinks, sessionExercises, sessions, users } = schema;

type Link = typeof familyLinks.$inferSelect;

/** The six fixed places and their fixed first names (D-104; mother and father added 26 Dec 2026). The spouse is a husband for a woman, a wife for a man. */
export function slotsFor(gender: string | null | undefined): { slot: FamilySlot; relation: FamilyRelation; name: string }[] {
  const spouse = gender === "male" ? { relation: "wife" as const, name: "Sunita" } : { relation: "husband" as const, name: "Rajesh" };
  return [
    { slot: "spouse", ...spouse },
    { slot: "son", relation: "son", name: "Arjun" },
    { slot: "daughter", relation: "daughter", name: "Ananya" },
    { slot: "mother", relation: "mother", name: "Kamla" },
    { slot: "father", relation: "father", name: "Vinod" },
    { slot: "friend", relation: "friend", name: "Meera" },
  ];
}

/** The order people are listed in. */
const SLOT_ORDER: FamilySlot[] = ["spouse", "son", "daughter", "mother", "father", "friend"];

/**
 * What each person can do in the test app before the patient has decided anything: everyone is switched on, so each
 * profile can be opened and shown. The spouse sees everything; the others see progress and can cheer.
 */
const TESTING_STATE = (slot: FamilySlot) => ({ access: true, permProgress: true, permReports: slot === "spouse", permMessages: true });

/**
 * A link as it counts right now. Access that the test app switched on by itself is nobody's permission: the moment
 * open testing is off it is worth nothing, and the person sees nothing until the patient says yes. EVERY read of a
 * link goes through here.
 */
export function current(link: Link): Link {
  if (link.decidedBy !== "testing" || openTesting()) return link;
  return { ...link, access: false, permProgress: false, permReports: false, permMessages: false };
}

/**
 * Makes sure the patient has all six places. For a real patient each starts with no access and no number. In open
 * testing only, a place nobody has touched yet is switched on (see TESTING_STATE); a yes or no from the patient,
 * a number they typed or a request they have not answered is never overwritten.
 */
export async function ensureSlots(patient: { id: string; clinicId: string }): Promise<void> {
  const { db } = await getDb();
  const [row] = await db.select({ gender: users.gender }).from(users).where(eq(users.id, patient.id));
  const places = slotsFor(row?.gender);
  await db
    .insert(familyLinks)
    .values(places.map((s) => ({ ...s, clinicId: patient.clinicId, patientId: patient.id })))
    .onConflictDoNothing({ target: [familyLinks.patientId, familyLinks.slot] });
  const links = await db.select().from(familyLinks).where(eq(familyLinks.patientId, patient.id));

  // The places are often made before the patient has said whether they are a man or a woman: once they have, a man's
  // spouse is his wife, not a husband.
  const spouse = links.find((l) => l.slot === "spouse");
  if (spouse && (row?.gender === "male" || row?.gender === "female") && spouse.relation !== places[0]!.relation) {
    await db.update(familyLinks).set({ relation: places[0]!.relation, name: places[0]!.name, updatedAt: new Date() }).where(eq(familyLinks.id, spouse.id));
  }

  if (!openTesting()) return;
  for (const l of links) {
    if (l.decidedBy || l.access || l.allowedAt || l.requested || l.mobile || l.memberUserId) continue;
    await db
      .update(familyLinks)
      .set({ ...TESTING_STATE(l.slot), decidedBy: "testing", updatedAt: new Date() })
      .where(and(eq(familyLinks.id, l.id), isNull(familyLinks.decidedBy)));
  }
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

/** The patient's Kin: the six places, and the cheers from people who still have access. */
export async function familyOverview(patient: { id: string; clinicId: string }) {
  await ensureSlots(patient);
  const { db } = await getDb();
  const links = (await db.select().from(familyLinks).where(eq(familyLinks.patientId, patient.id))).map(current).sort((a, b) => SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot));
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
 * What a family member sees of one patient. The server only ever sends what the patient allows: with access off,
 * or a permission off, that part is null and nothing about the patient's recovery leaves the server.
 */
export async function followRow(stored: Link, patientName: string) {
  const link = current(stored);
  const allow = link.access;
  const permissions = { progress: allow && link.permProgress, reports: allow && link.permReports, messages: allow && link.permMessages };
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
  const mine = () =>
    db
      .select({ link: familyLinks, patientName: users.displayName })
      .from(familyLinks)
      .innerJoin(users, eq(users.id, familyLinks.patientId))
      .where(where);
  let links = await mine();
  // A husband or wife may open Kynex before the patient has opened Kin: settle which of the two they are first.
  const spouses = links.filter(({ link }) => link.slot === "spouse");
  if (spouses.length) {
    for (const { link } of spouses) await ensureSlots({ id: link.patientId, clinicId: link.clinicId });
    links = await mine();
  }
  const out = [];
  for (const { link, patientName } of links) {
    // Linked to this account by their number; the first time they open it is when they "join".
    if (link.mobile === user.mobile && (link.memberUserId !== user.id || !link.joinedAt)) {
      await db.update(familyLinks).set({ memberUserId: user.id, joinedAt: link.joinedAt ?? new Date(), updatedAt: new Date() }).where(eq(familyLinks.id, link.id));
    }
    out.push(await followRow(link, patientName));
  }
  return { following: out };
}

/** Restart in the test app: everyone in the family, and every cheer, goes back to the beginning. */
export async function resetFamily(patientId: string): Promise<void> {
  const { db } = await getDb();
  await db.delete(familyLinks).where(eq(familyLinks.patientId, patientId)); // the cheers go with them
  await ensureDemoFamily(patientId);
}

/**
 * Management demo (D-104, test set-up): each of the ten demo patients has a ready family with a number for each
 * person, +91 99999 10{patient 11..20}{place 1..6}; they sign in with the fixed test code like the patients.
 * The places keep the numbers they have always had, so mother and father are 5 and 6.
 */
export const demoFamilyMobile = (patientIndex: number, place: number) => `+919999910${11 + patientIndex}${place}`;
const DEMO_PLACES: FamilySlot[] = ["spouse", "son", "daughter", "friend", "mother", "father"];

/**
 * Gives the demo patients (or just one of them) their ready family. Runs at every start, and never overwrites what a
 * tester has since decided or a number they typed. Like every test default, this access stops counting when open
 * testing is off.
 */
export async function ensureDemoFamily(onlyPatientId?: string): Promise<void> {
  const { db } = await getDb();
  for (const [i, mobile] of DEMO_MOBILES.entries()) {
    const [patient] = await db.select({ id: users.id, clinicId: users.clinicId }).from(users).where(eq(users.mobile, mobile));
    if (!patient || (onlyPatientId && patient.id !== onlyPatientId)) continue;
    await ensureSlots(patient);
    const links = await db.select().from(familyLinks).where(eq(familyLinks.patientId, patient.id));
    for (const link of links) {
      const number = demoFamilyMobile(i, DEMO_PLACES.indexOf(link.slot) + 1);
      if (link.mobile && link.mobile !== number) continue; // a tester typed a number of their own
      if (link.mobile && link.decidedBy) continue; // already set up, or decided by a tester
      await db
        .update(familyLinks)
        .set({
          mobile: number,
          ...(link.decidedBy === "patient" ? {} : { ...TESTING_STATE(link.slot), decidedBy: "testing" as const, requested: false, allowedAt: null }),
          updatedAt: new Date(),
        })
        .where(eq(familyLinks.id, link.id));
    }
  }
}
