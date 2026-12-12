import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, describe, test } from "node:test";

// The test app as testers use it (D-094): any mobile number, code 123456, starter exercises, restart.
delete process.env.DATABASE_URL;
delete process.env.KYNEX_OPEN_TESTING;
delete process.env.SMS_PROVIDER;
process.env.LOCAL_DB_DIR = "memory://";
process.env.DEMO_PASSWORD = "test-password-123";
process.env.TEST_SIGN_IN_CODE = "482915"; // ignored in open testing: the page says 123456
process.env.SIGN_IN_LIMIT = "1000"; // the last test switches open testing off after many sign-ins

const { createApp } = await import("../src/app.ts");
const { prepareDatabase } = await import("../src/setup.ts");
const { STARTER_EXERCISES } = await import("../src/care/starter.ts");
const { getDb, schema } = await import("@kynex/db");
const { eq } = await import("drizzle-orm");
const { GetMeResponse, GetTodayResponse } = await import("@kynex/api-zod");
const { EXERCISES, VIDEO_EXERCISES } = await import("@kynex/motion");

const ANYONE = "+919812345678";
let base = "";
let close: () => void = () => {};
before(async () => {
  await prepareDatabase();
  const server = createApp().listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  close = () => server.close();
});
after(() => close());

const call = (method: string, path: string, cookie?: string, body?: unknown) =>
  fetch(`${base}/api${path}`, {
    method,
    headers: { ...(body !== undefined ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
async function signIn(mobile: string, code = "123456") {
  assert.equal((await call("POST", "/auth/code", undefined, { mobile })).status, 202);
  const res = await call("POST", "/auth/code/verify", undefined, { mobile, code });
  return { res, cookie: (res.headers.get("set-cookie") ?? "").split(";")[0] ?? "" };
}
const today = async (cookie: string) => GetTodayResponse.parse(await (await call("GET", "/me/today", cookie)).json());
const me = async (cookie: string) => GetMeResponse.parse(await (await call("GET", "/auth/me", cookie)).json());

const result = (itemId: string | null, exerciseSlug: string) => ({
  itemId, exerciseSlug, mode: "manual", status: "done", setsDone: 1, repsFull: 10, repsPartial: 0, holdsDone: 0, best: null, quality: null,
  feeling: null, reps: [], holds: [], faultCounts: {}, visibleRatio: null, videoOnPhone: false, durationSeconds: 30, track: null,
});

describe("open testing", () => {
  test("any mobile number signs in with 123456, again and again without waiting", async () => {
    for (let i = 0; i < 8; i++) assert.equal((await signIn(ANYONE)).res.status, 200);
    assert.equal((await signIn(ANYONE, "482915")).res.status, 401);
    const { cookie } = await signIn(ANYONE);
    const who = await me(cookie);
    assert.equal(who.testAccount, true);
    assert.equal(who.physioName, "Doctor One");
    assert.equal(who.assessmentDoneAt, null);
  });

  test("everyone starts with the ten exercises in order, 1 set of 10, 10 s rest, every day", async () => {
    const { cookie } = await signIn(ANYONE);
    const t = await today(cookie);
    assert.deepEqual(t.plan!.items.map((i) => i.exercise.slug), STARTER_EXERCISES);
    assert.equal(t.plan!.items.length, 10);
    for (const i of t.plan!.items) {
      assert.equal(i.sets, 1);
      assert.equal(i.reps ?? i.holdSeconds, 10);
      assert.equal(i.restSeconds, 10);
      assert.equal(i.today, true);
    }
  });

  test("every exercise in the library is 1 set of 10 with 10 s rest", () => {
    for (const e of [...EXERCISES, ...VIDEO_EXERCISES]) {
      assert.deepEqual([e.dose.sets, e.dose.reps ?? e.dose.holdSeconds, e.dose.restSeconds], [1, 10, 10], e.id);
    }
  });

  test("a plan the physio made is left alone", async () => {
    const { cookie } = await signIn("+919812345679");
    const id = (await me(cookie)).id;
    const staff = await call("POST", "/auth/sign-in", undefined, { email: "clinician1@kynex.test", password: "test-password-123" });
    const doctor = (staff.headers.get("set-cookie") ?? "").split(";")[0]!;
    const item = { exerciseSlug: "squat", sets: 2, reps: 5, holdSeconds: null, restSeconds: 30, weekdays: [0, 1, 2, 3, 4, 5, 6], timesPerDay: 1, side: "both", note: "" };
    assert.equal((await call("PUT", `/patients/${id}/plan`, doctor, { startDate: "2026-12-01", endDate: null, note: "", items: [item] })).status, 200);
    const again = await signIn("+919812345679");
    assert.deepEqual((await today(again.cookie)).plan!.items.map((i) => [i.exercise.slug, i.sets, i.reps]), [["squat", 2, 5]]);
  });

  test("trying one other exercise does not count as today's session; the ten do", async () => {
    const { cookie } = await signIn("+919812345680");
    const start = async () => ((await (await call("POST", "/sessions", cookie, { pain: 2, redFlags: [] })).json()) as { id: string }).id;
    const finish = (id: string) => call("POST", `/sessions/${id}/finish`, cookie, { painAfter: 1, status: "completed", comment: null });
    const tried = await start();
    assert.equal((await call("POST", `/sessions/${tried}/exercises`, cookie, result(null, "wall-push-ups"))).status, 200);
    assert.equal((await finish(tried)).status, 200);
    assert.equal((await today(cookie)).sessionsDoneToday, 0);
    const real = await start();
    const item = (await today(cookie)).plan!.items[0]!;
    assert.equal((await call("POST", `/sessions/${real}/exercises`, cookie, result(item.id, "squat"))).status, 200);
    assert.equal((await finish(real)).status, 200);
    assert.equal((await today(cookie)).sessionsDoneToday, 1);
  });

  test("restart wipes everything under the number and gives the exercises again", async () => {
    const mobile = "+919812345680";
    const { cookie } = await signIn(mobile);
    const id = (await me(cookie)).id;
    const { db } = await getDb();
    assert.equal((await call("POST", "/me/consent", cookie, { terms: true, healthDetails: true, improveKynex: true })).status, 200);
    assert.equal((await call("PUT", "/me/profile", cookie, { displayName: "Asha Verma", dateOfBirth: "1958-04-12", gender: "female", city: "Pune", language: "en" })).status, 200);
    await db.insert(schema.questionnaireAnswers).values({ clinicId: (await me(cookie)).clinic.id, userId: id, questionId: "Q1", setVersion: 1, value: "yes" });
    await db.update(schema.users).set({ questionnaireDoneAt: new Date() }).where(eq(schema.users.id, id));
    assert.ok((await me(cookie)).assessmentDoneAt);

    // Signing in again keeps the answers.
    const back = await signIn(mobile);
    assert.ok((await me(back.cookie)).assessmentDoneAt);

    const res = await call("POST", "/me/start-again", back.cookie);
    assert.equal(res.status, 200);
    const after = GetMeResponse.parse(await res.json());
    assert.deepEqual([after.displayName, after.dateOfBirth, after.gender, after.city, after.assessmentDoneAt], ["Patient", null, null, null, null]);
    assert.deepEqual(after.onboarding, { consented: false, profileDone: false, questionnaireNeeded: true, planPromptHidden: false });
    for (const [name, rows] of Object.entries({
      answers: await db.select().from(schema.questionnaireAnswers).where(eq(schema.questionnaireAnswers.userId, id)),
      sessions: await db.select().from(schema.sessions).where(eq(schema.sessions.patientId, id)),
    })) assert.equal(rows.length, 0, name);
    const t = await today(back.cookie);
    assert.equal(t.plan!.items.length, 10);
    assert.equal(t.sessionsDoneToday, 0);
  });

  test("switched off, a live number never gets the fixed code or the exercises", async () => {
    process.env.KYNEX_OPEN_TESTING = "off";
    try {
      const { res } = await signIn("+919812345699");
      assert.equal(res.status, 401);
    } finally {
      delete process.env.KYNEX_OPEN_TESTING;
    }
    process.env.SMS_PROVIDER = "some-provider";
    try {
      assert.equal((await call("POST", "/auth/code", undefined, { mobile: "+919812345698" })).status, 503);
    } finally {
      delete process.env.SMS_PROVIDER;
    }
  });
});
