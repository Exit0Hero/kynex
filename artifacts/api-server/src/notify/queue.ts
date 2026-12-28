import { getDb, schema } from "@kynex/db";
import { and, count, eq, gte, inArray, isNotNull, or, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { ageOn } from "../auth/age.ts";
import { clock } from "../care/time.ts";
import { ABOUT } from "../questionnaire/twelve.ts";
import { LIMITS, STARTING_CHOICES, type Choices } from "./rules.ts";
import { templateOf, type NotificationKind } from "./templates.ts";

const { notificationSettings, notifications, questionnaireAnswers, safetyFlags, sessions, symptomReports, users } = schema;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Rows written to the queue in one go. */
const CHUNK = 500;

/** What went wrong, for the log. A failed query's own message repeats its values (names, cheers), so only the cause is used. */
export function why(err: unknown): string {
  if (!(err instanceof Error)) return "unknown";
  return err.cause instanceof Error ? err.cause.message : err.message.split("\n")[0]!.slice(0, 200);
}

/** Is this column one of these people? One value for the database however long the list is (it allows 65,535 separate ones). */
export const oneOf = (column: AnyPgColumn, ids: string[]) => sql`${column} = any(${sql.param(ids)}::uuid[])`;

/** Pages of our own only: never another site. */
export const ownPage = (link: string) => /^\/(?![/\\])[A-Za-z0-9/_?=&.-]*$/.test(link);

export interface NewNotification {
  userId: string;
  clinicId: string;
  kind: NotificationKind;
  /** The same key is never queued twice for one person. */
  key: string;
  params?: Record<string, string>;
  link?: string;
  sendAfter?: Date;
}

/** Someone's age: from the date of birth, or what they answered in the sign-up. Null when neither is known. */
export const ageFrom = (dateOfBirth: string | null | undefined, said: unknown, now: Date): number | null =>
  dateOfBirth ? (ageOn(dateOfBirth, now) ?? null) : typeof said === "number" ? said : null;

export async function knownAge(userId: string, now: Date): Promise<number | null> {
  const { db } = await getDb();
  const [person] = await db
    .select({ dateOfBirth: users.dateOfBirth, said: questionnaireAnswers.value })
    .from(users)
    .leftJoin(questionnaireAnswers, and(eq(questionnaireAnswers.userId, users.id), eq(questionnaireAnswers.questionId, ABOUT.age)))
    .where(eq(users.id, userId));
  return ageFrom(person?.dateOfBirth, person?.said, now);
}

function rowFor(n: NewNotification, now: Date): typeof notifications.$inferInsert {
  const t = templateOf(n.kind);
  const missing = t.needs.filter((k) => !n.params?.[k]);
  if (missing.length) throw new Error(`Notification ${n.kind} needs: ${missing.join(", ")}`);
  if (n.link !== undefined && !ownPage(n.link)) throw new Error("A notification can only open a Kynex page.");
  const sendAfter = n.sendAfter ?? now;
  return {
    clinicId: n.clinicId,
    userId: n.userId,
    kind: n.kind,
    params: n.params ?? {},
    link: n.link ?? "/",
    dedupeKey: n.key,
    sendAfter,
    expiresAt: new Date(sendAfter.getTime() + t.hours * HOUR),
    // Care messages are in the app's own list straight away; the phone may stay silent until later.
    listedAt: t.listed && t.group === "care" && sendAfter <= now ? now : null,
    createdAt: now,
  };
}

/** Puts many messages in the queue at once. Returns how many were new. The rules are applied when they are sent. */
export async function enqueueAll(list: NewNotification[]): Promise<number> {
  const now = clock.now();
  const { db } = await getDb();
  let n = 0;
  for (let i = 0; i < list.length; i += CHUNK) {
    const rows = list.slice(i, i + CHUNK).map((one) => rowFor(one, now));
    n += (await db.insert(notifications).values(rows).onConflictDoNothing().returning({ id: notifications.id })).length;
  }
  return n;
}

/** Puts one message in the queue. Returns false when it was already there. */
export const enqueue = async (n: NewNotification): Promise<boolean> => (await enqueueAll([n])) > 0;

/** Queues one offer for every patient of a clinic who has turned offers on. Returns how many. */
export async function queueOffer(offer: Omit<NewNotification, "userId"> & { kind: "service_offer" | "product_offer" }): Promise<number> {
  const { db } = await getDb();
  const people = await db
    .select({ id: users.id })
    .from(notificationSettings)
    .innerJoin(users, eq(users.id, notificationSettings.userId))
    .where(and(eq(users.clinicId, offer.clinicId), eq(users.role, "patient"), eq(notificationSettings.offers, true)));
  return enqueueAll(people.map((p) => ({ ...offer, userId: p.id })));
}

export async function choicesFor(userId: string): Promise<Choices> {
  const { db } = await getDb();
  const [row] = await db.select().from(notificationSettings).where(eq(notificationSettings.userId, userId));
  return row ? { care: row.care, updates: row.updates, offers: row.offers, reminderMinute: row.reminderMinute, quietStart: row.quietStart, quietEnd: row.quietEnd } : { ...STARTING_CHOICES };
}

/** How many unread messages each of these people has in the app's list. */
export async function unreadCounts(userIds: string[]): Promise<Map<string, number>> {
  const { db } = await getDb();
  const rows = await db
    .select({ userId: notifications.userId, n: count() })
    .from(notifications)
    .where(and(inArray(notifications.userId, userIds), isNotNull(notifications.listedAt), sql`${notifications.readAt} is null`))
    .groupBy(notifications.userId);
  return new Map(rows.map((r) => [r.userId, r.n]));
}
export const unreadCount = async (userId: string): Promise<number> => (await unreadCounts([userId])).get(userId) ?? 0;

/** Which of these people finished a session on this clinic day. */
export async function doneOn(userIds: string[], day: string): Promise<Set<string>> {
  if (!userIds.length) return new Set();
  const { db } = await getDb();
  const rows = await db
    .selectDistinct({ id: sessions.patientId })
    .from(sessions)
    .where(and(oneOf(sessions.patientId, userIds), eq(sessions.day, day), eq(sessions.status, "completed")));
  return new Set(rows.map((r) => r.id));
}

/** Which of these people had a red flag, extreme pain or a safety stop in the last days. */
export async function withRecentSafety(userIds: string[], now: Date): Promise<Set<string>> {
  if (!userIds.length) return new Set();
  const since = new Date(now.getTime() - LIMITS.offersAfterSafetyDays * DAY);
  const { db } = await getDb();
  const found = await Promise.all([
    db.selectDistinct({ id: safetyFlags.userId }).from(safetyFlags).where(and(inArray(safetyFlags.userId, userIds), gte(safetyFlags.createdAt, since))),
    db
      .selectDistinct({ id: symptomReports.patientId })
      .from(symptomReports)
      .where(and(inArray(symptomReports.patientId, userIds), gte(symptomReports.createdAt, since), or(gte(symptomReports.pain, 7), sql`cardinality(${symptomReports.redFlags}) > 0`))),
    db.selectDistinct({ id: sessions.patientId }).from(sessions).where(and(inArray(sessions.patientId, userIds), eq(sessions.status, "red-flag"), gte(sessions.startedAt, since))),
  ]);
  return new Set(found.flat().map((r) => r.id));
}
export const recentSafety = async (userId: string, now: Date): Promise<boolean> => (await withRecentSafety([userId], now)).has(userId);
