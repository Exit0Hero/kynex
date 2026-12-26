import { getDb, schema } from "@kynex/db";
import { and, count, eq, gt, gte, inArray, isNotNull, or, sql } from "drizzle-orm";
import { ageOn } from "../auth/age.ts";
import { atMinute, clock, dayOf } from "../care/time.ts";
import { ABOUT } from "../questionnaire/twelve.ts";
import { decide, LIMITS, STARTING_CHOICES, type Choices } from "./rules.ts";
import { isKind, langOf, templateOf, TEMPLATES, type NotificationKind } from "./templates.ts";
import { pushReady, sendWebPush, type PushKeys, type SendResult } from "./web-push.ts";

const { appointments, notificationSettings, notifications, productSuggestions, pushDevices, questionnaireAnswers, safetyFlags, sessions, symptomReports, users } = schema;

type Row = typeof notifications.$inferSelect;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Tries before giving up, and how long to wait between them (minutes). */
const RETRY_MINUTES = [1, 5, 15];
/** A row still "sending" after this long was left behind by a server that stopped. */
const LEFT_BEHIND_MS = 5 * 60_000;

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
export async function knownAge(userId: string, now: Date): Promise<number | null> {
  const { db } = await getDb();
  const [person] = await db.select({ dateOfBirth: users.dateOfBirth }).from(users).where(eq(users.id, userId));
  if (person?.dateOfBirth) return ageOn(person.dateOfBirth, now) ?? null;
  const [said] = await db.select({ value: questionnaireAnswers.value }).from(questionnaireAnswers).where(and(eq(questionnaireAnswers.userId, userId), eq(questionnaireAnswers.questionId, ABOUT.age)));
  return typeof said?.value === "number" ? said.value : null;
}

/** Puts a message in the queue. Returns false when it was already there. The rules are applied when it is sent. */
export async function enqueue(n: NewNotification): Promise<boolean> {
  const t = templateOf(n.kind);
  const missing = t.needs.filter((k) => !n.params?.[k]);
  if (missing.length) throw new Error(`Notification ${n.kind} needs: ${missing.join(", ")}`);
  if (n.link !== undefined && !ownPage(n.link)) throw new Error("A notification can only open a Kynex page.");
  const now = clock.now();
  const sendAfter = n.sendAfter ?? now;
  const { db } = await getDb();
  const added = await db
    .insert(notifications)
    .values({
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
    })
    .onConflictDoNothing()
    .returning({ id: notifications.id });
  return added.length > 0;
}

/** Queues one offer for every patient of a clinic who has turned offers on. Returns how many. */
export async function queueOffer(offer: Omit<NewNotification, "userId"> & { kind: "service_offer" | "product_offer" }): Promise<number> {
  const { db } = await getDb();
  const people = await db
    .select({ id: users.id })
    .from(notificationSettings)
    .innerJoin(users, eq(users.id, notificationSettings.userId))
    .where(and(eq(users.clinicId, offer.clinicId), eq(users.role, "patient"), eq(notificationSettings.offers, true)));
  let n = 0;
  for (const p of people) if (await enqueue({ ...offer, userId: p.id })) n += 1;
  return n;
}

export async function choicesFor(userId: string): Promise<Choices> {
  const { db } = await getDb();
  const [row] = await db.select().from(notificationSettings).where(eq(notificationSettings.userId, userId));
  return row ? { care: row.care, offers: row.offers, reminderMinute: row.reminderMinute, quietStart: row.quietStart, quietEnd: row.quietEnd } : { ...STARTING_CHOICES };
}

export async function unreadCount(userId: string): Promise<number> {
  const { db } = await getDb();
  const [row] = await db
    .select({ n: count() })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), isNotNull(notifications.listedAt), sql`${notifications.readAt} is null`));
  return row?.n ?? 0;
}

/** A finished session on this clinic day. */
export async function sessionDone(userId: string, day: string): Promise<boolean> {
  const { db } = await getDb();
  const [row] = await db
    .select({ id: sessions.id })
    .from(sessions)
    .where(and(eq(sessions.patientId, userId), eq(sessions.day, day), eq(sessions.status, "completed")))
    .limit(1);
  return !!row;
}

/** A red flag, extreme pain or a safety stop in the last days. */
export async function recentSafety(userId: string, now: Date): Promise<boolean> {
  const since = new Date(now.getTime() - LIMITS.offersAfterSafetyDays * DAY);
  const { db } = await getDb();
  const [flag] = await db.select({ id: safetyFlags.id }).from(safetyFlags).where(and(eq(safetyFlags.userId, userId), gte(safetyFlags.createdAt, since))).limit(1);
  if (flag) return true;
  const [symptom] = await db
    .select({ id: symptomReports.id })
    .from(symptomReports)
    .where(and(eq(symptomReports.patientId, userId), gte(symptomReports.createdAt, since), or(gte(symptomReports.pain, 7), sql`cardinality(${symptomReports.redFlags}) > 0`)))
    .limit(1);
  if (symptom) return true;
  const [stopped] = await db.select({ id: sessions.id }).from(sessions).where(and(eq(sessions.patientId, userId), eq(sessions.status, "red-flag"), gte(sessions.startedAt, since))).limit(1);
  return !!stopped;
}

/** No longer worth saying: today's session is done, or the visit was cancelled or moved. */
async function isStale(row: Row, now: Date): Promise<boolean> {
  if (row.kind === "exercise_reminder" || row.kind === "missed_session") return sessionDone(row.userId, dayOf(now));
  if (row.kind === "visit_reminder" && row.params.appointmentId) {
    const { db } = await getDb();
    const [visit] = await db.select({ status: appointments.status, startsAt: appointments.startsAt }).from(appointments).where(eq(appointments.id, row.params.appointmentId));
    return !visit || !["booked", "confirmed"].includes(visit.status) || visit.startsAt.toISOString() !== row.params.startsAt || visit.startsAt <= now;
  }
  if (row.kind === "product_suggested" && row.params.suggestionId) {
    // The patient has said "Not now", or the physio took it back.
    const { db } = await getDb();
    const [s] = await db.select({ status: productSuggestions.status }).from(productSuggestions).where(eq(productSuggestions.id, row.params.suggestionId));
    return s?.status !== "open";
  }
  return false;
}

async function situationOf(row: Row, kind: NotificationKind, now: Date) {
  const { db } = await getDb();
  const [person] = await db.select({ language: users.language }).from(users).where(eq(users.id, row.userId));
  const offers = (Object.keys(TEMPLATES) as NotificationKind[]).filter((k) => templateOf(k).group === "offers");
  const sentSince = async (since: Date, kinds?: string[]) => {
    const [r] = await db
      .select({ n: count() })
      .from(notifications)
      .where(and(eq(notifications.userId, row.userId), eq(notifications.status, "sent"), gte(notifications.sentAt, since), sql`${notifications.kind} <> 'test'`, kinds ? inArray(notifications.kind, kinds) : undefined));
    return r?.n ?? 0;
  };
  const [active] = await db
    .select({ id: sessions.id })
    .from(sessions)
    .where(and(eq(sessions.patientId, row.userId), eq(sessions.status, "in-progress"), gt(sessions.startedAt, new Date(now.getTime() - 2 * HOUR))))
    .limit(1);
  const devices = await db.select().from(pushDevices).where(eq(pushDevices.userId, row.userId));
  return {
    language: person?.language ?? "en",
    devices,
    decision: decide({
      now,
      kind,
      template: templateOf(kind),
      expiresAt: row.expiresAt,
      choices: await choicesFor(row.userId),
      age: await knownAge(row.userId, now),
      recentSafety: await recentSafety(row.userId, now),
      inSession: !!active,
      stale: await isStale(row, now),
      sentToday: await sentSince(atMinute(dayOf(now), 0)),
      offersThisWeek: await sentSince(new Date(now.getTime() - 7 * DAY), offers),
      hasDevice: devices.length > 0,
    }),
  };
}

/** Takes the rows that are due, so two servers running at once never both send the same one. */
async function claim(now: Date, limit: number): Promise<Row[]> {
  const { db } = await getDb();
  const due = db
    .select({ id: notifications.id })
    .from(notifications)
    .where(
      or(
        and(eq(notifications.status, "waiting"), sql`${notifications.sendAfter} <= ${now.toISOString()}::timestamptz`),
        and(eq(notifications.status, "sending"), sql`${notifications.claimedAt} < ${new Date(now.getTime() - LEFT_BEHIND_MS).toISOString()}::timestamptz`),
      ),
    )
    .orderBy(notifications.sendAfter)
    .limit(limit)
    .for("update", { skipLocked: true });
  return db.update(notifications).set({ status: "sending", claimedAt: now }).where(inArray(notifications.id, due)).returning();
}

export interface RunResult {
  sent: number;
  skipped: number;
  waiting: number;
  failed: number;
}

/** Sends everything that is due. `keys` null: nothing leaves the server, messages only appear in the app's list. */
export async function sendDue(keys: PushKeys | null = pushReady(), limit = 100): Promise<RunResult> {
  const out: RunResult = { sent: 0, skipped: 0, waiting: 0, failed: 0 };
  const now = clock.now();
  const { db } = await getDb();
  const rows = (await claim(now, limit)).sort((a, b) => a.sendAfter.getTime() - b.sendAfter.getTime());
  for (const row of rows) {
    const save = (change: Partial<typeof notifications.$inferInsert>) => db.update(notifications).set({ claimedAt: null, ...change }).where(eq(notifications.id, row.id));
    try {
      if (!isKind(row.kind)) {
        await save({ status: "failed", reason: "unknown_kind" });
        out.failed += 1;
        continue;
      }
      const template = templateOf(row.kind);
      const { decision, devices, language } = await situationOf(row, row.kind, now);
      const listed = template.listed ? (row.listedAt ?? now) : null;
      if (decision.act === "wait") {
        await save({ status: "waiting", sendAfter: decision.until, ...(template.group === "care" ? { listedAt: listed } : {}) });
        out.waiting += 1;
        continue;
      }
      if (decision.act === "skip") {
        await save({ status: "skipped", reason: decision.reason, listedAt: decision.list ? listed : null });
        out.skipped += 1;
        continue;
      }
      if (!keys) {
        await save({ status: "skipped", reason: "push_not_set_up", listedAt: listed });
        out.skipped += 1;
        continue;
      }

      // The list row goes in first, so the count on the message is right.
      if (listed && !row.listedAt) await db.update(notifications).set({ listedAt: listed }).where(eq(notifications.id, row.id));
      const lang = langOf(language);
      const message = JSON.stringify({ id: row.id, ...template.lock[lang](row.params), link: row.link, lang, count: await unreadCount(row.userId) });
      const results: SendResult[] = [];
      for (const d of devices) {
        const result: SendResult =
          d.channel === "web" && d.p256dh && d.auth
            ? await sendWebPush({ endpoint: d.endpoint, p256dh: d.p256dh, auth: d.auth }, message, keys, { ttlSeconds: (row.expiresAt.getTime() - now.getTime()) / 1000, urgent: template.important })
            : "refused";
        results.push(result);
        if (result === "gone") await db.delete(pushDevices).where(eq(pushDevices.id, d.id));
        else if (result === "sent") await db.update(pushDevices).set({ lastSentAt: now }).where(eq(pushDevices.id, d.id));
      }
      if (results.includes("sent")) {
        await save({ status: "sent", sentAt: now, reason: null });
        out.sent += 1;
      } else if (results.includes("later") && row.attempts < RETRY_MINUTES.length) {
        await save({ status: "waiting", attempts: row.attempts + 1, sendAfter: new Date(now.getTime() + RETRY_MINUTES[row.attempts]! * 60_000) });
        out.waiting += 1;
      } else {
        await save({ status: "failed", reason: results.includes("later") ? "push_service_down" : results.includes("refused") ? "refused" : "device_gone" });
        out.failed += 1;
      }
    } catch (err) {
      // One bad row never stops the others; it is tried again when the claim runs out, then expires.
      console.error("A notification could not be handled:", err instanceof Error ? err.message : err);
      out.failed += 1;
    }
  }
  return out;
}
