import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createECDH, randomBytes } from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, beforeEach, describe, test } from "node:test";
import { fileURLToPath } from "node:url";

delete process.env.DATABASE_URL;
process.env.LOCAL_DB_DIR = "memory://";
process.env.DEMO_PASSWORD = "test-password-123";
process.env.TEST_SIGN_IN_CODE = "482915";
process.env.TEST_MOBILE_NUMBERS = "+919888800111";
process.env.SIGN_IN_LIMIT = "1000";
// Keys made up for this run only; nothing here ever leaves this computer.
const ours = createECDH("prime256v1");
ours.generateKeys();
process.env.KYNEX_PUSH = "on";
process.env.KYNEX_PUSH_PUBLIC_KEY = ours.getPublicKey("base64url");
process.env.KYNEX_PUSH_PRIVATE_KEY = Buffer.concat([Buffer.alloc(32), ours.getPrivateKey()]).subarray(-32).toString("base64url");
process.env.KYNEX_PUSH_CONTACT = "mailto:test@kynex.test";

const { createApp } = await import("../src/app.ts");
const { config } = await import("../src/config.ts");
const { prepareDatabase } = await import("../src/setup.ts");
const { getDb, schema: S } = await import("@kynex/db");
const { and, eq } = await import("drizzle-orm");
const { addDays, atMinute, clock, dayOf } = await import("../src/care/time.ts");
const { announceUpdates, carryInstead, recordUpdates } = await import("../src/updates/live.ts");
const { problemsWith, readUpdates } = await import("../src/updates/files.ts");
const { runNotifications } = await import("../src/notify/runner.ts");
type Update = import("../src/updates/files.ts").AppUpdate;

const PATIENT = "+919999900011";
const OTHER = "+919999900012";
// A real contact the patient adds to Kin (this fork seeds no demo family; upstream used its fixed demo spouse).
const SPOUSE = "+919888800111";
const DAY = dayOf(new Date());
const at = (h: number, m = 0, plus = 0) => (clock.now = () => atMinute(addDays(DAY, plus), h * 60 + m));

const point = (en: string) => ({ icon: "file" as const, en, hi: "देखभाल में अपनी स्कैन रिपोर्ट जोड़िए" });
const update = (version: string, n = 3): Update => ({ version, points: Array.from({ length: n }, (_, i) => point(`${version} point ${i + 1}`)) });
const A = "2027-01-10";
const B = "2027-01-10-2";
const C = "2027-01-12";

/** A stand-in for the phones' push service: it only counts. */
let rang = 0;
const service = createServer((req, res) => {
  req.resume();
  req.on("end", () => ((rang += 1), res.writeHead(201).end()));
});
let base = "";
let endpoint = "";
let close = () => {};
type Person = { cookie: string; id: string; clinicId: string };
let me: Person;
let other: Person;

const call = (method: string, url: string, as: string, body?: unknown) =>
  fetch(`${base}/api${url}`, { method, headers: { ...(body !== undefined ? { "content-type": "application/json" } : {}), ...(as ? { cookie: as } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
async function signIn(mobile: string): Promise<Person> {
  // A second sign-in within the minute would otherwise use the first one's spent code.
  await (await getDb()).db.delete(S.signInCodes).where(eq(S.signInCodes.mobile, mobile));
  await call("POST", "/auth/code", "", { mobile });
  const res = await call("POST", "/auth/code/verify", "", { mobile, code: "482915" });
  assert.equal(res.status, 200);
  const { db } = await getDb();
  const [user] = await db.select({ id: S.users.id, clinicId: S.users.clinicId }).from(S.users).where(eq(S.users.mobile, mobile));
  return { cookie: (res.headers.get("set-cookie") ?? "").split(";")[0]!, ...user! };
}
const news = async (who = me) => (await (await call("GET", "/me/updates", who.cookie)).json()) as { version: string | null; points: { en: string }[] };
const ok = async (version: string, who = me) => (await call("POST", "/me/updates/seen", who.cookie, { version })).status;
const queued = async (who = me) => {
  const { db } = await getDb();
  return db.select().from(S.notifications).where(and(eq(S.notifications.userId, who.id), eq(S.notifications.kind, "app_update")));
};
const phone = (who: Person, address = "/phone") => {
  const keys = createECDH("prime256v1");
  keys.generateKeys();
  return call("POST", "/me/notification-devices", who.cookie, { endpoint: `${endpoint}${address}`, p256dh: keys.getPublicKey("base64url"), auth: randomBytes(16).toString("base64url") });
};
const joined = async (who: Person, when: Date | null, origin = "direct") => {
  const { db } = await getDb();
  await db.update(S.users).set({ origin, questionnaireDoneAt: when }).where(eq(S.users.id, who.id));
};
/** The app starts with these versions inside. */
const start = (...list: Update[]) => (carryInstead(list), recordUpdates());

before(async () => {
  await prepareDatabase();
  const server = createApp().listen(0);
  service.listen(0, "127.0.0.1");
  await new Promise<void>((r) => server.once("listening", r));
  if (!service.listening) await new Promise<void>((r) => service.once("listening", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  endpoint = `http://127.0.0.1:${(service.address() as AddressInfo).port}`;
  close = () => (server.close(), service.close());
  me = await signIn(PATIENT);
  other = await signIn(OTHER);
  assert.equal((await call("POST", "/me/family", me.cookie, { name: "Asha", relation: "spouse", mobile: SPOUSE })).status, 201);
});
after(() => {
  carryInstead(undefined);
  close();
});

/** Each test: the published app at 11 in the morning, two patients who joined yesterday, one phone, nothing announced. */
beforeEach(async () => {
  process.env.REPLIT_DEPLOYMENT = "1";
  at(11);
  rang = 0;
  const { db } = await getDb();
  for (const table of [S.appUpdates, S.appUpdateSeen, S.notifications, S.pushDevices, S.notificationSettings, S.sessions]) await db.delete(table);
  for (const who of [me, other]) await joined(who, atMinute(addDays(DAY, -1), 600));
  assert.equal((await phone(me)).status, 204);
});

describe("the points of a version", () => {
  const good = { version: A, approved: true, points: update(A).points };
  test("the files in the app are right", () => {
    const wrong: string[] = [];
    readUpdates(config.updatesFolder, (line) => wrong.push(line));
    assert.deepEqual(wrong, []);
  });
  test("each mistake is named", () => {
    assert.deepEqual(problemsWith(A, good), []);
    const point0 = (change: object) => ({ ...good, points: [{ ...good.points[0]!, ...change }, ...good.points.slice(1)] });
    for (const [bad, says] of [
      [{ ...good, version: B }, /same as the file name/],
      [{ version: A, points: good.points }, /approved/],
      [{ ...good, points: good.points.slice(0, 2) }, /3 to 5/],
      [{ ...good, points: update(A, 6).points }, /3 to 5/],
      [point0({ icon: "gift" }), /icon/],
      [point0({ en: "x".repeat(61) }), /61 letters/],
      [point0({ en: "Add your reports." }), /full stop/],
      [point0({ hi: "रिपोर्ट जोड़िए।" }), /full stop/],
      [point0({ hi: "" }), /Hindi line is missing/],
      [point0({ hi: "Add your reports" }), /Hindi letters/],
      [point0({ en: "Cushions from ₹499" }), /no prices/],
    ] as const) assert.match(problemsWith(A, bad).join("; "), says);
    for (const name of ["latest", "2027-13-01", "2027-01-10-1", "2027-01-10-10", "2027-1-10"]) assert.match(problemsWith(name, good).join(), /file name/);
  });
  test("points nobody has approved yet, and files with a mistake, are left out", () => {
    const folder = mkdtempSync(path.join(tmpdir(), "kynex-updates-"));
    const save = (name: string, data: unknown) => writeFileSync(path.join(folder, `${name}.json`), typeof data === "string" ? data : JSON.stringify(data));
    save(A, good);
    save(B, { ...good, version: B });
    save(C, { ...good, version: C, approved: false });
    save("2027-01-13", "not json");
    const said: string[] = [];
    assert.deepEqual(readUpdates(folder, (l) => said.push(l)).map((u) => u.version), [B, A]);
    assert.equal(said.length, 1);
    // The one step that puts a file into the app refuses it too.
    const script = fileURLToPath(new URL("../../../scripts/add-update.mjs", import.meta.url));
    const run = spawnSync(process.execPath, [script, path.join(folder, `${C}.json`)], { encoding: "utf8" });
    assert.equal(run.status, 1);
    assert.match(run.stderr, /NOT ADDED: "approved" is false/);
  });
});

describe("the pop-up", () => {
  test("patients only, and signed in", async () => {
    await start(update(A));
    assert.equal((await call("GET", "/me/updates", "")).status, 401);
    assert.equal((await call("GET", "/me/updates", (await signIn(SPOUSE)).cookie)).status, 403);
  });
  test("once per person, on all their devices, and OK is final", async () => {
    assert.deepEqual(await news(), { version: null, points: [] }, "no file: nothing");
    await start(update(A, 4));
    const seen = await news();
    assert.equal(seen.version, A);
    assert.equal(seen.points.length, 4);
    assert.equal(await ok(A), 204);
    const tablet = await signIn(PATIENT);
    assert.deepEqual(await news(tablet), { version: null, points: [] });
    assert.equal((await news(other)).version, A, "someone else still sees it");
  });
  test("several versions missed: one list, newest first, five points at most, and one OK for all", async () => {
    await start(update(A), update(B), update(C, 4));
    const seen = await news();
    assert.equal(seen.version, C);
    assert.deepEqual(seen.points.map((p) => p.en), [1, 2, 3, 4].map((n) => `${C} point ${n}`).concat(`${B} point 1`));
    await ok(C);
    assert.equal((await news()).version, null);
    await ok(A);
    assert.equal((await news()).version, null, "a late OK for an older one changes nothing");
  });
  test("nothing for someone who has just signed up, or has not finished", async () => {
    await joined(me, null);
    await start(update(A));
    assert.equal((await news()).version, null, "still signing up");
    at(12);
    await joined(me, clock.now());
    assert.equal((await news()).version, null, "joined on this version");
    at(12, 0, 1);
    await start(update(A), update(C));
    assert.deepEqual((await news()).points.map((p) => p.en), [1, 2, 3].map((n) => `${C} point ${n}`), "only the next one");
  });
  test("someone added by a centre joined when they agreed to use Kynex", async () => {
    await joined(me, null, "centre");
    await start(update(A));
    const { db } = await getDb();
    await db.delete(S.consents).where(eq(S.consents.userId, me.id));
    assert.equal((await news()).version, null);
    await db.insert(S.consents).values({ clinicId: me.clinicId, userId: me.id, purpose: "terms", version: "x", grantedAt: atMinute(addDays(DAY, -3), 600) });
    assert.equal((await news()).version, A);
  });
  test("it needs no notification settings, and a version that was taken back is not listed", async () => {
    process.env.KYNEX_PUSH = "off";
    delete process.env.REPLIT_DEPLOYMENT;
    await start(update(A), update(C));
    assert.equal((await news()).version, C);
    await start(update(A));
    assert.equal((await news()).version, A);
    process.env.KYNEX_PUSH = "on";
  });
  test("only a real version can be marked as read", async () => {
    await start(update(A));
    for (const bad of ["2099-01-01", "zzz", ""]) assert.equal(await ok(bad), 400);
    assert.equal((await news()).version, A);
  });
});

describe("the notification", () => {
  test("once per person for a version: restarts, two servers together, and again and again", async () => {
    await start(update(A));
    await Promise.all([announceUpdates(clock.now()), announceUpdates(clock.now())]);
    for (let i = 0; i < 3; i += 1) {
      await start(update(A));
      at(11, 31 + i);
      await runNotifications();
    }
    assert.equal(rang, 1);
    assert.equal((await queued()).length, 1);
    assert.equal((await queued(other)).length, 0, "no phone allowed: nothing is queued");
  });
  test("a stop half way: whoever was not queued yet is, and nobody twice", async () => {
    await start(update(A));
    await announceUpdates(clock.now());
    const { db } = await getDb();
    await db.update(S.appUpdates).set({ queuedAt: null });
    await phone(other, "/other");
    at(11, 31);
    await runNotifications();
    assert.equal(rang, 2);
    assert.deepEqual([(await queued()).length, (await queued(other)).length], [1, 1]);
  });
  test("not in the first half hour, and quiet hours hold it until the morning", async () => {
    at(22);
    await start(update(A));
    await runNotifications();
    at(22, 31);
    await runNotifications();
    assert.equal(rang, 0);
    at(8, 1, 1);
    await runNotifications();
    assert.equal(rang, 1);
  });
  test("pressing Run on Replit, or any computer, tells nobody", async () => {
    delete process.env.REPLIT_DEPLOYMENT;
    await start(update(A));
    at(11, 31);
    await runNotifications();
    assert.deepEqual([rang, (await queued()).length], [0, 0]);
  });
  test("the app updates switch: on to begin with, off stops it, and care off does not", async () => {
    const put = (body: unknown) => call("PUT", "/me/notification-settings", me.cookie, body);
    const saved = (await (await call("GET", "/me/notification-settings", me.cookie)).json()) as { updates: boolean };
    assert.equal(saved.updates, true);
    assert.equal(((await (await put({ updates: false })).json()) as { updates: boolean }).updates, false);
    await start(update(A));
    at(11, 31);
    await runNotifications();
    assert.equal(rang, 0);
    assert.equal((await queued())[0]!.reason, "updates_off");
    assert.equal((await news()).version, A, "the pop-up still comes");
    const { db } = await getDb();
    const log = await db.select().from(S.notificationChoices).where(eq(S.notificationChoices.userId, me.id));
    assert.deepEqual(log.map((l) => [l.purpose, l.granted]), [["updates", false]]);
    await put({ updates: true, care: false });
    at(11, 31, 1);
    await start(update(A), update(C));
    at(12, 2, 1);
    await runNotifications();
    assert.equal(rang, 1);
  });
  test("two versions in one day: one notification, and only the newest is announced", async () => {
    await start(update(A));
    at(11, 31);
    await runNotifications();
    at(15);
    await start(update(A), update(B));
    at(15, 31);
    await runNotifications();
    assert.equal(rang, 1);
    assert.equal((await news()).points.length, 5, "the pop-up lists both");
    at(11, 0, 2);
    await start(update(A), update(B), update(C));
    at(11, 31, 2);
    await runNotifications();
    assert.equal(rang, 2);
    assert.equal((await queued()).length, 3);
  });
  test("already read in the app: no notification", async () => {
    await start(update(A));
    await announceUpdates(clock.now());
    await ok(A);
    at(11, 31);
    await runNotifications();
    assert.equal(rang, 0);
    assert.equal((await queued())[0]!.reason, "no_longer_applies");
  });
  test("not during an exercise session", async () => {
    await start(update(A));
    const { db } = await getDb();
    await db.insert(S.sessions).values({ clinicId: me.clinicId, patientId: me.id, day: DAY, status: "in-progress", startedAt: atMinute(DAY, 685) });
    at(11, 31);
    await runNotifications();
    assert.equal(rang, 0);
    await db.update(S.sessions).set({ status: "completed" });
    at(11, 47);
    await runNotifications();
    assert.equal(rang, 1);
  });
  test("a version taken back within the half hour is told to nobody, and going back announces nothing old", async () => {
    await start(update(A));
    at(11, 31);
    await runNotifications();
    assert.equal(rang, 1);
    at(11, 0, 1);
    await start(update(A), update(C));
    await runNotifications();
    await start(update(A));
    for (const [h, d] of [[12, 1], [12, 2], [13, 3], [14, 4]] as const) {
      at(h, 0, d);
      await runNotifications();
    }
    assert.equal(rang, 1);
    assert.equal((await queued()).find((q) => q.dedupeKey === `update:${C}`)!.status, "skipped");
  });
  test("someone who joined on this version, and news that is days old, are left alone", async () => {
    await joined(me, atMinute(DAY, 700));
    await start(update(A));
    at(11, 31);
    await runNotifications();
    assert.equal((await queued()).length, 0);
    // Notifications switched on for the first time long after a version went live.
    await joined(me, atMinute(addDays(DAY, -1), 600));
    const { db } = await getDb();
    await db.update(S.appUpdates).set({ queuedAt: null });
    at(11, 0, 5);
    await runNotifications();
    assert.equal((await queued()).length, 0);
  });
});
