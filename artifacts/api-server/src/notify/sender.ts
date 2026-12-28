import { getDb, schema } from "@kynex/db";
import { and, count, eq, gt, gte, inArray, lt, lte, min, notExists, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { atMinute, clock, dayOf } from "../care/time.ts";
import { ABOUT } from "../questionnaire/twelve.ts";
import { checkUpdates } from "../updates/live.ts";
import { ageFrom, doneOn, unreadCounts, why, withRecentSafety } from "./queue.ts";
import { decide, STARTING_CHOICES, type Decision } from "./rules.ts";
import { isKind, langOf, templateOf, TEMPLATES, type NotificationKind } from "./templates.ts";
import { pushReady, sendWebPush, type PushKeys, type SendResult } from "./web-push.ts";

const { appointments, notificationSettings, notifications, productSuggestions, pushDevices, questionnaireAnswers, sessions, users } = schema;

/**
 * Sends what is due, many people at a time but never two messages of one person at a time.
 *
 * A few lanes work side by side. Each takes a group of people, ONE message each (the oldest due), checks the rules,
 * sends them together, then takes the next group. While someone's message is being sent, no lane and no other
 * server takes another one of theirs, so "three a day" and "one offer a week" always count what went before.
 */
type Row = typeof notifications.$inferSelect;
type Known = Row & { kind: NotificationKind };
type Device = typeof pushDevices.$inferSelect;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** People in one group, and groups at once: at most 100 messages on their way, and few enough database connections. */
const PEOPLE = 25;
const LANES = 4;
/** How far into the queue one group looks for its people. */
const FRONT = 1000;
/** No new group is started after this. What is left goes in the next call (`more`). */
export const BUDGET_MS = 40_000;
/** Tries before giving up, and how long to wait between them (minutes). */
const RETRY_MINUTES = [1, 5, 15];
/** A row still "sending" after this long was left behind by a server that stopped. */
const LEFT_BEHIND_MS = 5 * 60_000;
/** A server that was put to sleep after taking its rows must not send them when it wakes: another may have by then. */
const TOO_OLD_TO_SEND_MS = 2 * 60_000;

const OFFERS = (Object.keys(TEMPLATES) as NotificationKind[]).filter((k) => templateOf(k).group === "offers");

export interface RunResult {
  sent: number;
  skipped: number;
  waiting: number;
  failed: number;
  /** The time was up before everything was handled: call again. */
  more: boolean;
}

/**
 * Takes one due message for each of up to `people` people. Null when nobody is left.
 *
 * One transaction, two steps on purpose: first the people are held (SKIP LOCKED: whoever another server holds is passed
 * over), then their message is chosen with a fresh look. In a single statement the look would be from before the hold,
 * and could miss that another server had just taken a different message of the same person.
 */
export async function claim(now: Date, people: number, userId?: string): Promise<Row[] | null> {
  const { db } = await getDb();
  const leftBehind = new Date(now.getTime() - LEFT_BEHIND_MS);
  const live = alias(notifications, "live");
  const due = and(
    or(and(eq(notifications.status, "waiting"), lte(notifications.sendAfter, now)), and(eq(notifications.status, "sending"), lt(notifications.claimedAt, leftBehind))),
    // Nobody who has another message on its way right now.
    notExists(db.select({ one: sql`1` }).from(live).where(and(eq(live.userId, notifications.userId), eq(live.status, "sending"), gte(live.claimedAt, leftBehind)))),
    userId ? eq(notifications.userId, userId) : undefined,
  );
  return db.transaction(async (tx) => {
    // Only the front of the queue is looked at, so a long queue does not make each group slower.
    const front = tx.select({ userId: notifications.userId, sendAfter: notifications.sendAfter }).from(notifications).where(due).orderBy(notifications.sendAfter).limit(FRONT).as("front");
    const next = tx.select({ userId: front.userId, first: min(front.sendAfter).as("first") }).from(front).groupBy(front.userId).as("next");
    // Holding the person, not the message, is what keeps two servers from taking two messages of the same person.
    const held = await tx.select({ id: users.id }).from(users).innerJoin(next, eq(next.userId, users.id)).orderBy(next.first).limit(people).for("no key update", { of: users, skipLocked: true });
    if (!held.length) return null;
    // Looked at again now that they are held: another server may have finished with them a moment ago.
    const oldest = tx
      .selectDistinctOn([notifications.userId], { id: notifications.id })
      .from(notifications)
      .where(and(inArray(notifications.userId, held.map((h) => h.id)), due))
      .orderBy(notifications.userId, notifications.sendAfter, notifications.createdAt, notifications.id);
    return tx.update(notifications).set({ status: "sending", claimedAt: now }).where(inArray(notifications.id, oldest)).returning();
  });
}

/**
 * Messages no longer worth sending: today's session is done, the visit was cancelled or moved, the suggestion is gone, the
 * news of the app has been read. `later`: news of a version this server does not run.
 */
async function staleOnes(rows: Known[], now: Date): Promise<{ stale: Set<string>; later: Set<string> }> {
  const { db } = await getDb();
  const nudges = rows.filter((r) => r.kind === "exercise_reminder" || r.kind === "missed_session");
  const visits = rows.filter((r) => r.kind === "visit_reminder" && r.params.appointmentId);
  const products = rows.filter((r) => r.kind === "product_suggested" && r.params.suggestionId);
  const [done, booked, suggested, news] = await Promise.all([
    doneOn(nudges.map((r) => r.userId), dayOf(now)),
    visits.length ? db.select({ id: appointments.id, status: appointments.status, startsAt: appointments.startsAt }).from(appointments).where(inArray(appointments.id, visits.map((r) => r.params.appointmentId!))) : [],
    products.length ? db.select({ id: productSuggestions.id, status: productSuggestions.status }).from(productSuggestions).where(inArray(productSuggestions.id, products.map((r) => r.params.suggestionId!))) : [],
    checkUpdates(rows.filter((r) => r.kind === "app_update").map((r) => ({ id: r.id, userId: r.userId, version: r.params.version ?? "" }))),
  ]);
  const visitOf = new Map(booked.map((v) => [v.id, v]));
  const open = new Set(suggested.filter((s) => s.status === "open").map((s) => s.id));
  const gone = (r: Row) => {
    const v = visitOf.get(r.params.appointmentId!);
    return !v || !["booked", "confirmed"].includes(v.status) || v.startsAt.toISOString() !== r.params.startsAt || v.startsAt <= now;
  };
  const stale = [...nudges.filter((r) => done.has(r.userId)), ...visits.filter(gone), ...products.filter((r) => !open.has(r.params.suggestionId!))].map((r) => r.id);
  return { stale: new Set([...stale, ...news.stale]), later: news.later };
}

/** Everything the rules need to know, for one message each of a group of people. */
async function decideAll(rows: Known[], now: Date): Promise<{ row: Known; decision: Decision; devices: Device[]; language: string }[]> {
  const { db } = await getDb();
  const ids = rows.map((r) => r.userId);
  const today = atMinute(dayOf(now), 0);
  const week = new Date(now.getTime() - 7 * DAY);
  const [people, counts, active, devices, safety, { stale, later }] = await Promise.all([
    db
      .select({ id: users.id, language: users.language, dateOfBirth: users.dateOfBirth, said: questionnaireAnswers.value, choices: notificationSettings })
      .from(users)
      .leftJoin(notificationSettings, eq(notificationSettings.userId, users.id))
      .leftJoin(questionnaireAnswers, and(eq(questionnaireAnswers.userId, users.id), eq(questionnaireAnswers.questionId, ABOUT.age)))
      .where(inArray(users.id, ids)),
    db
      .select({
        id: notifications.userId,
        today: count(sql`case when ${notifications.sentAt} >= ${today.toISOString()}::timestamptz then 1 end`),
        offers: count(sql`case when ${inArray(notifications.kind, OFFERS)} then 1 end`),
        updates: count(sql`case when ${notifications.kind} = 'app_update' and ${notifications.sentAt} >= ${today.toISOString()}::timestamptz then 1 end`),
      })
      .from(notifications)
      .where(and(inArray(notifications.userId, ids), eq(notifications.status, "sent"), gte(notifications.sentAt, week), sql`${notifications.kind} <> 'test'`))
      .groupBy(notifications.userId),
    db.selectDistinct({ id: sessions.patientId }).from(sessions).where(and(inArray(sessions.patientId, ids), eq(sessions.status, "in-progress"), gt(sessions.startedAt, new Date(now.getTime() - 2 * HOUR)))),
    db.select().from(pushDevices).where(inArray(pushDevices.userId, ids)),
    withRecentSafety(rows.filter((r) => templateOf(r.kind).group === "offers").map((r) => r.userId), now),
    staleOnes(rows, now),
  ]);
  const personOf = new Map(people.map((p) => [p.id, p]));
  const countOf = new Map(counts.map((c) => [c.id, c]));
  const exercising = new Set(active.map((a) => a.id));
  return rows.map((row) => {
    const person = personOf.get(row.userId);
    const mine = devices.filter((d) => d.userId === row.userId);
    const decision = decide({
      now,
      kind: row.kind,
      template: templateOf(row.kind),
      expiresAt: row.expiresAt,
      choices: person?.choices ?? STARTING_CHOICES,
      age: ageFrom(person?.dateOfBirth, person?.said, now),
      recentSafety: safety.has(row.userId),
      inSession: exercising.has(row.userId),
      stale: stale.has(row.id),
      later: later.has(row.id),
      sentToday: countOf.get(row.userId)?.today ?? 0,
      offersThisWeek: countOf.get(row.userId)?.offers ?? 0,
      updatesToday: countOf.get(row.userId)?.updates ?? 0,
      hasDevice: mine.length > 0,
    });
    return { row, decision, devices: mine, language: person?.language ?? "en" };
  });
}

type Tally = Omit<RunResult, "more">;

/** Handles one claimed group: one message each of different people. */
async function handle(rows: Row[], now: Date, keys: PushKeys | null, out: Tally): Promise<void> {
  const { db } = await getDb();
  // Only while the row is still ours: after five minutes another server may have taken it.
  const save = (row: Row, change: Partial<typeof notifications.$inferInsert>) =>
    db.update(notifications).set({ claimedAt: null, ...change }).where(and(eq(notifications.id, row.id), eq(notifications.status, "sending"), eq(notifications.claimedAt, now)));
  /** One bad message never stops the others; it is tried again when the claim runs out, and expires in the end. */
  const each = <T>(list: T[], work: (one: T) => Promise<keyof Tally>) =>
    Promise.all(
      list.map(async (one) => {
        try {
          out[await work(one)] += 1;
        } catch (err) {
          console.error("A notification could not be handled:", why(err));
          out.failed += 1;
        }
      }),
    );

  await each(rows.filter((r) => !isKind(r.kind)), async (row) => (await save(row, { status: "failed", reason: "unknown_kind" }), "failed"));
  const known = rows.filter((r): r is Known => isKind(r.kind));
  if (!known.length) return;

  let decided;
  try {
    decided = await decideAll(known, now);
  } catch (err) {
    if (known.length > 1) {
      // One of them can't be read: do them one by one, so the rest still go.
      for (const row of known) await handle([row], now, keys, out);
      return;
    }
    console.error("A notification could not be handled:", why(err));
    out.failed += 1;
    return;
  }

  const listedAt = (row: Known) => (templateOf(row.kind).listed ? (row.listedAt ?? now) : null);
  const go = keys ? decided.filter((d) => d.decision.act === "send") : [];
  await each(decided.filter((d) => !go.includes(d)), async ({ row, decision }) => {
    if (decision.act === "wait") {
      await save(row, { status: "waiting", sendAfter: decision.until, ...(templateOf(row.kind).group === "care" ? { listedAt: listedAt(row) } : {}) });
      return "waiting";
    }
    if (decision.act === "skip") await save(row, { status: "skipped", reason: decision.reason, listedAt: decision.list ? listedAt(row) : null });
    else await save(row, { status: "skipped", reason: "push_not_set_up", listedAt: listedAt(row) });
    return "skipped";
  });
  if (!keys || !go.length) return;

  // The list rows go in first, so the count on the message is right.
  const toList = go.filter((d) => !d.row.listedAt && templateOf(d.row.kind).listed).map((d) => d.row.id);
  if (toList.length) await db.update(notifications).set({ listedAt: now }).where(inArray(notifications.id, toList));
  const unread = await unreadCounts(go.map((d) => d.row.userId));
  if (clock.now().getTime() - now.getTime() > TOO_OLD_TO_SEND_MS) return;

  const reached: string[] = [];
  const gone: string[] = [];
  await each(go, async ({ row, devices, language }) => {
    const template = templateOf(row.kind);
    const lang = langOf(language);
    const message = JSON.stringify({ id: row.id, ...template.lock[lang](row.params), link: row.link, lang, count: unread.get(row.userId) ?? 0 });
    const options = { ttlSeconds: (row.expiresAt.getTime() - now.getTime()) / 1000, urgent: template.important };
    const results = await Promise.all(
      devices.map(async (d): Promise<SendResult> => {
        if (d.channel !== "web" || !d.p256dh || !d.auth) return "refused";
        const result = await sendWebPush({ endpoint: d.endpoint, p256dh: d.p256dh, auth: d.auth }, message, keys, options);
        if (result === "gone") gone.push(d.id);
        if (result === "sent") reached.push(d.id);
        return result;
      }),
    );
    if (results.includes("sent")) return (await save(row, { status: "sent", sentAt: now, reason: null }), "sent");
    if (results.includes("later") && row.attempts < RETRY_MINUTES.length) {
      await save(row, { status: "waiting", attempts: row.attempts + 1, sendAfter: new Date(now.getTime() + RETRY_MINUTES[row.attempts]! * 60_000) });
      return "waiting";
    }
    await save(row, { status: "failed", reason: results.includes("later") ? "push_service_down" : results.includes("refused") ? "refused" : "device_gone" });
    return "failed";
  });
  if (gone.length) await db.delete(pushDevices).where(inArray(pushDevices.id, gone));
  if (reached.length) await db.update(pushDevices).set({ lastSentAt: now }).where(inArray(pushDevices.id, reached));
}

/**
 * Sends everything that is due, until nothing is left or the time is up. `keys` null: nothing leaves the server,
 * messages only appear in the app's list. `userId`: only this person's.
 */
export async function sendDue(keys: PushKeys | null = pushReady(), { budgetMs = BUDGET_MS, userId }: { budgetMs?: number; userId?: string } = {}): Promise<RunResult> {
  const out: RunResult = { sent: 0, skipped: 0, waiting: 0, failed: 0, more: false };
  const until = performance.now() + budgetMs;
  const lane = async () => {
    while (true) {
      if (performance.now() >= until) return void (out.more = true);
      const now = clock.now();
      const rows = await claim(now, PEOPLE, userId);
      if (!rows) return;
      await handle(rows, now, keys, out);
    }
  };
  const lanes = await Promise.allSettled(Array.from({ length: userId ? 1 : LANES }, lane));
  const broken = lanes.find((l) => l.status === "rejected");
  if (broken) throw broken.reason;
  return out;
}
