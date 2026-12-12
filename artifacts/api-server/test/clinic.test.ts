import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, describe, test } from "node:test";

delete process.env.DATABASE_URL;
process.env.LOCAL_DB_DIR = "memory://";
process.env.DEMO_PASSWORD = "test-password-123";
process.env.TEST_SIGN_IN_CODE = "482915";
process.env.KYNEX_OPEN_TESTING = "off"; // open testing has its own tests: open-testing.test.ts
process.env.TEST_MOBILE_NUMBERS = "+919999900123";
process.env.SIGN_IN_LIMIT = "1000";

const { createApp } = await import("../src/app.ts");
const { prepareDatabase } = await import("../src/setup.ts");
const { getDb, schema } = await import("@kynex/db");
const { eq } = await import("drizzle-orm");
const { GetMeResponse, ListClinicPatientsResponse } = await import("@kynex/api-zod");

const CENTRE_PATIENT = "+919999900123";
let base = "";
let close: () => void = () => {};
let admin = "";
let centrePatient = "";

async function cookieFor(url: string, body: unknown) {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return (res.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
}
function call(method: string, path: string, cookie: string | undefined, body?: unknown) {
  return fetch(`${base}/api${path}`, {
    method,
    headers: { ...(body !== undefined ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

before(async () => {
  await prepareDatabase();
  const server = createApp().listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  close = () => server.close();
  admin = await cookieFor(`${base}/api/auth/sign-in`, { email: "admin@kynex.test", password: "test-password-123" });
});
after(() => close());

describe("clinic patient list", () => {
  test("a physio sees every patient at the clinic, with stage", async () => {
    const res = await call("GET", "/clinic/patients", admin);
    assert.equal(res.status, 200);
    const { patients } = ListClinicPatientsResponse.parse(await res.json());
    const names = patients.map((p) => p.displayName).sort();
    assert.ok(names.includes("Patient One") && names.includes("Patient Two"));
    assert.ok(patients.every((p) => ["profile", "questionnaire", "ready"].includes(p.stage)));
  });

  test("patients and signed-out visitors can't open the clinic list", async () => {
    const { db } = await getDb();
    await db.delete(schema.signInCodes).where(eq(schema.signInCodes.mobile, "+919999900001"));
    await call("POST", "/auth/code", undefined, { mobile: "+919999900001" });
    const patient = await cookieFor(`${base}/api/auth/code/verify`, { mobile: "+919999900001", code: "482915" });
    assert.equal((await call("GET", "/clinic/patients", patient)).status, 403);
    assert.equal((await call("GET", "/clinic/patients", undefined)).status, 401);
  });

  test("a physio adds a centre patient; the number can't be added twice", async () => {
    const added = await call("POST", "/clinic/patients", admin, { mobile: CENTRE_PATIENT, displayName: "Centre Patient" });
    assert.equal(added.status, 201);
    const { patient: body, invite } = (await added.json()) as { patient: { origin: string; stage: string; openFlags: unknown[] }; invite: { code: string } };
    assert.equal(body.origin, "centre");
    assert.equal(body.stage, "profile");
    assert.deepEqual(body.openFlags, []);
    assert.match(invite.code, /^[0-9]{8}$/);
    assert.equal((await call("POST", "/clinic/patients", admin, { mobile: CENTRE_PATIENT, displayName: "Again" })).status, 409);
    assert.equal((await call("POST", "/clinic/patients", admin, { mobile: "98765", displayName: "Bad" })).status, 400);
  });

  test("the added patient signs up, and skips the questionnaire", async () => {
    const { db } = await getDb();
    await db.delete(schema.signInCodes).where(eq(schema.signInCodes.mobile, CENTRE_PATIENT));
    await call("POST", "/auth/code", undefined, { mobile: CENTRE_PATIENT });
    centrePatient = await cookieFor(`${base}/api/auth/code/verify`, { mobile: CENTRE_PATIENT, code: "482915" });
    await call("POST", "/me/consent", centrePatient, { terms: true, healthDetails: true, improveKynex: true });
    const profile = await call("PUT", "/me/profile", centrePatient, { displayName: "Centre Patient", dateOfBirth: "1970-05-05", gender: "male", city: "Pune", language: "en" });
    const me = GetMeResponse.parse(await profile.json());
    assert.equal(me.onboarding.profileDone, true);
    assert.equal(me.onboarding.questionnaireNeeded, false, "centre patients skip the questionnaire");
    const list = ListClinicPatientsResponse.parse(await (await call("GET", "/clinic/patients", admin)).json());
    assert.equal(list.patients.find((p) => p.mobile === CENTRE_PATIENT)?.stage, "ready");
  });

  test("an open safety flag shows first; acknowledging it removes it", async () => {
    const { db } = await getDb();
    const me = GetMeResponse.parse(await (await call("GET", "/auth/me", centrePatient)).json());
    const [flag] = await db
      .insert(schema.safetyFlags)
      .values({ clinicId: me.clinic.id, userId: me.id, questionId: "3.1", kind: "urgent_call", stopped: 1 })
      .returning({ id: schema.safetyFlags.id });
    const list = ListClinicPatientsResponse.parse(await (await call("GET", "/clinic/patients", admin)).json());
    assert.equal(list.patients[0]!.mobile, CENTRE_PATIENT, "flagged patients come first");
    assert.equal(list.patients[0]!.openFlags[0]!.stopped, true);

    assert.equal((await call("POST", `/clinic/safety-flags/${flag!.id}/acknowledge`, admin)).status, 204);
    const after = ListClinicPatientsResponse.parse(await (await call("GET", "/clinic/patients", admin)).json());
    assert.equal(after.patients.find((p) => p.mobile === CENTRE_PATIENT)?.openFlags.length, 0);
  });

  test("clinic invite: the code signs the patient in once, straight past the details step", async () => {
    const added = await call("POST", "/clinic/patients", admin, {
      mobile: "+919999900124",
      displayName: "Invited Patient",
      email: "Invited@Example.com",
      dateOfBirth: "1980-02-02",
      gender: "female",
    });
    assert.equal(added.status, 201);
    const { patient, invite } = (await added.json()) as { patient: { id: string; email: string }; invite: { code: string } };
    assert.equal(patient.email, "invited@example.com");

    // A new code from Share cancels the first one.
    const shared = await call("POST", `/clinic/patients/${patient.id}/invite`, admin);
    assert.equal(shared.status, 201);
    const { code } = (await shared.json()) as { code: string };
    assert.notEqual(code, invite.code);
    assert.equal((await call("POST", "/auth/invite", undefined, { code: invite.code })).status, 401, "the replaced code no longer works");

    const signIn = await call("POST", "/auth/invite", undefined, { code: `${code.slice(0, 4)} ${code.slice(4)}` });
    assert.equal(signIn.status, 200);
    const me = GetMeResponse.parse(await signIn.json());
    assert.equal(me.displayName, "Invited Patient");
    assert.equal(me.origin, "centre");
    assert.equal(me.onboarding.consented, false, "consent is still the patient's to give");
    assert.equal(me.onboarding.profileDone, true, "details came from the clinic");
    assert.equal(me.onboarding.questionnaireNeeded, false);
    assert.equal((await call("POST", "/auth/invite", undefined, { code })).status, 401, "a code works once");
  });

  test("clinic invite: wrong codes, bad input, demo codes and who can share", async () => {
    assert.equal((await call("POST", "/auth/invite", undefined, { code: "00000000" })).status, 401);
    assert.equal((await call("POST", "/auth/invite", undefined, { code: "1234" })).status, 400);
    const demo = await call("POST", "/auth/invite", undefined, { code: "20260021" });
    assert.equal(demo.status, 200);
    assert.equal(GetMeResponse.parse(await demo.json()).mobile, "+919999900021");
    assert.equal((await call("POST", "/auth/invite", undefined, { code: "20260021" })).status, 200, "demo codes can be used again");
    assert.equal((await call("POST", "/clinic/patients/00000000-0000-4000-8000-000000000000/invite", admin)).status, 404);
    assert.equal((await call("POST", "/clinic/patients/not-an-id/invite", admin)).status, 404);
    assert.equal((await call("POST", "/clinic/patients/00000000-0000-4000-8000-000000000000/invite", centrePatient)).status, 403);
  });

  test("acknowledging needs staff, and an unknown flag is 404", async () => {
    assert.equal((await call("POST", "/clinic/safety-flags/00000000-0000-4000-8000-000000000000/acknowledge", admin)).status, 404);
    assert.equal((await call("POST", "/clinic/safety-flags/00000000-0000-4000-8000-000000000000/acknowledge", centrePatient)).status, 403);
  });
});
