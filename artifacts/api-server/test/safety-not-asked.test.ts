import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, describe, test } from "node:test";

// The safety check is switched off in the sign-up (project head, 29 Dec 2026): ten questions, nothing later waits for
// the missing answers, and they read "not asked", never "none". KYNEX_SAFETY_CHECK=on (or not set: the fork default) brings it back as it was.
delete process.env.DATABASE_URL;
// This fork has no open testing (CLAUDE.md): only listed numbers get the fixed code, and only the ready-made demo
// numbers are test accounts. Numbers this file signs in with are listed here.
process.env.TEST_MOBILE_NUMBERS = "+919833300001,+919833300002,+919833300003";
delete process.env.SMS_PROVIDER;
delete process.env.GEMINI_API_KEY;
process.env.KYNEX_NEW_SIGNUP = "twelve"; // the 12-question sign-up is opt-in in this fork (questionnaire/switch.ts)
process.env.KYNEX_SAFETY_CHECK = "off"; // the fork default is ON (questionnaire/switch.ts); this file covers the switched-off sign-up
process.env.LOCAL_DB_DIR = "memory://";
process.env.DEMO_PASSWORD = "test-password-123";
process.env.SIGN_IN_LIMIT = "1000";

const { createApp } = await import("../src/app.ts");
const { prepareDatabase } = await import("../src/setup.ts");
const { getDb, schema } = await import("@kynex/db");
const T = await import("../src/questionnaire/twelve.ts");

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
async function patient(mobile: string) {
  assert.equal((await call("POST", "/auth/code", undefined, { mobile })).status, 202);
  const res = await call("POST", "/auth/code/verify", undefined, { mobile, code: "123456" });
  const cookie = (res.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
  assert.equal((await call("POST", "/me/consent", cookie, { terms: true, healthDetails: true, improveKynex: true })).status, 200);
  assert.equal((await call("PUT", "/me/profile", cookie, { displayName: "Asha Verma", dateOfBirth: "1980-05-01", gender: "female", city: "Mumbai", language: "en" })).status, 200);
  assert.equal((await call("PUT", "/signup12/about", cookie, { gender: "female", age: 52, heightCm: 160, weightKg: 70 })).status, 200);
  return cookie;
}
interface State {
  questions: { id: string; n: number; safety: boolean }[];
  notAsked: { id: string; answered: boolean }[];
  answers: Record<string, unknown>;
  next: string | null;
  told: { line: string }[];
  stop: unknown;
  done: boolean;
}
const get = async (cookie: string) => (await (await call("GET", "/signup12", cookie)).json()) as State;
const put = (cookie: string, id: string, value: unknown) => call("PUT", `/signup12/answers/${id}`, cookie, { value });
const KNEE = [{ place: "Knee", level: T.LEVELS[0] }];
const REST: [string, unknown][] = [
  ["s4", "3 to 12 months"],
  ["s5", ["Walking"]],
  ["s6", ["Sitting"]],
  ["s7", ["None of these"]],
  ["s8", "Stayed the same"],
  ["s9", "Comes and goes"],
  ["s10", ["I am not on any medicine"]],
  ["s11", "No surgery"],
  ["s12", ["None of these"]],
];
describe("the sign-up without the safety check", () => {
  test("ten questions, numbered 1 to 10, and none of them a safety question; switched on, all twelve as before", () => {
    const asked = T.twelveFor({ s1: KNEE });
    assert.deepEqual(asked.map((q) => q.id), ["s1", "s4", "s5", "s6", "s7", "s8", "s9", "s10", "s11", "s12"]);
    assert.deepEqual(asked.map((q) => q.n), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    assert.ok(asked.every((q) => !q.safety));
    process.env.KYNEX_SAFETY_CHECK = "on";
    try {
      assert.deepEqual(T.twelveFor({}).map((q) => `${q.id} ${q.n}`), T.IDS.map((id, i) => `${id} ${i + 1}`));
    } finally {
      process.env.KYNEX_SAFETY_CHECK = "off";
    }
  });

  test("the sign-up finishes and everything after it opens; the record and the summary say not asked", async () => {
    const cookie = await patient("+919833300001");
    let s = (await (await put(cookie, "s1", KNEE)).json()) as State;
    assert.equal(s.next, "s4", "straight on to how long");
    assert.equal((await put(cookie, "s2", ["None of these"])).status, 409, "nothing can be filled in for a question that is not asked");
    for (const [id, v] of REST) assert.equal((await put(cookie, id, v)).status, 200, id);
    assert.equal((await get(cookie)).next, null);
    assert.equal((await call("POST", "/signup12/finish", cookie)).status, 200);
    s = await get(cookie);
    assert.equal(s.done, true);
    assert.equal(s.stop, null);
    assert.deepEqual(s.notAsked.map((q) => [q.id, q.answered]), [["s2", false], ["s3", false]]);
    assert.equal("s2" in s.answers || "s3" in s.answers, false);
    const { db } = await getDb();
    assert.deepEqual((await db.select().from(schema.signupSaid)).filter((r) => r.key === "s.safety").map((r) => r.text), ["Not asked"]);
    assert.equal((await db.select().from(schema.safetyFlags)).length, 0);
    // The clinic is told in words, so "no flag" is not read as "no danger signs".
    const signIn = await call("POST", "/auth/sign-in", undefined, { email: "admin@kynex.test", password: "test-password-123" });
    const clinic = (signIn.headers.get("set-cookie") ?? "").split(";")[0];
    const { patients } = (await (await call("GET", "/clinic/patients", clinic)).json()) as { patients: { mobile: string; safetyNotAsked: boolean; openFlags: unknown[] }[] };
    assert.deepEqual(patients.filter((p) => p.safetyNotAsked).map((p) => p.mobile), ["+919833300001"]);
    // The detailed assessment and the plan do not wait for the two answers.
    assert.equal(((await (await call("GET", "/detailed", cookie)).json()) as { open: boolean }).open, true);
  });

  test("a danger sign said in passing is kept in their words, and answers nothing (as before)", async () => {
    const cookie = await patient("+919833300002");
    const r = (await (await call("POST", "/signup12/said", cookie, { text: "My lower back hurts and I can't control my bladder", lang: "en", focus: "s1" })).json()) as { state: State };
    assert.deepEqual(r.state.told.map((t) => t.line), [T.BLADDER]);
    assert.equal(r.state.stop, null);
    assert.equal("s2" in r.state.answers, false);
    // A second one does not replace the words of the first, and the clinic reads both, in the patient's own words.
    await call("POST", "/signup12/said", cookie, { text: "I also lose my balance", lang: "en", focus: "s4" });
    const signIn = await call("POST", "/auth/sign-in", undefined, { email: "admin@kynex.test", password: "test-password-123" });
    const clinic = (signIn.headers.get("set-cookie") ?? "").split(";")[0];
    const { patients } = (await (await call("GET", "/clinic/patients", clinic)).json()) as { patients: { mobile: string; signsMentioned: string | null; openFlags: unknown[] }[] };
    const mine = patients.find((p) => p.mobile === "+919833300002")!;
    assert.equal(mine.signsMentioned, "My lower back hurts and I can't control my bladder / I also lose my balance");
    assert.equal(mine.openFlags.length, 0, "it is shown, and is not a flag");
    assert.equal(patients.find((p) => p.mobile === "+919833300001")!.signsMentioned, null);
  });

  test("an answer given while it was still asked stays, with its flag, and is shown as answered", async () => {
    const cookie = await patient("+919833300003");
    await put(cookie, "s1", KNEE);
    process.env.KYNEX_SAFETY_CHECK = "on";
    try {
      assert.equal((await put(cookie, "s2", ["Loss of balance"])).status, 200);
    } finally {
      process.env.KYNEX_SAFETY_CHECK = "off";
    }
    const s = await get(cookie);
    assert.deepEqual(s.answers.s2, ["Loss of balance"]);
    assert.deepEqual(s.notAsked.map((q) => [q.id, q.answered]), [["s2", true], ["s3", false]]);
    const { db } = await getDb();
    assert.equal((await db.select().from(schema.safetyFlags)).filter((f) => f.questionId === "s2").length, 1);
  });
});
