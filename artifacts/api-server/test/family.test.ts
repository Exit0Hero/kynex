import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, describe, test } from "node:test";

delete process.env.DATABASE_URL;
process.env.LOCAL_DB_DIR = "memory://";
process.env.DEMO_PASSWORD = "test-password-123";
process.env.TEST_SIGN_IN_CODE = "482915";
process.env.KYNEX_OPEN_TESTING = "off";
process.env.TEST_MOBILE_NUMBERS = "+919888800001,+919888800002,+919888800003,+919888800004,+919888800006,+919888800007,+919888800010";
process.env.SIGN_IN_LIMIT = "1000";

const { createApp } = await import("../src/app.ts");
const { prepareDatabase } = await import("../src/setup.ts");
const { getDb, schema } = await import("@kynex/db");
const { eq } = await import("drizzle-orm");

const PATIENT = "+919888800001";
const OTHER_PATIENT = "+919888800010";
const FAMILY_PROGRESS = "+919888800002";
const FAMILY_CHEERS = "+919888800003";
const FAMILY_REQUEST = "+919888800004";
const FAMILY_OLD_NUMBER = "+919888800006";
const FAMILY_REPLACEMENT = "+919888800007";

let base = "";
let close: () => void = () => {};

function call(method: string, path: string, cookie?: string, body?: unknown) {
  return fetch(`${base}/api${path}`, {
    method,
    headers: { ...(body !== undefined ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function signIn(mobile: string) {
  const { db } = await getDb();
  await db.delete(schema.signInCodes).where(eq(schema.signInCodes.mobile, mobile));
  const issued = await call("POST", "/auth/code", undefined, { mobile });
  assert.equal(issued.status, 202);
  const response = await call("POST", "/auth/code/verify", undefined, { mobile, code: "482915" });
  assert.equal(response.status, 200);
  const { role } = (await response.json()) as { role: string };
  return { cookie: (response.headers.get("set-cookie") ?? "").split(";")[0] ?? "", role };
}

async function addMember(cookie: string, name: string, relation: string, mobile: string) {
  return call("POST", "/me/family", cookie, { name, relation, mobile });
}

before(async () => {
  await prepareDatabase();
  const server = createApp().listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  close = () => server.close();
});

after(() => close());

describe("patient-controlled Kin access", () => {
  test("starts empty and adds only a real contact with all sharing off", async () => {
    const patient = await signIn(PATIENT);
    const empty = await call("GET", "/me/family", patient.cookie);
    assert.deepEqual(await empty.json(), { members: [], cheers: [] });

    const added = await addMember(patient.cookie, "Asha", "spouse", FAMILY_PROGRESS);
    assert.equal(added.status, 201);
    const { members } = (await added.json()) as {
      members: { id: string; name: string; relation: string; maskedMobile: string; access: boolean; requested: boolean; joined: boolean; permissions: Record<string, boolean> }[];
    };
    assert.equal(members.length, 1);
    assert.equal(members[0]!.name, "Asha");
    assert.equal(members[0]!.relation, "spouse");
    assert.match(members[0]!.maskedMobile, /0002$/);
    assert.equal(members[0]!.access, false);
    assert.equal(members[0]!.requested, false);
    assert.equal(members[0]!.joined, false);
    assert.deepEqual(members[0]!.permissions, { progress: false, reports: false, messages: false });
    assert.equal((await addMember(patient.cookie, "Again", "friend", FAMILY_PROGRESS)).status, 409);
    assert.equal((await addMember(patient.cookie, "Me", "friend", PATIENT)).status, 400);
    assert.equal((await addMember(patient.cookie, "Invalid", "cousin", "+919888800005")).status, 400);
  });

  test("a family sign-in is isolated from patient and staff routes", async () => {
    const family = await signIn(FAMILY_PROGRESS);
    assert.equal(family.role, "family");
    assert.equal((await call("GET", "/auth/me", family.cookie)).status, 200);
    for (const [method, path] of [
      ["GET", "/me/family"],
      ["GET", "/me/today"],
      ["GET", "/appointments"],
      ["POST", "/voice/token"],
      ["GET", "/clinic/patients"],
    ]) {
      assert.equal((await call(method!, path!, family.cookie)).status, 403, `${method} ${path}`);
    }
    assert.equal((await call("POST", "/auth/sign-in", undefined, { email: "family@kynex.test", password: "test-password-123" })).status, 401);
  });

  test("access grants no permissions by default and each permission can be revoked", async () => {
    const patient = await signIn(PATIENT);
    const family = await signIn(FAMILY_PROGRESS);
    const { members } = (await (await call("GET", "/me/family", patient.cookie)).json()) as { members: { id: string }[] };
    const memberId = members[0]!.id;

    await call("PUT", `/me/family/${memberId}`, patient.cookie, { access: true });
    let response = await call("GET", "/family/following", family.cookie);
    let following = ((await response.json()) as { following: { access: boolean; progress: unknown; reports: unknown; permissions: Record<string, boolean> }[] }).following[0]!;
    assert.equal(following.access, true);
    assert.equal(following.progress, null);
    assert.equal(following.reports, null);
    assert.deepEqual(following.permissions, { progress: false, reports: false, messages: false });

    await call("PUT", `/me/family/${memberId}`, patient.cookie, { progress: true });
    response = await call("GET", "/family/following", family.cookie);
    following = ((await response.json()) as { following: { access: boolean; progress: unknown; reports: unknown; permissions: Record<string, boolean> }[] }).following[0]!;
    assert.notEqual(following.progress, null);
    assert.equal(following.reports, null);
    assert.deepEqual(following.permissions, { progress: true, reports: false, messages: false });

    await call("PUT", `/me/family/${memberId}`, patient.cookie, { progress: false, access: false });
    response = await call("GET", "/family/following", family.cookie);
    following = ((await response.json()) as { following: { access: boolean; progress: unknown; reports: unknown; permissions: Record<string, boolean> }[] }).following[0]!;
    assert.equal(following.progress, null);
    assert.deepEqual(following.permissions, { progress: false, reports: false, messages: false });
  });

  test("changing a person's number revokes access and permissions for the new person", async () => {
    const patient = await signIn(PATIENT);
    const added = await addMember(patient.cookie, "Asha", "friend", FAMILY_OLD_NUMBER);
    const { members } = (await added.json()) as { members: { id: string }[] };
    const memberId = members.at(-1)!.id;
    const oldFamily = await signIn(FAMILY_OLD_NUMBER);
    await call("PUT", `/me/family/${memberId}`, patient.cookie, {
      access: true,
      progress: true,
      reports: true,
      messages: true,
    });

    const changed = await call("PUT", `/me/family/${memberId}`, patient.cookie, { mobile: FAMILY_REPLACEMENT });
    assert.equal(changed.status, 200);
    const current = (await changed.json()) as {
      members: { id: string; access: boolean; requested: boolean; joined: boolean; permissions: Record<string, boolean> }[];
    };
    const member = current.members.find((entry) => entry.id === memberId)!;
    assert.equal(member.access, false);
    assert.equal(member.requested, false);
    assert.equal(member.joined, false);
    assert.deepEqual(member.permissions, { progress: false, reports: false, messages: false });

    const oldFollowing = (await (await call("GET", "/family/following", oldFamily.cookie)).json()) as { following: { linkId: string }[] };
    assert.equal(oldFollowing.following.some((entry) => entry.linkId === memberId), false);
    const replacement = await signIn(FAMILY_REPLACEMENT);
    const newFollowing = (await (await call("GET", "/family/following", replacement.cookie)).json()) as {
      following: { linkId: string; access: boolean; progress: unknown; reports: unknown; permissions: Record<string, boolean> }[];
    };
    const following = newFollowing.following.find((entry) => entry.linkId === memberId)!;
    assert.equal(following.access, false);
    assert.equal(following.progress, null);
    assert.equal(following.reports, null);
    assert.deepEqual(following.permissions, { progress: false, reports: false, messages: false });
  });

  test("family requests wait for the patient and a different patient cannot change the link", async () => {
    const patient = await signIn(PATIENT);
    const otherPatient = await signIn(OTHER_PATIENT);
    const added = await addMember(patient.cookie, "Mina", "friend", FAMILY_REQUEST);
    const { members } = (await added.json()) as { members: { id: string }[] };
    const memberId = members.at(-1)!.id;
    const family = await signIn(FAMILY_REQUEST);
    const { following } = (await (await call("GET", "/family/following", family.cookie)).json()) as { following: { linkId: string; access: boolean; requested: boolean }[] };
    const link = following.find((entry) => entry.linkId === memberId)!;

    await call("POST", `/family/following/${link.linkId}/ask`, family.cookie);
    const pending = (await (await call("GET", "/me/family", patient.cookie)).json()) as { members: { id: string; requested: boolean }[] };
    assert.equal(pending.members.find((member) => member.id === memberId)?.requested, true);
    assert.equal((await call("PUT", `/me/family/${memberId}`, otherPatient.cookie, { access: true })).status, 404);
    await call("PUT", `/me/family/${memberId}`, patient.cookie, { dismissRequest: true });
    const dismissed = (await (await call("GET", "/me/family", patient.cookie)).json()) as { members: { id: string; requested: boolean; access: boolean }[] };
    assert.equal(dismissed.members.find((member) => member.id === memberId)?.requested, false);
    assert.equal(dismissed.members.find((member) => member.id === memberId)?.access, false);
  });

  test("cheers need the message permission and stop immediately when access is revoked", async () => {
    const patient = await signIn(PATIENT);
    const added = await addMember(patient.cookie, "Dev", "other", FAMILY_CHEERS);
    assert.equal(added.status, 201);
    const family = await signIn(FAMILY_CHEERS);
    const { members } = (await added.json()) as { members: { id: string }[] };
    const memberId = members.at(-1)!.id;
    await call("PUT", `/me/family/${memberId}`, patient.cookie, { access: true });
    const { following } = (await (await call("GET", "/family/following", family.cookie)).json()) as { following: { linkId: string }[] };
    const linkId = following.find((entry) => entry.linkId === memberId)!.linkId;
    assert.equal((await call("POST", `/family/following/${linkId}/cheer`, family.cookie, { text: "Proud of you" })).status, 403);

    await call("PUT", `/me/family/${memberId}`, patient.cookie, { messages: true });
    assert.equal((await call("POST", `/family/following/${linkId}/cheer`, family.cookie, { text: "anything" })).status, 400);
    assert.equal((await call("POST", `/family/following/${linkId}/cheer`, family.cookie, { text: "Proud of you" })).status, 200);
    const cheers = (await (await call("GET", "/me/family", patient.cookie)).json()) as { cheers: { from: string; text: string }[] };
    assert.deepEqual(cheers.cheers.map((cheer) => [cheer.from, cheer.text]), [["Dev", "Proud of you"]]);

    await call("PUT", `/me/family/${memberId}`, patient.cookie, { access: false });
    assert.equal((await call("POST", `/family/following/${linkId}/cheer`, family.cookie, { text: "Keep going" })).status, 403);
    const hidden = (await (await call("GET", "/me/family", patient.cookie)).json()) as { cheers: { from: string }[] };
    assert.equal(hidden.cheers.length, 0);
  });
});

describe("the patient's own preview of what one person sees (GET /me/family/:memberId/view, upstream 55515559)", () => {
  test("shows exactly what the member would get, only to the patient who owns the link", async () => {
    const patient = await signIn(PATIENT);
    const added = await addMember(patient.cookie, "Kamal", "father", "+919888800005");
    assert.equal(added.status, 201);
    const { members } = (await added.json()) as { members: { id: string; relation: string }[] };
    const member = members.at(-1)!;
    assert.equal(member.relation, "father");

    // Nothing shared yet: the preview shows nothing of the recovery either.
    let view = await call("GET", `/me/family/${member.id}/view`, patient.cookie);
    assert.equal(view.status, 200);
    let body = (await view.json()) as { access: boolean; progress: unknown; reports: unknown; permissions: Record<string, boolean> };
    assert.equal(body.access, false);
    assert.equal(body.progress, null);
    assert.equal(body.reports, null);
    assert.deepEqual(body.permissions, { progress: false, reports: false, messages: false });

    await call("PUT", `/me/family/${member.id}`, patient.cookie, { access: true, progress: true });
    view = await call("GET", `/me/family/${member.id}/view`, patient.cookie);
    body = (await view.json()) as { access: boolean; progress: unknown; reports: unknown; permissions: Record<string, boolean> };
    assert.notEqual(body.progress, null);
    assert.equal(body.reports, null);
    assert.deepEqual(body.permissions, { progress: true, reports: false, messages: false });

    const other = await signIn(OTHER_PATIENT);
    assert.equal((await call("GET", `/me/family/${member.id}/view`, other.cookie)).status, 404);
    const family = await signIn(FAMILY_PROGRESS);
    assert.equal((await call("GET", `/me/family/${member.id}/view`, family.cookie)).status, 403);
  });
});
