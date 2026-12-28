import { getDb, schema } from "@kynex/db";
import { and, between, count, eq, gt, gte, inArray, isNotNull, lte, notExists, or, sql } from "drizzle-orm";
import { dueOn } from "../care/plans.ts";
import { addDays, atMinute, clock, dayOf, minuteOf } from "../care/time.ts";
import { current } from "../family/links.ts";
import { seesSamples } from "../shop/catalogue.ts";
import { BOOK_A_VISIT } from "./offers.ts";
import { LIMITS } from "./rules.ts";
import { announceUpdates } from "../updates/live.ts";
import { doneOn, enqueueAll, oneOf, why, type NewNotification } from "./queue.ts";

const { appointments, familyCheers, familyLinks, notificationSettings, notifications, prescriptionItems, prescriptions, productSuggestions, sessions, shopProducts, users } = schema;

/**
 * Finds what is worth saying, by reading what other parts of Kynex already save (plans, sessions, reviews,
 * product suggestions, cheers, visits), so none of them has to know about notifications. Running it twice queues nothing twice.
 */
const DAY = 86_400_000;
/** The evening nudge is never earlier than this, and never sooner than four hours after the reminder. */
const NUDGE_FROM = 17 * 60 + 30;

/** When the evening nudge goes: after the reminder and before the quiet hours, or null when there is no room for it. */
export function nudgeMinute(reminderMinute: number, quietStart: number): number | null {
  const at = Math.max(reminderMinute + 240, NUDGE_FROM);
  const last = (quietStart > 12 * 60 ? quietStart : 21 * 60) - 60;
  return at <= last ? at : null;
}

/** People whose own time, or whose evening nudge, was within the last hour. Asked of the database in one go, whatever their number. */
async function exerciseReminders(now: Date): Promise<NewNotification[]> {
  const { db } = await getDb();
  const day = dayOf(now);
  const minute = minuteOf(now);
  const at = notificationSettings.reminderMinute;
  const people = await db
    .select({ s: notificationSettings, plan: { startDate: prescriptions.startDate, endDate: prescriptions.endDate }, item: { weekdays: prescriptionItems.weekdays } })
    .from(notificationSettings)
    .innerJoin(prescriptions, eq(prescriptions.patientId, notificationSettings.userId))
    .innerJoin(prescriptionItems, eq(prescriptionItems.prescriptionId, prescriptions.id))
    .where(
      and(
        eq(notificationSettings.care, true),
        isNotNull(at),
        or(
          // Only just past the time: someone who picks 7 am at noon is not reminded about this morning.
          and(between(at, minute - 60, minute), notQueued(`exercise:${day}`)),
          and(sql`greatest(${at} + 240, ${NUDGE_FROM}) between ${minute - 60} and ${minute}`, notQueued(`missed:${day}`)),
        ),
      ),
    );
  const due = [...new Map(people.filter((p) => dueOn(p.plan, p.item, day) && p.s.updatedAt <= atMinute(day, p.s.reminderMinute!)).map((p) => [p.s.userId, p.s])).values()];
  if (!due.length) return [];
  const done = await doneOn(due.map((s) => s.userId), day);
  const todo = due.filter((s) => !done.has(s.userId));

  const nudges = todo.flatMap((s) => {
    const nudge = nudgeMinute(s.reminderMinute!, s.quietStart);
    return nudge !== null && minute >= nudge && minute - nudge <= 60 ? [{ s, nudge }] : [];
  });
  const enough = await nudgedEnough(nudges.map((n) => n.s.userId), now);
  return [
    ...todo
      .filter((s) => minute - s.reminderMinute! <= 60)
      .map((s): NewNotification => ({ userId: s.userId, clinicId: s.clinicId, kind: "exercise_reminder", key: `exercise:${day}`, sendAfter: atMinute(day, s.reminderMinute!) })),
    ...nudges
      .filter((n) => !enough.has(n.s.userId))
      .map(({ s, nudge }): NewNotification => ({ userId: s.userId, clinicId: s.clinicId, kind: "missed_session", key: `missed:${day}`, sendAfter: atMinute(day, nudge) })),
  ];

  function notQueued(key: string) {
    return notExists(db.select({ one: sql`1` }).from(notifications).where(and(eq(notifications.userId, notificationSettings.userId), eq(notifications.dedupeKey, key))));
  }
}

/** Who had the evening nudge as often as is allowed in a week. */
async function nudgedEnough(userIds: string[], now: Date): Promise<Set<string>> {
  if (!userIds.length) return new Set();
  const { db } = await getDb();
  const rows = await db
    .select({ id: notifications.userId })
    .from(notifications)
    .where(and(oneOf(notifications.userId, userIds), eq(notifications.kind, "missed_session"), eq(notifications.status, "sent"), gte(notifications.sentAt, new Date(now.getTime() - 7 * DAY))))
    .groupBy(notifications.userId)
    .having(gte(count(), LIMITS.missedPerWeek));
  return new Set(rows.map((r) => r.id));
}

/** The physio looked at a session: with a note it is a message, without one the report is ready. */
async function reviews(now: Date): Promise<NewNotification[]> {
  const { db } = await getDb();
  const rows = await db
    .select({ id: sessions.id, clinicId: sessions.clinicId, userId: sessions.patientId, note: sessions.reviewNote })
    .from(sessions)
    .where(and(gte(sessions.reviewedAt, new Date(now.getTime() - DAY)), lte(sessions.reviewedAt, now)));
  return rows.map((r) => ({ userId: r.userId, clinicId: r.clinicId, kind: r.note?.trim() ? "physio_message" : "report_ready", key: `review:${r.id}`, link: `/reports/${r.id}` }));
}

/**
 * A product their own physio suggested. It is in group `offers`, so it reaches only an adult who turned offers on, and
 * counts in the one a week. It opens the report the suggestion is in, never the shop.
 */
async function suggestions(now: Date): Promise<NewNotification[]> {
  const { db } = await getDb();
  const rows = await db
    .select({ s: productSuggestions, product: shopProducts, role: users.role, mobile: users.mobile })
    .from(productSuggestions)
    .innerJoin(shopProducts, eq(shopProducts.id, productSuggestions.productId))
    .innerJoin(users, eq(users.id, productSuggestions.patientId))
    .where(and(eq(productSuggestions.status, "open"), eq(shopProducts.active, true), gte(productSuggestions.createdAt, new Date(now.getTime() - DAY))));
  return rows
    .filter(({ product, role, mobile }) => !product.sample || seesSamples({ role, mobile }))
    .map(({ s, product }) => ({
      userId: s.patientId,
      clinicId: s.clinicId,
      kind: "product_suggested",
      key: `suggest:${s.id}`,
      params: { suggestionId: s.id, product: product.name, productHi: product.nameHi },
      link: s.sessionId ? `/reports/${s.sessionId}` : "/reports",
    }));
}

/** Only from someone who still has access: the same rule as the Kin page (family/links.ts). */
async function cheers(now: Date): Promise<NewNotification[]> {
  const { db } = await getDb();
  const rows = await db
    .select({ id: familyCheers.id, clinicId: familyCheers.clinicId, userId: familyCheers.patientId, text: familyCheers.text, link: familyLinks })
    .from(familyCheers)
    .innerJoin(familyLinks, eq(familyLinks.id, familyCheers.linkId))
    .where(gte(familyCheers.createdAt, new Date(now.getTime() - DAY)));
  return rows
    .filter((c) => current(c.link).access)
    .map((c) => ({ userId: c.userId, clinicId: c.clinicId, kind: "family_cheer", key: `cheer:${c.id}`, params: { name: c.link.name, text: c.text }, link: "/kin" }));
}

/** Two for each visit, with a doctor or at a QI Spine centre: the evening before at 6 pm, and two hours before. */
async function visits(now: Date): Promise<NewNotification[]> {
  const { db } = await getDb();
  const rows = await db
    .select({ id: appointments.id, centreId: appointments.centreId, clinicId: appointments.clinicId, userId: appointments.patientId, startsAt: appointments.startsAt })
    .from(appointments)
    .innerJoin(users, eq(users.id, appointments.patientId))
    .where(and(inArray(appointments.status, ["booked", "confirmed"]), gt(appointments.startsAt, now), lte(appointments.startsAt, new Date(now.getTime() + 2 * DAY))));
  return rows.flatMap((v) => {
    const eve = atMinute(addDays(dayOf(v.startsAt), -1), 18 * 60);
    const soon = new Date(v.startsAt.getTime() - 2 * 3_600_000);
    const which = now >= eve && dayOf(now) < dayOf(v.startsAt) ? "eve" : now >= soon ? "soon" : null;
    if (!which) return [];
    return {
      userId: v.userId,
      clinicId: v.clinicId,
      kind: "visit_reminder",
      // A moved visit is a new time, so it is announced again; the old one is dropped when its turn comes.
      key: `visit:${v.id}:${v.startsAt.toISOString()}:${which}`,
      params: { appointmentId: v.id, startsAt: v.startsAt.toISOString() },
      link: v.centreId ? BOOK_A_VISIT : "/visits",
    };
  });
}

/** One look at everything. Each part runs even if another fails. Returns how many parts failed. */
export async function planNotifications(): Promise<number> {
  const now = clock.now();
  let problems = 0;
  for (const [name, part] of Object.entries({ exerciseReminders, reviews, suggestions, cheers, visits })) {
    const failed = (err: unknown) => {
      problems += 1;
      console.error(`Notifications: ${name} failed.`, why(err));
    };
    try {
      const found = await part(now);
      // One that can't be queued must not hold back the others.
      await enqueueAll(found).catch(async () => {
        for (const one of found) await enqueueAll([one]).catch(failed);
      });
    } catch (err) {
      failed(err);
    }
  }
  // The one notification of a new version of the app. It queues by itself, because it also notes that it is done.
  await announceUpdates(now).catch((err: unknown) => {
    problems += 1;
    console.error("Notifications: app updates failed.", why(err));
  });
  return problems;
}
