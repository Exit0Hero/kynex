import { getDb, schema } from "@kynex/db";
import { and, count, eq, gt, gte, inArray, isNotNull, lte } from "drizzle-orm";
import { dueOn } from "../care/plans.ts";
import { addDays, atMinute, clock, dayOf, minuteOf } from "../care/time.ts";
import { current } from "../family/links.ts";
import { LIMITS } from "./rules.ts";
import { enqueue, sessionDone } from "./queue.ts";

const { appointments, familyCheers, familyLinks, notificationSettings, notifications, prescriptionItems, prescriptions, sessions, users } = schema;

/**
 * Finds what is worth saying, by reading what other parts of Kynex already save (plans, sessions, reviews,
 * cheers, visits), so none of them has to know about notifications. Running it twice queues nothing twice.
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

async function exerciseReminders(now: Date) {
  const { db } = await getDb();
  const day = dayOf(now);
  const minute = minuteOf(now);
  const people = await db
    .select({ s: notificationSettings, plan: prescriptions, item: { weekdays: prescriptionItems.weekdays } })
    .from(notificationSettings)
    .innerJoin(prescriptions, eq(prescriptions.patientId, notificationSettings.userId))
    .innerJoin(prescriptionItems, eq(prescriptionItems.prescriptionId, prescriptions.id))
    .where(and(eq(notificationSettings.care, true), isNotNull(notificationSettings.reminderMinute), lte(notificationSettings.reminderMinute, minute)));
  const due = new Map(people.filter((p) => dueOn(p.plan, p.item, day)).map((p) => [p.s.userId, p.s]));
  for (const s of due.values()) {
    const at = s.reminderMinute!;
    // Only just past the time: someone who picks 7 am at noon is not reminded about this morning.
    if (minute - at <= 60 && s.updatedAt <= atMinute(day, at) && !(await sessionDone(s.userId, day))) {
      await enqueue({ userId: s.userId, clinicId: s.clinicId, kind: "exercise_reminder", key: `exercise:${day}`, sendAfter: atMinute(day, at) });
    }
    const nudge = nudgeMinute(at, s.quietStart);
    if (nudge === null || minute < nudge || minute - nudge > 60 || s.updatedAt > atMinute(day, at) || (await sessionDone(s.userId, day))) continue;
    const [recent] = await db
      .select({ n: count() })
      .from(notifications)
      .where(and(eq(notifications.userId, s.userId), eq(notifications.kind, "missed_session"), eq(notifications.status, "sent"), gte(notifications.sentAt, new Date(now.getTime() - 7 * DAY))));
    if ((recent?.n ?? 0) >= LIMITS.missedPerWeek) continue;
    await enqueue({ userId: s.userId, clinicId: s.clinicId, kind: "missed_session", key: `missed:${day}`, sendAfter: atMinute(day, nudge) });
  }
}

/** The physio looked at a session: with a note it is a message, without one the report is ready. */
async function reviews(now: Date) {
  const { db } = await getDb();
  const rows = await db
    .select({ id: sessions.id, clinicId: sessions.clinicId, userId: sessions.patientId, note: sessions.reviewNote })
    .from(sessions)
    .where(and(gte(sessions.reviewedAt, new Date(now.getTime() - DAY)), lte(sessions.reviewedAt, now)));
  for (const r of rows) {
    await enqueue({ userId: r.userId, clinicId: r.clinicId, kind: r.note?.trim() ? "physio_message" : "report_ready", key: `review:${r.id}`, link: `/reports/${r.id}` });
  }
}

/** Only from someone who still has access: the same rule as the Kin page (family/links.ts). */
async function cheers(now: Date) {
  const { db } = await getDb();
  const rows = await db
    .select({ id: familyCheers.id, clinicId: familyCheers.clinicId, userId: familyCheers.patientId, text: familyCheers.text, link: familyLinks })
    .from(familyCheers)
    .innerJoin(familyLinks, eq(familyLinks.id, familyCheers.linkId))
    .where(gte(familyCheers.createdAt, new Date(now.getTime() - DAY)));
  for (const c of rows) {
    if (!current(c.link).access) continue;
    await enqueue({ userId: c.userId, clinicId: c.clinicId, kind: "family_cheer", key: `cheer:${c.id}`, params: { name: c.link.name, text: c.text }, link: "/kin" });
  }
}

/** Two for each visit: the evening before at 6 pm, and two hours before. */
async function visits(now: Date) {
  const { db } = await getDb();
  const rows = await db
    .select({ id: appointments.id, clinicId: appointments.clinicId, userId: appointments.patientId, startsAt: appointments.startsAt })
    .from(appointments)
    .innerJoin(users, eq(users.id, appointments.patientId))
    .where(and(inArray(appointments.status, ["booked", "confirmed"]), gt(appointments.startsAt, now), lte(appointments.startsAt, new Date(now.getTime() + 2 * DAY))));
  for (const v of rows) {
    const eve = atMinute(addDays(dayOf(v.startsAt), -1), 18 * 60);
    const soon = new Date(v.startsAt.getTime() - 2 * 3_600_000);
    const queue = (which: string, at: Date) =>
      enqueue({
        userId: v.userId,
        clinicId: v.clinicId,
        kind: "visit_reminder",
        // A moved visit is a new time, so it is announced again; the old one is dropped when its turn comes.
        key: `visit:${v.id}:${v.startsAt.toISOString()}:${which}`,
        params: { appointmentId: v.id, startsAt: v.startsAt.toISOString() },
        link: "/visits",
        sendAfter: at,
      });
    if (now >= eve && dayOf(now) < dayOf(v.startsAt)) await queue("eve", now);
    else if (now >= soon) await queue("soon", now);
  }
}

/** One look at everything. Each part runs even if another fails. */
export async function planNotifications(): Promise<void> {
  const now = clock.now();
  for (const [name, part] of Object.entries({ exerciseReminders, reviews, cheers, visits })) {
    try {
      await part(now);
    } catch (err) {
      console.error(`Notifications: ${name} failed.`, err instanceof Error ? err.message : err);
    }
  }
}
