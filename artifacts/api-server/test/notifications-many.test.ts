import assert from "node:assert/strict";
import { createECDH, randomBytes, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, beforeEach, describe, test } from "node:test";

/** Many people at once: nobody is missed, nothing goes twice, and one person's limit holds whatever runs side by side. */
if (!process.env.KYNEX_TEST_DATABASE_URL) {
  delete process.env.DATABASE_URL;
  process.env.LOCAL_DB_DIR = "memory://";
} else {
  // These tests empty the queue, so never on a database with real people in it.
  assert.match(new URL(process.env.KYNEX_TEST_DATABASE_URL).pathname, /throwaway/, "The database's name must contain \"throwaway\".");
  process.env.DATABASE_URL = process.env.KYNEX_TEST_DATABASE_URL;
}
process.env.DEMO_PASSWORD = "test-password-123";
const ours = createECDH("prime256v1");
ours.generateKeys();
process.env.KYNEX_PUSH = "on";
process.env.KYNEX_PUSH_PUBLIC_KEY = ours.getPublicKey("base64url");
process.env.KYNEX_PUSH_PRIVATE_KEY = Buffer.concat([Buffer.alloc(32), ours.getPrivateKey()]).subarray(-32).toString("base64url");
process.env.KYNEX_PUSH_CONTACT = "mailto:test@kynex.test";

const { prepareDatabase } = await import("../src/setup.ts");
const { closeDb, getDb, schema: S } = await import("@kynex/db");
const { and, eq, like, sql } = await import("drizzle-orm");
const { addDays, atMinute, clock, dayOf } = await import("../src/care/time.ts");
const { LIMITS } = await import("../src/notify/rules.ts");
const { enqueueAll } = await import("../src/notify/queue.ts");
const { claim, sendDue } = await import("../src/notify/sender.ts");
const { planNotifications } = await import("../src/notify/planner.ts");
const { runNotifications } = await import("../src/notify/runner.ts");

const phone = createECDH("prime256v1");
phone.generateKeys();
const phoneKeys = { p256dh: phone.getPublicKey("base64url"), auth: randomBytes(16).toString("base64url") };

/** The stand-in push service: counts messages per phone, and notices two for one phone at the same moment. */
const got = new Map<string, number>();
let delay = 0;
let together = 0;
let most = 0;
let overlapping = 0;
let onMessage = () => {};
const busy = new Set<string>();
const service = createServer((req, res) => {
  const who = req.url!;
  req.resume().on("end", () => {
    if (busy.has(who)) overlapping += 1;
    busy.add(who);
    most = Math.max(most, (together += 1));
    onMessage();
    setTimeout(() => {
      busy.delete(who);
      together -= 1;
      got.set(who, (got.get(who) ?? 0) + 1);
      res.writeHead(201).end();
    }, delay);
  });
});
const total = () => [...got.values()].reduce((a, b) => a + b, 0);

const DAY = dayOf(new Date());
const at = (h: number, m = 0, day = DAY) => (clock.now = () => atMinute(day, h * 60 + m));
let endpoint = "";
let clinicId = "";
let exerciseId = "";
let people: string[] = [];

/** Made-up patients with a phone each, a plan for every day and a reminder at 8. */
async function crowd(n: number) {
  const { db } = await getDb();
  await db.delete(S.users).where(like(S.users.displayName, "Crowd %"));
  const all: string[] = [];
  for (let left = n; left > 0; left -= 1000) all.push(...(await someMore(Math.min(left, 1000))));
  people = all;
}
async function someMore(n: number) {
  const { db } = await getDb();
  const made = await db.insert(S.users).values(Array.from({ length: n }, (_, i) => ({ clinicId, role: "patient" as const, displayName: `Crowd ${i}`, dateOfBirth: "1966-05-01" }))).returning({ id: S.users.id });
  const people = made.map((u) => u.id);
  const early = atMinute(DAY, 60);
  const logins = await db.insert(S.loginSessions).values(people.map((userId) => ({ clinicId, userId, tokenHash: randomUUID(), expiresAt: atMinute(addDays(DAY, 30), 0) }))).returning({ id: S.loginSessions.id, userId: S.loginSessions.userId });
  await db.insert(S.pushDevices).values(logins.map((l) => ({ clinicId, userId: l.userId, loginSessionId: l.id, endpoint: `${endpoint}/${l.userId}`, ...phoneKeys })));
  await db.insert(S.notificationSettings).values(people.map((userId) => ({ clinicId, userId, reminderMinute: 480, updatedAt: early })));
  const plans = await db.insert(S.prescriptions).values(people.map((patientId) => ({ clinicId, patientId, startDate: addDays(DAY, -1) }))).returning({ id: S.prescriptions.id });
  await db.insert(S.prescriptionItems).values(plans.map((p) => ({ prescriptionId: p.id, exerciseId, sort: 0, sets: 1, reps: 10, restSeconds: 10, weekdays: [0, 1, 2, 3, 4, 5, 6] })));
  return people;
}
const note = (userId: string, key: string, kind: "report_ready" | "physio_message" | "service_offer" = "report_ready") => ({ userId, clinicId, kind, key, ...(kind === "service_offer" ? { params: { title: "x", titleHi: "x" } } : {}) });
const withStatus = async (status: "sent" | "waiting" | "sending" | "skipped" | "failed") => {
  const { db } = await getDb();
  return db.$count(S.notifications, eq(S.notifications.status, status));
};

before(async () => {
  await prepareDatabase();
  service.listen(0, "127.0.0.1");
  await new Promise<void>((r) => service.once("listening", r));
  endpoint = `http://127.0.0.1:${(service.address() as AddressInfo).port}`;
  const { db } = await getDb();
  clinicId = (await db.select({ id: S.clinics.id }).from(S.clinics).limit(1))[0]!.id;
  exerciseId = (await db.select({ id: S.exercises.id }).from(S.exercises).limit(1))[0]!.id;
});
after(async () => {
  service.close();
  service.closeAllConnections();
  await closeDb();
});
beforeEach(async () => {
  at(11);
  got.clear();
  [delay, together, most, overlapping] = [0, 0, 0, 0];
  onMessage = () => {};
  const { db } = await getDb();
  await db.delete(S.notifications);
});

describe("many people at once", () => {
  test("400 reminders at 8 am: one run finds and sends them all, a second run sends nothing more", async () => {
    await crowd(400);
    at(8);
    const run = await runNotifications();
    assert.deepEqual(run, { on: true, sent: 400, skipped: 0, waiting: 0, failed: 0, more: false, problems: 0 });
    assert.equal(got.size, 400);
    assert.ok(most > 10 && most <= 100, `up to ${most} at once`);
    at(8, 5);
    assert.equal((await runNotifications()).sent, 0);
    assert.equal(total(), 400, "one each");
  });

  test("two runs overlapping, 300 people with five messages each: nobody gets a fourth, or two at the same moment", async () => {
    await crowd(300);
    delay = 3;
    await enqueueAll(people.flatMap((id) => Array.from({ length: 5 }, (_, i) => note(id, `r${i}`))));
    const [a, b] = await Promise.all([sendDue(), sendDue()]);
    assert.equal(a.sent + b.sent, 300 * LIMITS.perDay);
    assert.equal(a.skipped + b.skipped, 300 * (5 - LIMITS.perDay));
    assert.ok([...got.values()].every((n) => n === LIMITS.perDay));
    assert.equal(overlapping, 0);
    assert.equal(await withStatus("sending"), 0);
  });

  test("a second claim gets none of the first one's messages, nor another message of the same people", async () => {
    await crowd(60);
    await enqueueAll(people.flatMap((id) => [note(id, "a"), note(id, "b")]));
    const now = clock.now();
    const claims = [await claim(now, 25), await claim(now, 25), await claim(now, 25)];
    assert.deepEqual(claims.map((c) => c!.length), [25, 25, 10]);
    const rows = claims.flatMap((c) => c!);
    assert.equal(new Set(rows.map((r) => r.id)).size, 60, "no message twice");
    assert.equal(new Set(rows.map((r) => r.userId)).size, 60, "one for each person");
    assert.equal(await claim(now, 25), null, "everyone has one on its way, so their second message waits");
    assert.equal(await withStatus("waiting"), 60);
  });

  test("the person is held in the same transaction that takes the message", async () => {
    await crowd(3);
    await enqueueAll(people.map((id) => note(id, "a")));
    await claim(clock.now(), 25);
    const { db } = await getDb();
    // PostgreSQL notes on a row which transaction held it (xmax) and which one wrote it (xmin).
    const seen = await db
      .select({ held: sql<string>`${S.users}.xmax::text`, wrote: sql<string>`${S.notifications}.xmin::text` })
      .from(S.notifications)
      .innerJoin(S.users, eq(S.users.id, S.notifications.userId));
    assert.equal(seen.length, 3);
    assert.ok(seen.every((r) => r.held !== "0" && r.held === r.wrote), JSON.stringify(seen));
  });

  test("left behind by a server that stopped: nobody touches it for five minutes, then it goes once", async () => {
    await crowd(30);
    await enqueueAll(people.map((id) => note(id, "a")));
    assert.equal((await claim(clock.now(), 100))!.length, 30);
    at(11, 4);
    assert.equal((await sendDue()).sent, 0);
    at(11, 6);
    const [a, b] = await Promise.all([sendDue(), sendDue()]);
    assert.equal(a.sent + b.sent, 30);
    assert.equal(total(), 30);
    assert.equal(got.size, 30);
  });

  test("two offers waiting for each: one a week, with two runs overlapping", async () => {
    await crowd(100);
    const { db } = await getDb();
    await db.update(S.notificationSettings).set({ offers: true }).where(eq(S.notificationSettings.clinicId, clinicId));
    await enqueueAll(people.flatMap((id) => [note(id, "o1", "service_offer"), note(id, "o2", "service_offer")]));
    await Promise.all([sendDue(), sendDue()]);
    assert.equal(got.size, 100);
    assert.equal(total(), 100);
  });

  test("two servers finding the same 8 am people at once queue each one once", async () => {
    await crowd(200);
    at(8);
    await Promise.all([planNotifications(), planNotifications()]);
    assert.equal(await withStatus("waiting"), 200);
  });

  test("when the time is up it stops, says so, and the next call does the rest", async () => {
    await crowd(300);
    delay = 60;
    await enqueueAll(people.map((id) => note(id, "r")));
    const first = await sendDue(undefined, { budgetMs: 50 });
    assert.equal(first.more, true);
    assert.ok(first.sent > 0 && first.sent < 300, `${first.sent} sent`);
    assert.equal(await withStatus("sending"), 0, "nothing is left half done");
    const second = await sendDue();
    assert.equal(second.more, false);
    assert.equal(first.sent + second.sent, 300);
    assert.equal(total(), 300);
  });

  test("a server that slept after taking its messages does not send them late", async () => {
    await crowd(1);
    await enqueueAll([note(people[0]!, "r")]);
    let looks = 0;
    // Taken at 11:00; by the time the message would go it is 11:10.
    clock.now = () => atMinute(DAY, 660 + ((looks += 1) > 1 ? 10 : 0));
    await sendDue(undefined, { budgetMs: 2000, userId: people[0]! });
    assert.equal(total(), 1);
    const { db } = await getDb();
    const [row] = await db.select({ sentAt: S.notifications.sentAt }).from(S.notifications);
    assert.equal(row!.sentAt!.toISOString(), atMinute(DAY, 670).toISOString(), "the second, fresh look sent it, not the old one");
  });

  test("one that can't be read does not hold back the others", async (t) => {
    t.mock.method(console, "error", () => {});
    await crowd(30);
    await enqueueAll(people.map((id) => note(id, "r")));
    const { db } = await getDb();
    await db
      .update(S.notifications)
      .set({ kind: "visit_reminder", params: { appointmentId: "not-an-id", startsAt: "x" } })
      .where(and(eq(S.notifications.userId, people[3]!), eq(S.notifications.dedupeKey, "r")));
    const r = await sendDue();
    assert.deepEqual([r.sent, r.failed], [29, 1]);
  });

  test("switched off: nothing is looked at or sent", async () => {
    await crowd(3);
    at(8);
    process.env.KYNEX_PUSH = "";
    try {
      assert.deepEqual(await runNotifications(), { on: false, sent: 0, skipped: 0, waiting: 0, failed: 0, more: false, problems: 0 });
    } finally {
      process.env.KYNEX_PUSH = "on";
    }
    const { db } = await getDb();
    assert.equal(await db.$count(S.notifications, sql`true`), 0);
  });
});

/** Not part of the normal checks: KYNEX_MEASURE=1000 measures that many reminders, KYNEX_PUSH_DELAY is how slow the push service is (ms). */
test("how long it takes", { skip: !process.env.KYNEX_MEASURE }, async () => {
  const n = Number(process.env.KYNEX_MEASURE);
  await crowd(n);
  delay = Number(process.env.KYNEX_PUSH_DELAY ?? 0);
  at(8);
  let t0 = performance.now();
  await planNotifications();
  const found = performance.now() - t0;
  assert.equal(await withStatus("waiting"), n);
  t0 = performance.now();
  let calls = 0;
  let more = true;
  while (more) [more, calls] = [(await sendDue()).more, calls + 1];
  const sent = performance.now() - t0;
  assert.equal(total(), n);
  t0 = performance.now();
  await planNotifications();
  console.log(JSON.stringify({ people: n, pushDelayMs: delay, findMs: Math.round(found), sendMs: Math.round(sent), calls, mostAtOnce: most, findAgainMs: Math.round(performance.now() - t0) }));
});
