import assert from "node:assert/strict";
import { createDecipheriv, createECDH, hkdfSync, randomBytes, verify } from "node:crypto";
import { createServer, type IncomingHttpHeaders } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, beforeEach, describe, test } from "node:test";

delete process.env.DATABASE_URL;
process.env.LOCAL_DB_DIR = "memory://";
process.env.DEMO_PASSWORD = "test-password-123";
process.env.TEST_SIGN_IN_CODE = "482915";
process.env.TEST_MOBILE_NUMBERS = "+919888800001,+919888800111";
process.env.SIGN_IN_LIMIT = "1000";
// Keys made up for this run only; nothing here ever leaves this computer.
const ours = createECDH("prime256v1");
ours.generateKeys();
process.env.KYNEX_PUSH = "on";
process.env.KYNEX_PUSH_PUBLIC_KEY = ours.getPublicKey("base64url");
process.env.KYNEX_PUSH_PRIVATE_KEY = Buffer.concat([Buffer.alloc(32), ours.getPrivateKey()]).subarray(-32).toString("base64url");
process.env.KYNEX_PUSH_CONTACT = "mailto:test@kynex.test";
process.env.KYNEX_NOTIFY_RUN_KEY = randomBytes(32).toString("hex");

const { createApp } = await import("../src/app.ts");
const { prepareDatabase } = await import("../src/setup.ts");
const { getDb, schema } = await import("@kynex/db");
const { and, eq } = await import("drizzle-orm");
const { atMinute, clock, addDays, dayOf } = await import("../src/care/time.ts");
const { allowedEndpoint, encrypt, publicKeyOf, pushKeys, validDeviceKeys, vapidHeader } = await import("../src/notify/web-push.ts");
const { decide, isQuiet, LIMITS, STARTING_CHOICES } = await import("../src/notify/rules.ts");
const { TEMPLATES, templateOf, whenText } = await import("../src/notify/templates.ts");
const { enqueue, ownPage, queueOffer } = await import("../src/notify/queue.ts");
const { sendDue } = await import("../src/notify/sender.ts");
const { planNotifications, nudgeMinute } = await import("../src/notify/planner.ts");
const { offerFor, wantsCentre } = await import("../src/notify/offers.ts");
const { resetPatientJourney } = await import("../src/auth/reset-journey.ts");
const S = schema;

/* ------------------------------------------------------------ a stand-in for a phone and its push service */

const phone = createECDH("prime256v1");
phone.generateKeys();
const secret = randomBytes(16);

function open(body: Buffer): Record<string, unknown> {
  const salt = body.subarray(0, 16);
  const sender = body.subarray(21, 21 + body[20]!);
  const rest = body.subarray(21 + body[20]!);
  const ikm = Buffer.from(hkdfSync("sha256", phone.computeSecret(sender), secret, Buffer.concat([Buffer.from("WebPush: info\0"), phone.getPublicKey(), sender]), 32));
  const key = Buffer.from(hkdfSync("sha256", ikm, salt, "Content-Encoding: aes128gcm\0", 16));
  const nonce = Buffer.from(hkdfSync("sha256", ikm, salt, "Content-Encoding: nonce\0", 12));
  const d = createDecipheriv("aes-128-gcm", key, nonce);
  d.setAuthTag(rest.subarray(-16));
  const plain = Buffer.concat([d.update(rest.subarray(0, -16)), d.final()]);
  assert.equal(plain.at(-1), 2);
  return JSON.parse(plain.subarray(0, -1).toString("utf8")) as Record<string, unknown>;
}

const inbox: { message: Record<string, unknown>; headers: IncomingHttpHeaders }[] = [];
let answer = 201;
const service = createServer((req, res) => {
  const parts: Buffer[] = [];
  req.on("data", (p: Buffer) => parts.push(p));
  req.on("end", () => {
    if (answer === 201) inbox.push({ message: open(Buffer.concat(parts)), headers: req.headers });
    res.writeHead(answer).end();
  });
});

/* ------------------------------------------------------------ the Kynex server */

const PATIENT = "+919999900011";
const OTHER = "+919999900012";
// A real contact the patient adds to Kin (this fork seeds no demo family; upstream used its fixed demo spouse).
const SPOUSE = "+919888800111";
let base = "";
let endpoint = "";
let close = () => {};
let cookie = "";
let me = { id: "", clinicId: "" };

const call = (method: string, path: string, as: string | undefined = cookie, body?: unknown, headers: Record<string, string> = {}) =>
  fetch(`${base}/api${path}`, { method, headers: { ...(body !== undefined ? { "content-type": "application/json" } : {}), ...(as ? { cookie: as } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });

async function signIn(mobile: string) {
  const { db } = await getDb();
  await db.delete(S.signInCodes).where(eq(S.signInCodes.mobile, mobile));
  await call("POST", "/auth/code", "", { mobile });
  const res = await call("POST", "/auth/code/verify", "", { mobile, code: "482915" });
  assert.equal(res.status, 200);
  const [user] = await db.select({ id: S.users.id, clinicId: S.users.clinicId }).from(S.users).where(eq(S.users.mobile, mobile));
  return { cookie: (res.headers.get("set-cookie") ?? "").split(";")[0] ?? "", ...user! };
}
const device = (path = "/phone") => ({ endpoint: `${endpoint}${path}`, p256dh: phone.getPublicKey("base64url"), auth: secret.toString("base64url") });
const settings = async (as = cookie) => (await (await call("GET", "/me/notification-settings", as)).json()) as { offers: boolean; care: boolean; deviceSaved: boolean; offersAllowed: boolean; publicKey: string | null };
const list = async (as = cookie) => (await (await call("GET", "/me/notifications", as)).json()) as { unread: number; items: { id: string; kind: string; title: string; body: string; link: string; unread: boolean }[] };
const rowOf = async (key: string) => {
  const { db } = await getDb();
  return (await db.select().from(S.notifications).where(and(eq(S.notifications.userId, me.id), eq(S.notifications.dedupeKey, key))))[0];
};
const add = (kind: keyof typeof TEMPLATES, key: string, more: Partial<Parameters<typeof enqueue>[0]> = {}) => enqueue({ userId: me.id, clinicId: me.clinicId, kind, key, ...more });
const DAY = dayOf(new Date());
/** Sets the server's clock to a time of day in India. */
const at = (h: number, m = 0, day = DAY) => (clock.now = () => atMinute(day, h * 60 + m));

before(async () => {
  await prepareDatabase();
  const server = createApp().listen(0);
  service.listen(0, "127.0.0.1");
  await new Promise<void>((r) => server.once("listening", r));
  if (!service.listening) await new Promise<void>((r) => service.once("listening", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  endpoint = `http://127.0.0.1:${(service.address() as AddressInfo).port}`;
  close = () => (server.close(), service.close());
  const s = await signIn(PATIENT);
  cookie = s.cookie;
  me = s;
  assert.equal((await call("POST", "/me/family", cookie, { name: "Asha", relation: "spouse", mobile: SPOUSE })).status, 201);
});
after(() => close());

/** Each test starts from nothing: no messages, starting choices, one phone, 11 in the morning, aged 60. */
beforeEach(async () => {
  at(11);
  inbox.length = 0;
  answer = 201;
  await resetPatientJourney(me.id);
  const { db } = await getDb();
  await db.delete(S.pushDevices);
  await db.delete(S.familyCheers);
  await db.update(S.users).set({ dateOfBirth: "1966-05-01", language: "en" }).where(eq(S.users.id, me.id));
  assert.equal((await call("POST", "/me/notification-devices", cookie, device())).status, 204);
});

describe("locking and signing", () => {
  test("matches the worked example in RFC 8291", () => {
    const b = (s: string) => Buffer.from(s, "base64url");
    const out = encrypt(
      "When I grow up, I want to be a watermelon",
      { p256dh: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4", auth: "BTBZMqHH6r4Tts7J_aSIgg" },
      { salt: b("DGv6ra1nlYgDCS1FRnbzlw"), privateKey: b("yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw") },
    );
    assert.equal(
      out.toString("base64url"),
      "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
    );
  });
  test("the signed note is for that push service only, and checks out with the public key", () => {
    const keys = pushKeys()!;
    const [, token] = /^vapid t=([^,]+), k=(.+)$/.exec(vapidHeader("https://fcm.googleapis.com/fcm/send/abc", keys))!;
    const [h, c, s] = token!.split(".") as [string, string, string];
    const claims = JSON.parse(Buffer.from(c, "base64url").toString()) as { aud: string; exp: number };
    assert.equal(claims.aud, "https://fcm.googleapis.com");
    assert.ok(claims.exp - Date.now() / 1000 < 86_400);
    assert.ok(verify("sha256", Buffer.from(`${h}.${c}`), { key: publicKeyOf(keys.publicKey), dsaEncoding: "ieee-p1363" }, Buffer.from(s, "base64url")));
  });
  test("only real push services are ever called", () => {
    for (const ok of ["https://fcm.googleapis.com/fcm/send/x", "https://web.push.apple.com/x", "https://updates.push.services.mozilla.com/wpush/v2/x", "https://wns2-pn1p.notify.windows.com/w/?token=x"]) assert.ok(allowedEndpoint(ok, true), ok);
    for (const bad of ["http://127.0.0.1:1/x", "http://fcm.googleapis.com/x", "https://fcm.googleapis.com.evil.test/x", "https://169.254.169.254/x", "https://user@fcm.googleapis.com/x", "https://fcm.googleapis.com:8443/x", "nonsense"]) assert.ok(!allowedEndpoint(bad, true), bad);
  });
  test("bad browser keys are refused, and half-set keys count as none", () => {
    assert.ok(!validDeviceKeys(Buffer.alloc(65, 4).toString("base64url"), secret.toString("base64url")));
    assert.ok(!validDeviceKeys(phone.getPublicKey("base64url"), "short"));
    assert.equal(pushKeys({ KYNEX_PUSH_PUBLIC_KEY: "x", KYNEX_PUSH_PRIVATE_KEY: "y", KYNEX_PUSH_CONTACT: "mailto:a@b.c" }), null);
    assert.equal(pushKeys({}), null);
  });
});

describe("the words", () => {
  const HEALTH = /pain|spine|back|neck|knee|physio|doctor|clinic|therap|exercise|treat|recover|report|injur|medic|health|visit|appointment|qi\b|दर्द|स्पाइन|कमर|गर्दन|घुटन|फ़िज़ियो|डॉक्टर|क्लिनिक|थेरेपी|एक्सरसाइज़|इलाज|रिपोर्ट|विज़िट|सेहत|दवा/i;
  const params = { name: "Rajesh", text: "Proud of you", startsAt: "2026-12-28T05:00:00Z", product: "Lumbar belt", title: "Free posture check", titleHi: "फ़्री पोस्चर चेक" };

  test("nothing on a locked screen hints at health, names a person or names a product", () => {
    for (const kind of Object.keys(TEMPLATES) as (keyof typeof TEMPLATES)[]) {
      for (const lang of ["en", "hi"] as const) {
        const w = templateOf(kind).lock[lang](params);
        const line = `${w.title} ${w.body}`;
        assert.doesNotMatch(line, HEALTH, `${kind} ${lang}: ${line}`);
        for (const v of [params.name, params.text, params.product, params.title, params.titleHi]) assert.ok(!line.includes(v), `${kind} ${lang}: ${line}`);
        assert.ok(w.title.length <= 40 && w.body.length <= 70, `${kind} ${lang} is too long`);
      }
    }
  });
  test("an offer says it is an offer", () => {
    assert.match(templateOf("service_offer").lock.en({}).title, /offer/i);
    assert.match(templateOf("product_offer").lock.hi({}).title, /ऑफ़र/);
  });
  test("visit times are worked out when shown", () => {
    const visit = atMinute("2026-12-28", 630);
    assert.equal(whenText(visit, atMinute("2026-12-27", 1080), "en"), "Tomorrow, 10:30 am");
    assert.equal(whenText(visit, atMinute("2026-12-28", 480), "en"), "Today, 10:30 am");
    assert.equal(whenText(visit, atMinute("2026-12-27", 1080), "hi"), "कल सुबह 10:30 बजे");
    assert.equal(whenText(visit, atMinute("2026-12-30", 480), "en"), "28 December, 10:30 am");
    assert.equal(whenText(atMinute("2026-12-28", 5), atMinute("2026-12-28", 0), "en"), "Today, 12:05 am");
  });
});

describe("the rules", () => {
  const now = atMinute(DAY, 11 * 60);
  const s = (kind: keyof typeof TEMPLATES, more: object = {}) =>
    decide({ now, kind, template: templateOf(kind), expiresAt: new Date(now.getTime() + 86_400_000), choices: STARTING_CHOICES, age: 60, recentSafety: false, inSession: false, stale: false, later: false, sentToday: 0, offersThisWeek: 0, updatesToday: 0, hasDevice: true, ...more });
  const offersOn = { choices: { ...STARTING_CHOICES, offers: true } };

  test("quiet hours run over midnight", () => {
    assert.deepEqual([20 * 60 + 59, 21 * 60, 0, 479, 480].map((m) => isQuiet(m, 1260, 480)), [false, true, true, true, false]);
    assert.ok(!isQuiet(600, 600, 600), "same start and end means none");
  });
  test("offers stay off until turned on, and never reach a child or someone with a recent safety message", () => {
    assert.deepEqual(s("service_offer"), { act: "skip", reason: "offers_off", list: false });
    assert.deepEqual(s("service_offer", offersOn), { act: "send" });
    for (const age of [17, null]) assert.deepEqual(s("product_offer", { ...offersOn, age }), { act: "skip", reason: "not_adult", list: false });
    assert.deepEqual(s("product_offer", { ...offersOn, recentSafety: true }), { act: "skip", reason: "recent_safety", list: false });
    assert.deepEqual(s("product_suggested"), { act: "skip", reason: "offers_off", list: false });
    assert.deepEqual(s("service_offer", { ...offersOn, offersThisWeek: 1 }), { act: "skip", reason: "limit", list: false });
  });
  test("care off keeps the phone silent but the message in the app", () => {
    assert.deepEqual(s("physio_message", { choices: { ...STARTING_CHOICES, care: false } }), { act: "skip", reason: "care_off", list: true });
    assert.deepEqual(s("family_cheer", { ...offersOn, choices: { ...STARTING_CHOICES, care: false } }), { act: "skip", reason: "care_off", list: true });
  });
  test("app updates have a switch of their own, one a day, and count in the three a day", () => {
    const only = (updates: boolean, care: boolean) => ({ choices: { ...STARTING_CHOICES, updates, care } });
    assert.deepEqual(s("app_update"), { act: "send" });
    assert.deepEqual(s("app_update", only(true, false)), { act: "send" });
    assert.deepEqual(s("app_update", only(false, true)), { act: "skip", reason: "updates_off", list: false });
    assert.deepEqual(s("app_update", { updatesToday: 1 }), { act: "skip", reason: "limit", list: false });
    assert.deepEqual(s("app_update", { sentToday: LIMITS.perDay }), { act: "skip", reason: "limit", list: false });
    for (const wait of [{ inSession: true }, { later: true }, { now: atMinute(DAY, 22 * 60) }]) assert.equal(s("app_update", wait).act, "wait");
  });
  test("nothing during a session, and quiet hours hold everything but the patient's own time", () => {
    assert.equal(s("physio_message", { inSession: true }).act, "wait");
    assert.equal(s("service_offer", { ...offersOn, inSession: true }).act, "wait");
    const night = atMinute(DAY, 22 * 60);
    assert.deepEqual(s("physio_message", { now: night }), { act: "wait", until: atMinute(addDays(DAY, 1), 480) });
    assert.deepEqual(s("exercise_reminder", { now: atMinute(DAY, 360) }), { act: "send" });
    assert.deepEqual(s("service_offer", { ...offersOn, now: atMinute(DAY, 9 * 60) }), { act: "wait", until: atMinute(DAY, LIMITS.offersFrom) });
  });
  test("the daily limit holds back all but physio messages and visits", () => {
    const full = { sentToday: LIMITS.perDay };
    assert.equal(s("family_cheer", full).act, "skip");
    assert.equal(s("service_offer", { ...offersOn, ...full }).act, "skip");
    assert.equal(s("physio_message", full).act, "send");
    assert.equal(s("visit_reminder", full).act, "send");
  });
  test("the evening nudge fits between the reminder and the quiet hours, or is left out", () => {
    assert.equal(nudgeMinute(480, 1260), 1050);
    assert.equal(nudgeMinute(900, 1260), 1140);
    assert.equal(nudgeMinute(1140, 1260), null);
  });
  test("a notification only opens our own pages", () => {
    assert.ok(ownPage("/reports/abc-1"));
    for (const bad of ["https://x.test", "//x.test", "/\\x.test", "javascript:alert(1)", ""]) assert.ok(!ownPage(bad), bad);
  });
});

describe("choices and devices", () => {
  test("patients only", async () => {
    const spouse = (await signIn(SPOUSE)).cookie;
    for (const path of ["/me/notifications", "/me/notification-settings"]) {
      assert.equal((await call("GET", path, "")).status, 401);
      assert.equal((await call("GET", path, spouse)).status, 403);
    }
  });
  test("starting choices, and every change to a switch is kept with its date and wording", async () => {
    const s = await settings();
    assert.equal(s.care, true);
    assert.equal(s.offers, false);
    assert.equal(s.publicKey, process.env.KYNEX_PUSH_PUBLIC_KEY);
    assert.ok(!JSON.stringify(s).includes(process.env.KYNEX_PUSH_PRIVATE_KEY!));
    await call("PUT", "/me/notification-settings", cookie, { offers: true });
    await call("PUT", "/me/notification-settings", cookie, { quietStart: 1200 });
    await call("PUT", "/me/notification-settings", cookie, { offers: false });
    const { db } = await getDb();
    const log = await db.select().from(S.notificationChoices).where(eq(S.notificationChoices.userId, me.id));
    assert.deepEqual(log.map((l) => [l.purpose, l.granted]), [["offers", true], ["offers", false]]);
    assert.ok(log.every((l) => l.version));
    assert.equal((await call("PUT", "/me/notification-settings", cookie, { quietStart: 1440 })).status, 400);
  });
  test("someone under 18, or whose age is not known, cannot turn offers on", async () => {
    const { db } = await getDb();
    for (const dateOfBirth of [`${new Date().getFullYear() - 15}-01-01`, null]) {
      await db.update(S.users).set({ dateOfBirth }).where(eq(S.users.id, me.id));
      assert.equal((await settings()).offersAllowed, false);
      assert.equal((await call("PUT", "/me/notification-settings", cookie, { offers: true })).status, 403);
    }
  });
  test("other addresses are refused as a device", async () => {
    assert.equal((await call("POST", "/me/notification-devices", cookie, { ...device(), endpoint: "https://example.com/x" })).status, 400);
    assert.equal((await call("POST", "/me/notification-devices", cookie, { ...device(), auth: "zz" })).status, 400);
  });
  test("a shared phone follows whoever is signed in, and signing out forgets it", async () => {
    const other = await signIn(OTHER);
    await call("POST", "/me/notification-devices", other.cookie, device());
    assert.equal((await settings()).deviceSaved, false);
    assert.equal((await settings(other.cookie)).deviceSaved, true);
    await call("POST", "/auth/sign-out", other.cookie);
    const { db } = await getDb();
    assert.equal((await db.select().from(S.pushDevices)).length, 0);
  });
});

describe("when Home may ask, and which offer Care shows", () => {
  type Seen = { on: boolean; publicKey: string | null; ask: string; saidYes: boolean; inviteOffers: boolean; offer: { id: string; link: string } | null; offers: boolean; offersAllowed: boolean; reminderMinute: number | null; deviceSaved: boolean };
  const seen = async (as = cookie) => (await (await call("GET", "/me/notification-settings", as)).json()) as Seen;
  const put = async (body: unknown) => {
    const res = await call("PUT", "/me/notification-settings", cookie, body);
    assert.equal(res.status, 200);
    return (await res.json()) as Seen;
  };
  const forget = async () => assert.equal((await call("DELETE", "/me/notification-devices")).status, 204);
  const finishSession = async () => {
    const { db } = await getDb();
    await db.insert(S.sessions).values({ clinicId: me.clinicId, patientId: me.id, day: DAY, status: "completed" });
  };

  test("not before the first finished session; after Not now once more a week later, then never", async () => {
    await forget();
    assert.equal((await seen()).ask, "none", "still new: nothing finished yet");
    await finishSession();
    assert.equal((await seen()).ask, "first");
    assert.equal((await put({ ask: "not_now" })).ask, "none");
    at(11, 0, addDays(DAY, 6));
    assert.equal((await seen()).ask, "none");
    at(11, 1, addDays(DAY, 7));
    assert.equal((await seen()).ask, "first");
    assert.equal((await put({ ask: "not_now" })).ask, "none");
    at(11, 0, addDays(DAY, 60));
    assert.equal((await seen()).ask, "none", "two times is all");
  });
  test("a yes keeps the time, and this device is finished when its address is saved", async () => {
    await forget();
    await finishSession();
    const after = await put({ ask: "yes", reminderMinute: 480 });
    assert.deepEqual([after.ask, after.reminderMinute, after.saidYes], ["finish", 480, true]);
    await call("POST", "/me/notification-devices", cookie, device());
    assert.equal((await seen()).ask, "none");
  });
  test("a restart in the test app starts the asking again, and forgets the phone", async () => {
    await put({ ask: "yes", reminderMinute: 480 });
    await resetPatientJourney(me.id);
    const s = await seen();
    assert.deepEqual([s.saidYes, s.deviceSaved, s.reminderMinute], [false, false, null]);
  });
  test("offers: invited once, one card for those who say yes, hidden when they press Hide", async () => {
    const start = await seen();
    assert.deepEqual([start.inviteOffers, start.offer], [true, null]);
    const no = await put({ offers: false });
    assert.deepEqual([no.inviteOffers, no.offer], [false, null], "No, thanks takes the invitation away");
    assert.equal((await put({ offers: true })).offer, null, "no visit offered to someone who has not chosen a centre");
    const journey = async (way: "centre" | "app") => (await getDb()).db.update(S.users).set({ journey: way, centreId: way === "centre" ? "andheri" : null }).where(eq(S.users.id, me.id));
    await journey("app");
    assert.equal((await seen()).offer, null, "nor to someone who does everything at home");
    await journey("centre");
    const yes = await put({ offers: true });
    assert.equal(yes.offer?.id, "centre-visit");
    assert.equal((await put({ hideOffer: "centre-visit" })).offer, null);
    assert.equal((await put({ hideOffer: "centre-visit" })).offers, true, "hiding one offer does not turn offers off");
    assert.equal(offerFor([], false), null);
  });
  test("no invitation and no offer for a child, or in the week after extreme pain", async () => {
    const { db } = await getDb();
    await db.update(S.users).set({ journey: "centre", centreId: "andheri" }).where(eq(S.users.id, me.id));
    await db.insert(S.symptomReports).values({ clinicId: me.clinicId, patientId: me.id, pain: 10, source: "home", text: "test" });
    assert.equal((await seen()).inviteOffers, false);
    assert.equal((await put({ offers: true })).offer, null);
    await db.delete(S.symptomReports).where(eq(S.symptomReports.patientId, me.id));
    await db.update(S.users).set({ dateOfBirth: `${new Date().getFullYear() - 15}-01-01` }).where(eq(S.users.id, me.id));
    const child = await seen();
    assert.deepEqual([child.offersAllowed, child.inviteOffers, child.offer], [false, false, null]);
  });
  test("the age given in the sign-up counts when there is no date of birth", async () => {
    const { db } = await getDb();
    await db.update(S.users).set({ dateOfBirth: null }).where(eq(S.users.id, me.id));
    assert.equal((await seen()).offersAllowed, false);
    await db.insert(S.questionnaireAnswers).values({ clinicId: me.clinicId, userId: me.id, questionId: "1.3", setVersion: 1, value: 52 });
    assert.equal((await seen()).offersAllowed, true);
  });
  test("messages follow the language the app is set to", async () => {
    await add("physio_message", "hi1");
    await put({ language: "hi" });
    assert.equal((await list()).items[0]!.title, "आपके फ़िज़ियो का मैसेज आया है");
  });
  test("switched off on the server: the app is told so, asks nothing and shows no offer", async () => {
    await forget();
    await finishSession();
    process.env.KYNEX_PUSH = "";
    try {
      const s = await seen();
      assert.deepEqual([s.on, s.publicKey, s.ask, s.inviteOffers, s.offer], [false, null, "none", false, null]);
    } finally {
      process.env.KYNEX_PUSH = "on";
    }
  });
});

describe("sending", () => {
  test("a physio's message reaches the phone with neutral words, and the app's list has the full ones", async () => {
    await add("physio_message", "m1", { link: "/reports/1" });
    assert.equal(await add("physio_message", "m1"), false, "never queued twice");
    assert.deepEqual(await sendDue(), { sent: 1, skipped: 0, waiting: 0, failed: 0, more: false });
    assert.equal(inbox.length, 1);
    assert.equal(inbox[0]!.message.title, "You have a new message");
    assert.equal(inbox[0]!.message.count, 1);
    assert.equal(inbox[0]!.headers["content-encoding"], "aes128gcm");
    assert.match(inbox[0]!.headers.authorization!, /^vapid t=/);
    const l = await list();
    assert.equal(l.unread, 1);
    assert.equal(l.items[0]!.title, "Your physio wrote to you");
    await sendDue();
    assert.equal(inbox.length, 1, "never sent twice");
  });
  test("in the patient's language", async () => {
    const { db } = await getDb();
    await db.update(S.users).set({ language: "hi" }).where(eq(S.users.id, me.id));
    await add("physio_message", "m1");
    await sendDue();
    assert.equal(inbox[0]!.message.title, "आपके लिए नया मैसेज है");
    assert.equal((await list()).items[0]!.title, "आपके फ़िज़ियो का मैसेज आया है");
  });
  test("reading some, then all; and nobody else's", async () => {
    await add("physio_message", "m1");
    await add("report_ready", "r1");
    const other = await signIn(OTHER);
    const [first] = (await list()).items;
    await call("POST", "/me/notifications/read", other.cookie, { ids: [first!.id] });
    assert.equal((await list()).unread, 2);
    await call("POST", "/me/notifications/read", cookie, { ids: [first!.id] });
    assert.equal((await list()).unread, 1);
    await call("POST", "/me/notifications/read", cookie, {});
    assert.equal((await list()).unread, 0);
    assert.equal((await list(other.cookie)).items.length, 0);
  });
  test("at night it waits until morning, then goes; the app's list has it at once", async () => {
    at(22);
    await add("physio_message", "m1");
    assert.equal((await sendDue()).waiting, 1);
    assert.equal((await list()).unread, 1);
    assert.equal(inbox.length, 0);
    at(8, 1, addDays(DAY, 1));
    assert.equal((await sendDue()).sent, 1);
  });
  test("three in a day, then only what someone is waiting for", async () => {
    for (let i = 0; i < 5; i += 1) await add("report_ready", `r${i}`);
    assert.equal((await sendDue()).sent, LIMITS.perDay);
    await add("physio_message", "m1");
    assert.equal((await sendDue()).sent, 1);
    assert.equal((await list()).unread, 6, "all of them are in the app");
  });
  test("offers: off by default, one a week when on, and turning them off stops what was waiting", async () => {
    const offer = { clinicId: me.clinicId, kind: "service_offer" as const, params: { title: "Free posture check", titleHi: "फ़्री चेक" }, link: "/care" };
    assert.equal(await queueOffer({ ...offer, key: "o0" }), 0);
    await add("service_offer", "direct", { params: offer.params });
    await sendDue();
    assert.equal((await rowOf("direct"))!.reason, "offers_off");
    assert.equal((await list()).items.length, 0);

    await call("PUT", "/me/notification-settings", cookie, { offers: true });
    assert.equal(await queueOffer({ ...offer, key: "o1" }), 1);
    assert.equal(await queueOffer({ ...offer, key: "o2" }), 1);
    const r = await sendDue();
    assert.deepEqual([r.sent, r.skipped], [1, 1]);
    assert.equal(inbox[0]!.message.title, "An offer from Kynex");

    await queueOffer({ ...offer, key: "o3", sendAfter: new Date(clock.now().getTime() + 60_000) });
    await call("PUT", "/me/notification-settings", cookie, { offers: false });
    at(12, 0, addDays(DAY, 8));
    await sendDue();
    assert.notEqual((await rowOf("o3"))!.status, "sent");
    assert.equal(inbox.length, 1);
  });
  test("no offer in the week after a report of extreme pain", async () => {
    await call("PUT", "/me/notification-settings", cookie, { offers: true });
    const { db } = await getDb();
    await db.insert(S.symptomReports).values({ clinicId: me.clinicId, patientId: me.id, source: "home", pain: 10, createdAt: clock.now() });
    await add("service_offer", "o1", { params: { title: "x", titleHi: "x" } });
    await sendDue();
    assert.equal((await rowOf("o1"))!.reason, "recent_safety");
  });
  test("nothing arrives while a session is going on", async () => {
    const { db } = await getDb();
    await db.insert(S.sessions).values({ clinicId: me.clinicId, patientId: me.id, day: DAY, startedAt: new Date(clock.now().getTime() - 60_000) });
    await add("physio_message", "m1");
    assert.equal((await sendDue()).waiting, 1);
    await db.update(S.sessions).set({ status: "completed" }).where(eq(S.sessions.patientId, me.id));
    at(11, 16);
    assert.equal((await sendDue()).sent, 1);
  });
  test("a phone that is gone is forgotten; a push service that is down is tried again, then given up", async () => {
    answer = 503;
    await add("physio_message", "m1");
    for (const minute of [0, 1, 6, 21]) {
      at(11, minute);
      await sendDue();
    }
    assert.equal((await rowOf("m1"))!.status, "failed");
    answer = 410;
    await add("physio_message", "m2");
    await sendDue();
    assert.equal((await rowOf("m2"))!.reason, "device_gone");
    assert.equal((await settings()).deviceSaved, false);
  });
  test("without keys nothing leaves the server, and the app's list still works", async () => {
    await add("physio_message", "m1");
    await sendDue(null);
    assert.equal(inbox.length, 0);
    assert.equal((await rowOf("m1"))!.reason, "push_not_set_up");
    assert.equal((await list()).unread, 1);
  });
  test("two servers at once send it once", async () => {
    await add("physio_message", "m1");
    await Promise.all([sendDue(), sendDue()]);
    assert.equal(inbox.length, 1);
  });
  test("a test goes to the patient's own phone", async () => {
    assert.deepEqual(await (await call("POST", "/me/notifications/test")).json(), { outcome: "sent" });
    assert.equal(inbox[0]!.message.title, "Notifications are on");
    await call("DELETE", "/me/notification-devices");
    assert.deepEqual(await (await call("POST", "/me/notifications/test")).json(), { outcome: "no_device" });
  });
});

describe("finding what to say", () => {
  async function plan(reminderMinute: number) {
    const { db } = await getDb();
    at(6);
    await call("PUT", "/me/notification-settings", cookie, { reminderMinute });
    const [p] = await db.insert(S.prescriptions).values({ clinicId: me.clinicId, patientId: me.id, startDate: addDays(DAY, -1) }).returning();
    const [ex] = await db.select({ id: S.exercises.id }).from(S.exercises).limit(1);
    await db.insert(S.prescriptionItems).values({ prescriptionId: p!.id, exerciseId: ex!.id, sort: 0, sets: 1, reps: 10, restSeconds: 10, weekdays: [0, 1, 2, 3, 4, 5, 6] });
  }
  const run = async () => (await planNotifications(), sendDue());

  test("the reminder comes at the patient's own time, once, and the evening nudge only if nothing was done", async () => {
    await plan(8 * 60);
    at(7, 59);
    await run();
    assert.equal(inbox.length, 0);
    for (const m of [0, 1, 30]) {
      at(8, m);
      await run();
    }
    assert.deepEqual(inbox.map((i) => i.message.title), ["Your session is ready"]);
    at(17, 31);
    await run();
    assert.deepEqual(inbox.map((i) => i.message.title), ["Your session is ready", "There is still time today"]);
    assert.equal((await list()).items.length, 0, "nudges don't pile up in the list");
  });
  test("no nudge once today's session is done, and at most two in a week", async () => {
    await plan(8 * 60);
    const { db } = await getDb();
    await db.insert(S.sessions).values({ clinicId: me.clinicId, patientId: me.id, day: DAY, status: "completed", startedAt: atMinute(DAY, 540) });
    at(17, 31);
    await run();
    assert.equal(inbox.length, 0);
    for (const d of [1, 2, 3]) {
      at(17, 31, addDays(DAY, d));
      await run();
    }
    assert.equal(inbox.length, LIMITS.missedPerWeek);
  });
  test("physio's note, a review without one, and a cheer from the family", async () => {
    const { db } = await getDb();
    const done = { clinicId: me.clinicId, patientId: me.id, day: DAY, status: "completed" as const, reviewedAt: clock.now() };
    await db.insert(S.sessions).values([{ ...done, reviewNote: "Go gently" }, { ...done, reviewNote: "" }]);
    const spouse = (await signIn(SPOUSE)).cookie;
    const patientSays = (access: boolean) =>
      db.update(S.familyLinks).set({ access, permMessages: access }).where(and(eq(S.familyLinks.patientId, me.id), eq(S.familyLinks.mobile, SPOUSE)));
    await patientSays(true);
    const [link] = await db.select().from(S.familyLinks).where(and(eq(S.familyLinks.patientId, me.id), eq(S.familyLinks.mobile, SPOUSE)));
    assert.equal((await call("POST", `/family/following/${link!.id}/cheer`, spouse, { text: "Proud of you" })).status, 200);
    await run();
    await run();
    assert.deepEqual((await list()).items.map((i) => i.kind).sort(), ["family_cheer", "physio_message", "report_ready"]);
    assert.equal(inbox.length, 3);
    assert.ok(!JSON.stringify(inbox.map((i) => i.message)).includes("Go gently"));

    assert.equal((await call("POST", `/family/following/${link!.id}/cheer`, spouse, { text: "Well done today" })).status, 200);
    await patientSays(false);
    await run();
    assert.equal(inbox.length, 3, "nothing from someone whose access was taken away");
  });
  test("a product their physio suggested: only with offers on, neutral on the phone, and not once it is taken back", async () => {
    const { db } = await getDb();
    const [product] = await db.select().from(S.shopProducts).where(eq(S.shopProducts.active, true)).limit(1);
    const suggest = async () => {
      await db.delete(S.productSuggestions).where(eq(S.productSuggestions.patientId, me.id));
      const [row] = await db.insert(S.productSuggestions).values({ clinicId: me.clinicId, patientId: me.id, productId: product!.id, createdAt: clock.now() }).returning();
      return row!.id;
    };
    await suggest();
    await run();
    assert.equal(inbox.length, 0, "offers are off");
    await call("PUT", "/me/notification-settings", cookie, { offers: true });
    const back = await suggest();
    await planNotifications();
    await db.update(S.productSuggestions).set({ status: "withdrawn" }).where(eq(S.productSuggestions.id, back));
    await sendDue();
    assert.equal(inbox.length, 0, "the physio took it back");
    await suggest();
    await run();
    assert.equal(inbox.length, 1);
    assert.ok(!JSON.stringify(inbox[0]!.message).includes(product!.name));
    const item = (await list()).items[0]!;
    assert.deepEqual([item.kind, item.link], ["product_suggested", "/reports"]);
    assert.ok(item.body.startsWith(product!.name));
  });
  test("a visit at a QI Spine centre is remembered too, and the visit offer goes once it is booked", async () => {
    const { db } = await getDb();
    const [type] = await db.select({ id: S.visitTypes.id }).from(S.visitTypes).limit(1);
    const tomorrow = addDays(DAY, 1);
    await db.update(S.users).set({ journey: "centre", centreId: "andheri" }).where(eq(S.users.id, me.id));
    assert.equal(await wantsCentre(me.id), true);
    await db.insert(S.appointments).values({ clinicId: me.clinicId, patientId: me.id, centreId: "andheri", visitTypeId: type!.id, test: true, startsAt: atMinute(tomorrow, 11 * 60), endsAt: atMinute(tomorrow, 11 * 60 + 30) });
    assert.equal(await wantsCentre(me.id), false);
    at(18, 1);
    await run();
    assert.equal(inbox[0]!.message.body, "Tomorrow, 11:00 am. Open Kynex for details.");
    at(9, 1, tomorrow);
    await run();
    assert.equal(inbox.length, 2);
  });
  test("a visit: the evening before and two hours before; a cancelled one says nothing", async () => {
    const { db } = await getDb();
    const [doctor] = await db.select({ id: S.users.id }).from(S.users).where(eq(S.users.role, "clinician"));
    const [type] = await db.select({ id: S.visitTypes.id }).from(S.visitTypes).limit(1);
    const tomorrow = addDays(DAY, 1);
    const visit = (h: number) => ({ clinicId: me.clinicId, clinicianId: doctor!.id, patientId: me.id, visitTypeId: type!.id, startsAt: atMinute(tomorrow, h * 60), endsAt: atMinute(tomorrow, h * 60 + 30) });
    const [v] = await db.insert(S.appointments).values(visit(15)).returning();
    at(17);
    await run();
    assert.equal(inbox.length, 0);
    at(18, 1);
    await run();
    assert.equal(inbox[0]!.message.body, "Tomorrow, 3:00 pm. Open Kynex for details.");
    at(13, 1, tomorrow);
    await run();
    assert.equal(inbox[1]!.message.body, "Today, 3:00 pm. Open Kynex for details.");

    const [v2] = await db.insert(S.appointments).values(visit(20)).returning();
    at(18, 1, tomorrow);
    await planNotifications();
    await db.update(S.appointments).set({ status: "cancelled" }).where(eq(S.appointments.id, v2!.id));
    await sendDue();
    assert.equal(inbox.length, 2);
    assert.equal((await list()).items.length, 2, "and it is gone from the list");
    await db.delete(S.appointments).where(eq(S.appointments.id, v!.id));
  });
  test("the scheduled job needs its key", async () => {
    assert.equal((await call("POST", "/notifications/run", "")).status, 404);
    assert.equal((await call("POST", "/notifications/run", "", undefined, { "x-kynex-run-key": "wrong" })).status, 404);
    assert.equal((await call("POST", "/notifications/run", cookie)).status, 404);
    const res = await call("POST", "/notifications/run", "", undefined, { "x-kynex-run-key": process.env.KYNEX_NOTIFY_RUN_KEY! });
    assert.equal(res.status, 200);
  });
  test("the Replit job itself, against this server", async () => {
    const file = new URL("../../../replit-reminder-job/index.mjs", import.meta.url).href;
    const { run: job } = (await import(file)) as { run: (env: Record<string, string>) => Promise<{ ok: boolean; line: string }> };
    const env = { KYNEX_APP_URL: base, KYNEX_NOTIFY_RUN_KEY: process.env.KYNEX_NOTIFY_RUN_KEY! };
    await plan(8 * 60);
    at(8, 2);
    assert.match((await job(env)).line, /^OK: sent 1, /);
    assert.equal(inbox.length, 1);
    assert.equal((await job({ ...env, KYNEX_NOTIFY_RUN_KEY: "x".repeat(64) })).ok, false);
  });
});
