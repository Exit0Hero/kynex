import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, describe, test } from "node:test";

// A throwaway in-memory database with the real tables and test accounts.
delete process.env.DATABASE_URL;
process.env.LOCAL_DB_DIR = "memory://";
const PASSWORD = "test-password-123";
process.env.DEMO_PASSWORD = PASSWORD;
const TEST_CODE = "482915";
process.env.TEST_SIGN_IN_CODE = TEST_CODE;
process.env.KYNEX_OPEN_TESTING = "off"; // open testing has its own tests: open-testing.test.ts
process.env.TEST_MOBILE_NUMBERS = "+919999900077";
process.env.SIGN_IN_LIMIT = "1000"; // the suite signs in many times in a few seconds

const { createApp } = await import("../src/app.ts");
const { prepareDatabase } = await import("../src/setup.ts");
const { getDb, schema } = await import("@kynex/db");
const { eq } = await import("drizzle-orm");
const { GetMeResponse, ListUsersResponse } = await import("@kynex/api-zod");

const PATIENT1 = "+919999900001";
const PATIENT2 = "+919999900002";

let base = "";
let close: () => void = () => {};

before(async () => {
  await prepareDatabase();
  await prepareDatabase(); // running twice (every restart) must be harmless
  const server = createApp().listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  close = () => server.close();
});
after(() => close());

function post(path: string, body?: unknown, cookie?: string, extra: Record<string, string> = {}) {
  return fetch(`${base}/api${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}), ...extra },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
const get = (path: string, cookie?: string) => fetch(`${base}/api${path}`, { headers: cookie ? { cookie } : {} });

/** Staff sign in with email and password. */
async function signIn(email: string, password = PASSWORD) {
  const res = await post("/auth/sign-in", { email, password });
  const setCookie = res.headers.get("set-cookie") ?? "";
  return { res, cookie: setCookie.split(";")[0] ?? "", setCookie };
}

/**
 * Patients sign in with a mobile code. The 30-second wait between codes would slow the tests,
 * so each test clears that number's old codes first (the same thing a fresh start would do).
 */
async function patientSignIn(mobile: string) {
  const { db } = await getDb();
  await db.delete(schema.signInCodes).where(eq(schema.signInCodes.mobile, mobile));
  const asked = await post("/auth/code", { mobile });
  assert.equal(asked.status, 202, "a code should be sent");
  const res = await post("/auth/code/verify", { mobile, code: TEST_CODE });
  const setCookie = res.headers.get("set-cookie") ?? "";
  return { res, cookie: setCookie.split(";")[0] ?? "", setCookie };
}

describe("staff sign-in with email", () => {
  test("right password signs in and sets a protected cookie", async () => {
    const { res, cookie, setCookie } = await signIn("Admin@Kynex.test "); // case and spaces don't matter
    assert.equal(res.status, 200);
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /SameSite=Lax/i);
    const me = GetMeResponse.parse(await (await get("/auth/me", cookie)).json());
    assert.equal(me.role, "admin");
    assert.equal(me.clinic.name, "QI Spine");
  });

  test("patients can't use a password at all", async () => {
    const res = await post("/auth/sign-in", { email: "patient1@kynex.test", password: PASSWORD });
    assert.equal(res.status, 401);
  });

  test("wrong password and unknown email get the same answer", async () => {
    const wrong = await post("/auth/sign-in", { email: "admin@kynex.test", password: "nope" });
    const unknown = await post("/auth/sign-in", { email: "nobody@kynex.test", password: "nope" });
    assert.equal(wrong.status, 401);
    assert.equal(unknown.status, 401);
    assert.deepEqual(await wrong.json(), await unknown.json());
  });

  test("missing fields are rejected", async () => {
    assert.equal((await post("/auth/sign-in", { email: "admin@kynex.test" })).status, 400);
  });

  test("not signed in: me is 401", async () => {
    assert.equal((await get("/auth/me")).status, 401);
    assert.equal((await get("/auth/me", "kynex_session=made-up")).status, 401);
  });

  test("5 wrong passwords lock the account, even against the right password", async () => {
    for (let i = 1; i <= 4; i++) {
      assert.equal((await post("/auth/sign-in", { email: "clinician1@kynex.test", password: "wrong" })).status, 401);
    }
    const fifth = await post("/auth/sign-in", { email: "clinician1@kynex.test", password: "wrong" });
    assert.equal(fifth.status, 423);
    const body = (await fifth.json()) as { lockedUntil: string };
    assert.ok(new Date(body.lockedUntil) > new Date());
    assert.equal((await signIn("clinician1@kynex.test")).res.status, 423);
  });

  test("a sign-in from another website is blocked", async () => {
    const res = await post("/auth/sign-in", { email: "admin@kynex.test", password: PASSWORD }, undefined, {
      origin: "https://evil.example",
      "sec-fetch-site": "cross-site",
    });
    assert.equal(res.status, 403);
  });
});

describe("patient sign-in with a mobile code", () => {
  test("a test number gets a code and signs the patient in", async () => {
    const { res, cookie, setCookie } = await patientSignIn(PATIENT1);
    assert.equal(res.status, 200);
    assert.match(setCookie, /HttpOnly/i);
    const me = GetMeResponse.parse(await (await get("/auth/me", cookie)).json());
    assert.equal(me.role, "patient");
    assert.equal(me.mobile, PATIENT1);
    assert.equal(me.displayName, "Patient One");
  });

  test("a new number creates a patient account the first time it signs in", async () => {
    const newNumber = "+919999900077";
    const { db } = await getDb();
    await db.delete(schema.users).where(eq(schema.users.mobile, newNumber));
    const { res, cookie } = await patientSignIn(newNumber);
    assert.equal(res.status, 200);
    const me = GetMeResponse.parse(await (await get("/auth/me", cookie)).json());
    assert.equal(me.role, "patient");
    assert.equal(me.displayName, "Patient");
    assert.equal(me.mobile, newNumber);
    await db.delete(schema.users).where(eq(schema.users.mobile, newNumber)); // leave the test database as it was
  });

  test("a code can be used only once", async () => {
    const { db } = await getDb();
    await db.delete(schema.signInCodes).where(eq(schema.signInCodes.mobile, PATIENT2));
    assert.equal((await post("/auth/code", { mobile: PATIENT2 })).status, 202);
    assert.equal((await post("/auth/code/verify", { mobile: PATIENT2, code: TEST_CODE })).status, 200);
    assert.equal((await post("/auth/code/verify", { mobile: PATIENT2, code: TEST_CODE })).status, 401);
  });

  test("a wrong code gets the same answer as an expired one", async () => {
    const { db } = await getDb();
    await db.delete(schema.signInCodes).where(eq(schema.signInCodes.mobile, PATIENT2));
    await post("/auth/code", { mobile: PATIENT2 });
    const wrong = await post("/auth/code/verify", { mobile: PATIENT2, code: "000000" });
    assert.equal(wrong.status, 401);
    const none = await post("/auth/code/verify", { mobile: "+919999900055", code: "000000" });
    assert.equal(none.status, 401);
    assert.deepEqual(await wrong.json(), await none.json());
  });

  test("five wrong codes lock the number, even asking for a new code", async () => {
    const { db } = await getDb();
    await db.delete(schema.signInCodes).where(eq(schema.signInCodes.mobile, PATIENT2));
    await post("/auth/code", { mobile: PATIENT2 });
    for (let i = 1; i <= 4; i++) {
      assert.equal((await post("/auth/code/verify", { mobile: PATIENT2, code: "000000" })).status, 401);
    }
    const fifth = await post("/auth/code/verify", { mobile: PATIENT2, code: "000000" });
    assert.equal(fifth.status, 423);
    assert.ok(new Date(((await fifth.json()) as { lockedUntil: string }).lockedUntil) > new Date());
    // Asking for a new code doesn't get around the lock.
    assert.equal((await post("/auth/code", { mobile: PATIENT2 })).status, 423);
    assert.equal((await post("/auth/code/verify", { mobile: PATIENT2, code: TEST_CODE })).status, 423);
  });

  test("asking again within 30 seconds is refused with how long to wait", async () => {
    const { db } = await getDb();
    await db.delete(schema.signInCodes).where(eq(schema.signInCodes.mobile, "+919999900066"));
    assert.equal((await post("/auth/code", { mobile: "+919999900066" })).status, 202);
    const again = await post("/auth/code", { mobile: "+919999900066" });
    assert.equal(again.status, 429);
    const body = (await again.json()) as { resendInSeconds: number };
    assert.ok(body.resendInSeconds >= 1 && body.resendInSeconds <= 30);
  });

  test("a bad mobile number is refused before anything is sent", async () => {
    assert.equal((await post("/auth/code", { mobile: "98765 43210" })).status, 400);
    assert.equal((await post("/auth/code", { mobile: "+91 98765 43210" })).status, 400);
    assert.equal((await post("/auth/code/verify", { mobile: PATIENT1, code: "12345" })).status, 400);
  });

  test("a live number (not a test number) is sent a real code, never the test code", async () => {
    // Development prints live codes to the console and refuses to send them on a live server without an SMS provider.
    const { db } = await getDb();
    await db.delete(schema.signInCodes).where(eq(schema.signInCodes.mobile, "+919811122233"));
    assert.equal((await post("/auth/code", { mobile: "+919811122233" })).status, 202);
    assert.equal((await post("/auth/code/verify", { mobile: "+919811122233", code: TEST_CODE })).status, 401);
  });

  test("a patient's sign-in is kept to the patient role", async () => {
    const { cookie } = await patientSignIn(PATIENT1);
    assert.equal((await get("/auth/me", cookie)).status, 200);
  });
});

describe("sign-out", () => {
  test("sign-out ends the session", async () => {
    const { cookie } = await patientSignIn(PATIENT1);
    assert.equal((await post("/auth/sign-out", undefined, cookie)).status, 204);
    assert.equal((await get("/auth/me", cookie)).status, 401);
  });
});

describe("roles", () => {
  test("patients and clinicians can't open the admin area", async () => {
    const patient = await patientSignIn(PATIENT1);
    assert.equal((await get("/admin/users", patient.cookie)).status, 403);
    const { cookie } = await signIn("admin@kynex.test");
    assert.equal((await get("/admin/users", cookie)).status, 200);
    assert.equal((await get("/admin/users")).status, 401);
  });

  test("admin sees all 60 demo accounts (the 20 sign-ins and 40 family accounts), admin first, without password data", async () => {
    const { cookie } = await signIn("admin@kynex.test");
    const res = await get("/admin/users", cookie);
    assert.equal(res.status, 200);
    const raw = await res.text();
    assert.doesNotMatch(raw, /scrypt|password/i);
    const { users } = ListUsersResponse.parse(JSON.parse(raw));
    assert.equal(users.length, 60);
    assert.deepEqual(
      users.map((u) => u.role),
      ["admin", "clinician", ...Array(18).fill("patient"), ...Array(40).fill("family")],
    );
  });

  test("admin reset unlocks an account, signs it out everywhere and starts it fresh", async () => {
    const { cookie: admin } = await signIn("admin@kynex.test");
    const { cookie: patient } = await patientSignIn(PATIENT1);
    const { users } = ListUsersResponse.parse(await (await get("/admin/users", admin)).json());
    const p1 = users.find((u) => u.displayName === "Patient One")!;
    const doc = users.find((u) => u.email === "clinician1@kynex.test")!;
    assert.ok(doc.lockedUntil, "the doctor should still be locked from the earlier test");

    const reset = await post(`/admin/users/${p1.id}/reset`, undefined, admin);
    assert.equal(reset.status, 200);
    assert.ok(new Date(((await reset.json()) as { freshSince: string }).freshSince) > new Date(p1.freshSince));
    assert.equal((await get("/auth/me", patient)).status, 401, "reset should sign the patient out");

    assert.equal((await post(`/admin/users/${doc.id}/reset`, undefined, admin)).status, 200);
    assert.equal((await signIn("clinician1@kynex.test")).res.status, 200, "reset should unlock");
  });

  test("admin can't reset their own account; bad ids are rejected", async () => {
    const { cookie } = await signIn("admin@kynex.test");
    const me = GetMeResponse.parse(await (await get("/auth/me", cookie)).json());
    assert.equal((await post(`/admin/users/${me.id}/reset`, undefined, cookie)).status, 400);
    assert.equal((await post(`/admin/users/not-a-uuid/reset`, undefined, cookie)).status, 400);
    assert.equal((await post(`/admin/users/00000000-0000-4000-8000-000000000000/reset`, undefined, cookie)).status, 404);
  });

  test("health counts the accounts", async () => {
    const body = (await (await get("/health")).json()) as { testAccounts: number };
    assert.equal(body.testAccounts, 60);
  });
});
