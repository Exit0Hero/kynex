import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, describe, test } from "node:test";

delete process.env.DATABASE_URL;
process.env.LOCAL_DB_DIR = "memory://";
process.env.DEMO_PASSWORD = "test-password-123";
process.env.TEST_SIGN_IN_CODE = "482915";
process.env.KYNEX_OPEN_TESTING = "off";
process.env.TEST_MOBILE_NUMBERS = "+919888800001,+919999910115";
process.env.SIGN_IN_LIMIT = "1000";

const { createApp } = await import("../src/app.ts");
const { prepareDatabase } = await import("../src/setup.ts");
const { getDb, schema } = await import("@kynex/db");
const { eq } = await import("drizzle-orm");
const { GetFollowingResponse, GetMyFamilyResponse } = await import("@kynex/api-zod");

// Demo patient 1 and their ready family (place 1 spouse, 2 son, 3 daughter, 4 friend, 5 mother, 6 father).
// Open testing is OFF in this file, as it will be for real patients: see family-testing.test.ts for the test app.
const PATIENT = "+919999900011";
const SPOUSE = "+919999910111";
const SON = "+919999910112";
const DAUGHTER = "+919999910113";
const FRIEND = "+919999910114";
const MOTHER = "+919999910115";

let base = "";
let close: () => void = () => {};

function call(method: string, path: string, cookie: string | undefined, body?: unknown) {
  return fetch(`${base}/api${path}`, {
    method,
    headers: { ...(body !== undefined ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
async function signIn(mobile: string) {
  const { db } = await getDb();
  await db.delete(schema.signInCodes).where(eq(schema.signInCodes.mobile, mobile));
  await call("POST", "/auth/code", undefined, { mobile });
  const res = await call("POST", "/auth/code/verify", undefined, { mobile, code: "482915" });
  assert.equal(res.status, 200);
  return { cookie: (res.headers.get("set-cookie") ?? "").split(";")[0] ?? "", me: (await res.json()) as { role: string } };
}
const kin = async (cookie: string) => GetMyFamilyResponse.parse(await (await call("GET", "/me/family", cookie)).json());
const following = async (cookie: string) => GetFollowingResponse.parse(await (await call("GET", "/family/following", cookie)).json()).following;

let patient = "";
let spouse = "";
let friend = "";
let daughter = "";
let startedOff: unknown[] = [];
let startedOffSeen: unknown[] = [];

before(async () => {
  await prepareDatabase();
  const server = createApp().listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  close = () => server.close();
  patient = (await signIn(PATIENT)).cookie;
  spouse = (await signIn(SPOUSE)).cookie;
  friend = (await signIn(FRIEND)).cookie;
  daughter = (await signIn(DAUGHTER)).cookie;
  startedOff = (await kin(patient)).members.map((m) => [m.slot, m.access, m.permissions]);
  startedOffSeen = await following(spouse);
  // The patient's own yes, person by person.
  const allow: Record<string, object> = {
    spouse: { access: true, reports: true, messages: true },
    son: { access: true, messages: true },
    friend: { access: true },
  };
  for (const m of (await kin(patient)).members) if (allow[m.slot]) assert.equal((await call("PUT", `/me/family/${m.id}`, patient, allow[m.slot])).status, 200);
});
after(() => close());

describe("Kin as the patient sees it", () => {
  test("with open testing off, nobody has access until the patient says yes, whatever the test app had switched on", async () => {
    const nothing = { progress: false, reports: false, messages: false };
    assert.deepEqual(startedOff, ["spouse", "son", "daughter", "mother", "father", "friend"].map((slot) => [slot, false, nothing]));
    const [row] = startedOffSeen as Awaited<ReturnType<typeof following>>;
    assert.equal(row!.access, false);
    assert.equal(row!.progress, null);
    assert.equal(row!.reports, null);
    // Someone the patient has not answered can't send anything either.
    const mother = (await signIn(MOTHER)).cookie;
    const [link] = await following(mother);
    assert.equal(link!.relation, "mother");
    assert.equal(link!.progress, null);
    assert.equal((await call("POST", `/family/following/${link!.linkId}/cheer`, mother, { text: "Keep going" })).status, 403);
  });

  test("the six fixed places, with what the patient allowed and numbers hidden", async () => {
    const { members } = await kin(patient);
    assert.deepEqual(members.map((m) => [m.slot, m.name, m.access]), [
      ["spouse", "Rajesh", true],
      ["son", "Arjun", true],
      ["daughter", "Ananya", false],
      ["mother", "Kamla", false],
      ["father", "Vinod", false],
      ["friend", "Meera", true],
    ]);
    assert.equal(members[0]!.relation, "husband");
    assert.match(members[0]!.maskedMobile!, /^•••• 0111$/);
    assert.deepEqual(members[1]!.permissions, { progress: true, reports: false, messages: true });
  });

  test("family members cannot open the patient's pages", async () => {
    assert.equal((await call("GET", "/me/family", spouse)).status, 403);
    assert.equal((await call("GET", "/me/today", spouse)).status, 403);
    assert.equal((await call("GET", "/appointments", spouse)).status, 403);
    assert.equal((await call("POST", "/voice/token", spouse)).status, 403);
    assert.equal((await call("GET", "/clinic/patients", spouse)).status, 403);
  });

  test("a family account cannot sign in with an email and password", async () => {
    const res = await call("POST", "/auth/sign-in", undefined, { email: "family11-1@kynex.test", password: "test-password-123" });
    assert.equal(res.status, 401);
  });
});

describe("what a family member sees", () => {
  test("signing in by code opens a family account that sees what the patient allows", async () => {
    const { me } = await signIn(SPOUSE);
    assert.equal(me.role, "family");
    const [row] = await following(spouse);
    assert.equal(row!.patientName.length > 0, true);
    assert.equal(row!.relation, "husband");
    assert.ok(row!.progress, "the spouse sees progress");
    assert.ok(Array.isArray(row!.reports), "and session reports");
    assert.deepEqual(row!.permissions, { progress: true, reports: true, messages: true });
  });

  test("the friend sees progress only; reports are not even sent", async () => {
    const [row] = await following(friend);
    assert.ok(row!.progress);
    assert.equal(row!.reports, null);
    assert.equal(row!.permissions.messages, false);
    assert.equal((await call("POST", `/family/following/${row!.linkId}/cheer`, friend, { text: "Keep going" })).status, 403);
  });

  test("a family member only ever sees their own link", async () => {
    const [mine] = await following(friend);
    // The spouse can't send a cheer through the friend's link.
    assert.equal((await call("POST", `/family/following/${mine!.linkId}/cheer`, spouse, { text: "Keep going" })).status, 404);
    assert.equal((await call("POST", `/family/following/${mine!.linkId}/ask`, spouse)).status, 404);
  });
});

describe("cheers", () => {
  test("a cheer arrives in the patient's Kin and can be thanked; free text is refused", async () => {
    const [row] = await following(spouse);
    assert.equal((await call("POST", `/family/following/${row!.linkId}/cheer`, spouse, { text: "anything I like" })).status, 400);
    assert.equal((await call("POST", `/family/following/${row!.linkId}/cheer`, spouse, { text: "Proud of you" })).status, 200);
    const { cheers } = await kin(patient);
    assert.equal(cheers[0]!.from, "Rajesh");
    assert.equal(cheers[0]!.text, "Proud of you");
    assert.equal(cheers[0]!.thanked, false);
    const thanked = GetMyFamilyResponse.parse(await (await call("POST", `/me/family/cheers/${cheers[0]!.id}/thank`, patient)).json());
    assert.equal(thanked.cheers[0]!.thanked, true);
  });
});

describe("the patient is in charge", () => {
  test("no access means nothing is sent; asking is a request the patient answers", async () => {
    const [row] = await following(daughter);
    assert.equal(row!.access, false);
    assert.equal(row!.progress, null);
    assert.equal(row!.reports, null);
    assert.deepEqual(row!.permissions, { progress: false, reports: false, messages: false });
    const asked = await call("POST", `/family/following/${row!.linkId}/ask`, daughter);
    assert.equal(((await asked.json()) as { following: { requested: boolean }[] }).following[0]!.requested, true);
    const member = (await kin(patient)).members.find((m) => m.slot === "daughter")!;
    assert.equal(member.requested, true);
    // Not now clears it without giving access.
    const notNow = GetMyFamilyResponse.parse(await (await call("PUT", `/me/family/${member.id}`, patient, { dismissRequest: true })).json());
    assert.equal(notNow.members.find((m) => m.slot === "daughter")!.requested, false);
    assert.equal(notNow.members.find((m) => m.slot === "daughter")!.access, false);
  });

  test("allowing opens progress; turning a permission off closes that part at once", async () => {
    const member = (await kin(patient)).members.find((m) => m.slot === "daughter")!;
    await call("PUT", `/me/family/${member.id}`, patient, { access: true });
    let [row] = await following(daughter);
    assert.ok(row!.progress, "progress opens when access is given");
    assert.equal(row!.reports, null, "reports stay closed until the patient adds them");
    await call("PUT", `/me/family/${member.id}`, patient, { progress: false });
    [row] = await following(daughter);
    assert.equal(row!.progress, null);
    await call("PUT", `/me/family/${member.id}`, patient, { access: false });
    [row] = await following(daughter);
    assert.deepEqual(row!.permissions, { progress: false, reports: false, messages: false });
  });

  test("stopping access stops cheers from being sent, and hides the ones already sent", async () => {
    const son = (await signIn(SON)).cookie;
    const [row] = await following(son);
    assert.equal((await call("POST", `/family/following/${row!.linkId}/cheer`, son, { text: "Keep going" })).status, 200);
    assert.ok((await kin(patient)).cheers.some((c) => c.from === "Arjun"));
    const member = (await kin(patient)).members.find((m) => m.slot === "son")!;
    await call("PUT", `/me/family/${member.id}`, patient, { access: false });
    assert.equal((await call("POST", `/family/following/${row!.linkId}/cheer`, son, { text: "Keep going" })).status, 403);
    assert.ok(!(await kin(patient)).cheers.some((c) => c.from === "Arjun"));
  });
});

describe("adding a person with a new number", () => {
  test("a number is needed first, and it must be a mobile that has no account of its own", async () => {
    const { cookie } = await signIn("+919999900001");
    const friendSlot = (await kin(cookie)).members.find((m) => m.slot === "friend")!;
    assert.equal(friendSlot.access, false);
    assert.equal((await call("PUT", `/me/family/${friendSlot.id}`, cookie, { access: true })).status, 400);
    assert.equal((await call("PUT", `/me/family/${friendSlot.id}`, cookie, { mobile: "12345" })).status, 400);
    assert.equal((await call("PUT", `/me/family/${friendSlot.id}`, cookie, { mobile: "+919999900001" })).status, 400); // their own
    assert.equal((await call("PUT", `/me/family/${friendSlot.id}`, cookie, { mobile: "+919999900002" })).status, 409); // another patient's
    const ok = await call("PUT", `/me/family/${friendSlot.id}`, cookie, { mobile: "98888 00001", access: true });
    assert.equal(ok.status, 200);
    const after = (await kin(cookie)).members.find((m) => m.slot === "friend")!;
    assert.equal(after.access, true);
    assert.equal(after.joined, false);
    // The new person signs in with that number and lands in a family account.
    const joined = await signIn("+919888800001");
    assert.equal(joined.me.role, "family");
    const [row] = await following(joined.cookie);
    assert.equal(row!.relation, "friend");
    assert.ok(row!.progress);
    assert.equal((await kin(cookie)).members.find((m) => m.slot === "friend")!.joined, true);
  });

  test("one patient cannot change another patient's Kin", async () => {
    const other = (await signIn("+919999900002")).cookie;
    const { members } = await kin(patient);
    assert.equal((await call("PUT", `/me/family/${members[0]!.id}`, other, { access: false })).status, 404);
  });
});
