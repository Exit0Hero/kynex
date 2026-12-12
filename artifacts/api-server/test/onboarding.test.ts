import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, describe, test } from "node:test";

// A throwaway in-memory database. Signup uses test numbers, so no SMS is involved.
delete process.env.DATABASE_URL;
process.env.LOCAL_DB_DIR = "memory://";
process.env.DEMO_PASSWORD = "test-password-123";
process.env.TEST_SIGN_IN_CODE = "482915";
process.env.KYNEX_OPEN_TESTING = "off"; // open testing has its own tests: open-testing.test.ts
process.env.TEST_MOBILE_NUMBERS = "+919999900088";
process.env.SIGN_IN_LIMIT = "1000";

const { createApp } = await import("../src/app.ts");
const { prepareDatabase } = await import("../src/setup.ts");
const { getDb, schema } = await import("@kynex/db");
const { eq } = await import("drizzle-orm");
const { GetMeResponse } = await import("@kynex/api-zod");

const NEW_PATIENT = "+919999900088";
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

async function signInAs(mobile: string) {
  const { db } = await getDb();
  await db.delete(schema.signInCodes).where(eq(schema.signInCodes.mobile, mobile));
  await call("POST", "/auth/code", undefined, { mobile });
  const res = await call("POST", "/auth/code/verify", undefined, { mobile, code: "482915" });
  return (res.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
}

async function staffCookie(email: string) {
  const res = await call("POST", "/auth/sign-in", undefined, { email, password: "test-password-123" });
  return (res.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
}

const THREE_TICKS = { terms: true, healthDetails: true, improveKynex: true };
const PROFILE = { displayName: "Asha Verma", dateOfBirth: "1958-04-12", gender: "female", city: "Pune", language: "hi" };

describe("signup journey: consent and profile", () => {
  test("a new patient starts with nothing done", async () => {
    const cookie = await signInAs(NEW_PATIENT);
    const me = GetMeResponse.parse(await (await call("GET", "/auth/me", cookie)).json());
    assert.deepEqual(me.onboarding, { consented: false, profileDone: false, questionnaireNeeded: true, planPromptHidden: false });
    assert.equal(me.language, "en");
    assert.equal(me.dateOfBirth, null);
  });

  test("consent needs all three ticks", async () => {
    const cookie = await signInAs(NEW_PATIENT);
    assert.equal((await call("POST", "/me/consent", cookie, { terms: true, healthDetails: true, improveKynex: false })).status, 400);
    assert.equal((await call("POST", "/me/consent", cookie, { terms: true })).status, 400);
    const me = GetMeResponse.parse(await (await call("GET", "/auth/me", cookie)).json());
    assert.equal(me.onboarding.consented, false);
  });

  test("all three ticks are recorded, and ticking again is harmless", async () => {
    const cookie = await signInAs(NEW_PATIENT);
    const first = await call("POST", "/me/consent", cookie, THREE_TICKS);
    assert.equal(first.status, 200);
    assert.equal(GetMeResponse.parse(await first.json()).onboarding.consented, true);
    assert.equal((await call("POST", "/me/consent", cookie, THREE_TICKS)).status, 200);
  });

  test("the profile saves name, birthday, gender, city and language", async () => {
    const cookie = await signInAs(NEW_PATIENT);
    const res = await call("PUT", "/me/profile", cookie, PROFILE);
    assert.equal(res.status, 200);
    const me = GetMeResponse.parse(await res.json());
    assert.equal(me.displayName, "Asha Verma");
    assert.equal(me.dateOfBirth, "1958-04-12");
    assert.equal(me.gender, "female");
    assert.equal(me.city, "Pune");
    assert.equal(me.language, "hi");
    assert.equal(me.onboarding.profileDone, true);
  });

  test("the profile refuses under 18, future dates and dates that don't exist", async () => {
    const cookie = await signInAs(NEW_PATIENT);
    const today = new Date();
    const tooYoung = `${today.getUTCFullYear() - 10}-01-01`;
    const future = `${today.getUTCFullYear() + 1}-01-01`;
    assert.equal((await call("PUT", "/me/profile", cookie, { ...PROFILE, dateOfBirth: tooYoung })).status, 400);
    assert.equal((await call("PUT", "/me/profile", cookie, { ...PROFILE, dateOfBirth: future })).status, 400);
    assert.equal((await call("PUT", "/me/profile", cookie, { ...PROFILE, dateOfBirth: "1990-02-30" })).status, 400);
  });

  test("language and gender must be one of the offered choices", async () => {
    const cookie = await signInAs(NEW_PATIENT);
    assert.equal((await call("PUT", "/me/profile", cookie, { ...PROFILE, language: "fr" })).status, 400);
    assert.equal((await call("PUT", "/me/profile", cookie, { ...PROFILE, gender: "unknown" })).status, 400);
  });

  test("\"Remind me later\" hides the dashboard sheet, and it comes back after a day", async () => {
    const cookie = await signInAs(NEW_PATIENT);
    const res = await call("POST", "/me/plan-prompt/dismiss", cookie);
    assert.equal(res.status, 200);
    assert.equal(GetMeResponse.parse(await res.json()).onboarding.planPromptHidden, true);
    const { db } = await getDb();
    await db.update(schema.users).set({ planPromptDismissedAt: new Date(Date.now() - 25 * 3600_000) }).where(eq(schema.users.mobile, NEW_PATIENT));
    const later = GetMeResponse.parse(await (await call("GET", "/auth/me", cookie)).json());
    assert.equal(later.onboarding.planPromptHidden, false);
  });

  test("signed-out visitors can't save either step", async () => {
    assert.equal((await call("POST", "/me/consent", undefined, THREE_TICKS)).status, 401);
    assert.equal((await call("PUT", "/me/profile", undefined, PROFILE)).status, 401);
  });

  test("staff don't go through signup and can't use these steps", async () => {
    const admin = await staffCookie("admin@kynex.test");
    const me = GetMeResponse.parse(await (await call("GET", "/auth/me", admin)).json());
    assert.deepEqual(me.onboarding, { consented: true, profileDone: true, questionnaireNeeded: false, planPromptHidden: false });
    assert.equal((await call("POST", "/me/consent", admin, THREE_TICKS)).status, 403);
    assert.equal((await call("PUT", "/me/profile", admin, PROFILE)).status, 403);
  });
  test("a ready-made test account can start the journey again; other patients can't", async () => {
    const other = await signInAs(NEW_PATIENT);
    const otherMe = GetMeResponse.parse(await (await call("GET", "/auth/me", other)).json());
    assert.equal(otherMe.testAccount, false);
    assert.equal((await call("POST", "/me/start-again", other)).status, 403);

    const demo = await signInAs("+919999900011");
    assert.equal((await call("POST", "/me/consent", demo, THREE_TICKS)).status, 200);
    assert.equal((await call("PUT", "/me/profile", demo, PROFILE)).status, 200);
    const res = await call("POST", "/me/start-again", demo);
    assert.equal(res.status, 200);
    const me = GetMeResponse.parse(await res.json());
    assert.equal(me.testAccount, true);
    assert.deepEqual(me.onboarding, { consented: false, profileDone: false, questionnaireNeeded: true, planPromptHidden: false });
  });
});
