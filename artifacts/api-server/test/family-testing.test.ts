import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, describe, test } from "node:test";

// Kin in the test app (26 Dec 2026): everyone is switched on by itself so each profile can be shown, the patient
// still decides, and none of it counts once open testing is off.
delete process.env.DATABASE_URL;
delete process.env.KYNEX_OPEN_TESTING;
delete process.env.SMS_PROVIDER;
process.env.LOCAL_DB_DIR = "memory://";
process.env.DEMO_PASSWORD = "test-password-123";

const { createApp } = await import("../src/app.ts");
const { prepareDatabase } = await import("../src/setup.ts");
const { getDb, schema } = await import("@kynex/db");
const { eq } = await import("drizzle-orm");
const { GetFollowingResponse, GetMyFamilyResponse, ViewAsFamilyMemberResponse } = await import("@kynex/api-zod");

const TESTER = "+919812345678";
const OTHER = "+919812345679";
const DEMO = "+919999900012"; // family numbers +91 99999 1012{1..6}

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
async function signIn(mobile: string) {
  await call("POST", "/auth/code", undefined, { mobile });
  const res = await call("POST", "/auth/code/verify", undefined, { mobile, code: "123456" });
  assert.equal(res.status, 200);
  return (res.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
}
const kin = async (cookie: string) => GetMyFamilyResponse.parse(await (await call("GET", "/me/family", cookie)).json());
const person = async (cookie: string, slot: string) => (await kin(cookie)).members.find((m) => m.slot === slot)!;
const view = async (cookie: string, id: string) => ViewAsFamilyMemberResponse.parse(await (await call("GET", `/me/family/${id}/view`, cookie)).json());
const following = async (cookie: string) => GetFollowingResponse.parse(await (await call("GET", "/family/following", cookie)).json()).following;
const profile = (cookie: string, displayName: string, gender: string) => call("PUT", "/me/profile", cookie, { displayName, gender, dateOfBirth: "1962-03-02", city: "Pune", language: "en" });
async function testingOff<T>(run: () => Promise<T>): Promise<T> {
  process.env.KYNEX_OPEN_TESTING = "off";
  try {
    return await run();
  } finally {
    delete process.env.KYNEX_OPEN_TESTING;
  }
}

describe("the test app's family", () => {
  test("anyone who signs in finds six people, all switched on; a man has a wife", async () => {
    const cookie = await signIn(TESTER);
    assert.equal((await kin(cookie)).members[0]!.relation, "husband", "until they say whether they are a man or a woman");
    await profile(cookie, "Vijay", "male");
    const { members } = await kin(cookie);
    assert.deepEqual(members.map((m) => [m.relation, m.name, m.access, m.permissions.progress, m.permissions.reports, m.permissions.messages, m.maskedMobile]), [
      ["wife", "Sunita", true, true, true, true, null],
      ["son", "Arjun", true, true, false, true, null],
      ["daughter", "Ananya", true, true, false, true, null],
      ["mother", "Kamla", true, true, false, true, null],
      ["father", "Vinod", true, true, false, true, null],
      ["friend", "Meera", true, true, false, true, null],
    ]);
  });

  test("the patient opens each person's page, and it holds only what that person may see", async () => {
    const cookie = await signIn(TESTER);
    const { members } = await kin(cookie);
    for (const m of members) {
      const seen = await view(cookie, m.id);
      assert.equal(seen.memberName, m.name);
      assert.equal(seen.patientName, "Vijay");
      assert.ok(seen.progress);
      assert.equal(seen.reports === null, m.slot !== "spouse");
    }
  });

  test("a sample cheer reaches the patient; stopping access or messages stops it", async () => {
    const cookie = await signIn(TESTER);
    const son = await person(cookie, "son");
    assert.equal((await call("POST", `/me/family/${son.id}/sample-cheer`, cookie, { text: "free text" })).status, 400);
    const sent = GetMyFamilyResponse.parse(await (await call("POST", `/me/family/${son.id}/sample-cheer`, cookie, { text: "Keep going" })).json());
    assert.deepEqual([sent.cheers[0]!.from, sent.cheers[0]!.text], ["Arjun", "Keep going"]);
    await call("PUT", `/me/family/${son.id}`, cookie, { messages: false });
    assert.equal((await call("POST", `/me/family/${son.id}/sample-cheer`, cookie, { text: "Keep going" })).status, 403);
    await call("PUT", `/me/family/${son.id}`, cookie, { access: false, messages: true });
    assert.equal((await call("POST", `/me/family/${son.id}/sample-cheer`, cookie, { text: "Keep going" })).status, 403);
  });

  test("a stop stays stopped, and the person sees nothing; access can be given back without a number", async () => {
    const cookie = await signIn(TESTER);
    const son = await person(cookie, "son");
    assert.equal(son.access, false, "opening Kin again does not switch them back on");
    const seen = await view(cookie, son.id);
    assert.deepEqual([seen.access, seen.progress, seen.reports], [false, null, null]);
    assert.equal((await call("PUT", `/me/family/${son.id}`, cookie, { access: true })).status, 200);
    assert.equal((await person(cookie, "son")).access, true);
  });

  test("nobody can open or cheer through another patient's family, and a family account can't use the patient's pages", async () => {
    const mine = await person(await signIn(TESTER), "spouse");
    const other = await signIn(OTHER);
    assert.equal((await call("GET", `/me/family/${mine.id}/view`, other)).status, 404);
    assert.equal((await call("POST", `/me/family/${mine.id}/sample-cheer`, other, { text: "Keep going" })).status, 404);
    const wife = await signIn("+919999910121");
    assert.equal((await call("GET", `/me/family/${mine.id}/view`, wife)).status, 403);
    assert.equal((await call("POST", `/me/family/${mine.id}/sample-cheer`, wife, { text: "Keep going" })).status, 403);
    assert.equal((await call("GET", `/me/family/${mine.id}/view`)).status, 401);
  });
});

describe("the ready-made demo families", () => {
  test("each of the six signs in with their own number and sees the patient, and their cheer arrives", async () => {
    const patient = await signIn(DEMO);
    await profile(patient, "Vijay", "male");
    const expected = [["wife", "Sunita"], ["son", "Arjun"], ["daughter", "Ananya"], ["friend", "Meera"], ["mother", "Kamla"], ["father", "Vinod"]];
    for (const [i, [relation, name]] of expected.entries()) {
      const cookie = await signIn(`+91999991012${i + 1}`);
      const [row] = await following(cookie);
      assert.deepEqual([row!.relation, row!.memberName, row!.access], [relation, name, true]);
      assert.ok(row!.progress);
      assert.equal((await call("POST", `/family/following/${row!.linkId}/cheer`, cookie, { text: "Well done today" })).status, 200);
      assert.equal((await kin(patient)).cheers[0]!.from, name);
    }
    assert.equal((await kin(patient)).cheers.length, 6);
  });

  test("restarting the app does not undo a stop; Restart by the patient clears cheers and puts everyone back", async () => {
    const patient = await signIn(DEMO);
    const father = await person(patient, "father");
    await call("PUT", `/me/family/${father.id}`, patient, { access: false });
    await prepareDatabase();
    assert.equal((await person(patient, "father")).access, false);
    assert.equal((await call("POST", "/me/start-again", patient)).status, 200);
    const after = await kin(patient);
    assert.equal(after.cheers.length, 0);
    assert.ok(after.members.every((m) => m.access && m.maskedMobile));
  });
});

describe("when open testing is switched off", () => {
  test("everything the test app switched on is worth nothing, on both sides, until the patient says yes", async () => {
    const patient = await signIn(DEMO);
    const wife = await signIn("+919999910121");
    assert.ok((await following(wife))[0]!.progress);
    const { linkId } = (await following(wife))[0]!;
    await testingOff(async () => {
      const [row] = await following(wife);
      assert.deepEqual([row!.access, row!.progress, row!.reports], [false, null, null]);
      assert.equal((await call("POST", `/family/following/${linkId}/cheer`, wife, { text: "Keep going" })).status, 403);
      assert.ok((await kin(patient)).members.every((m) => !m.access));
      // The patient's own yes opens progress only: nothing carries over from the test app.
      await call("PUT", `/me/family/${linkId}`, patient, { access: true });
      const [now] = await following(wife);
      assert.deepEqual(now!.permissions, { progress: true, reports: false, messages: false });
    });
  });

  test("a real patient's six places start with nobody switched on, and need a number", async () => {
    const mobile = "+919812345670";
    const { db } = await getDb();
    const cookie = await signIn(mobile);
    const [user] = await db.select().from(schema.users).where(eq(schema.users.mobile, mobile));
    await db.delete(schema.familyLinks).where(eq(schema.familyLinks.patientId, user!.id));
    await testingOff(async () => {
      const { members } = await kin(cookie);
      assert.equal(members.length, 6);
      assert.ok(members.every((m) => !m.access && !m.permissions.progress && !m.permissions.reports && !m.permissions.messages));
      assert.equal((await call("PUT", `/me/family/${members[0]!.id}`, cookie, { access: true })).status, 400);
      assert.equal((await call("POST", `/me/family/${members[0]!.id}/sample-cheer`, cookie, { text: "Keep going" })).status, 403);
    });
  });
});
