import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { after, before, describe, test } from "node:test";

// Sign-up measurements (owner, 29 Dec 2026): a ruler's starting point is never saved as the patient's height or weight;
// each is a number the patient set or an explicit "unknown"; age comes only from the confirmed date of birth; date of birth
// and gender are asked once, on the profile; existing records are kept as they are.
delete process.env.DATABASE_URL;
process.env.TEST_MOBILE_NUMBERS = "+919811700001,+919811700002,+919811700003,+919811700004,+919811700005,+919811700006";
delete process.env.SMS_PROVIDER;
delete process.env.GEMINI_API_KEY;
process.env.KYNEX_NEW_SIGNUP = "twelve";
process.env.KYNEX_SAFETY_CHECK = "on";
process.env.LOCAL_DB_DIR = "memory://";
process.env.DEMO_PASSWORD = "test-password-123";
process.env.SIGN_IN_LIMIT = "1000";

const { createApp } = await import("../src/app.ts");
const { prepareDatabase } = await import("../src/setup.ts");
const { checkAnswer, MEASURE_UNKNOWN, measuredNumber } = await import("../src/questionnaire/logic.ts");
const { checkSheet } = await import("../src/questions/sheet.ts");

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
async function signedIn(mobile: string) {
  assert.equal((await call("POST", "/auth/code", undefined, { mobile })).status, 202);
  const res = await call("POST", "/auth/code/verify", undefined, { mobile, code: "123456" });
  const cookie = (res.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
  assert.equal((await call("POST", "/me/consent", cookie, { terms: true, healthDetails: true, improveKynex: true })).status, 200);
  return cookie;
}
const profile = (cookie: string, extra: Record<string, unknown>) => call("PUT", "/me/profile", cookie, { displayName: "Asha Verma", city: "Mumbai", language: "en", ...extra });
async function patient(mobile: string, dateOfBirth = "1980-05-01") {
  const cookie = await signedIn(mobile);
  assert.equal((await profile(cookie, { dateOfBirth, gender: "female" })).status, 200);
  return cookie;
}
interface About {
  gender: string | null;
  age: number | null;
  ageKnown: boolean;
  heightCm: number | "unknown" | null;
  weightKg: number | "unknown" | null;
}
const state = async (cookie: string) => (await (await call("GET", "/signup12", cookie)).json()) as { about: About; aboutDone: boolean; answers: Record<string, unknown> };
const about = (cookie: string, body: Record<string, unknown>) => call("PUT", "/signup12/about", cookie, body);
/** What is actually stored for the patient, as the sign-up questionnaire reads it back. */
const stored = async (cookie: string) => ((await (await call("GET", "/questionnaire", cookie)).json()) as { answers: Record<string, unknown> }).answers;

describe("sign-up measurements are never made up", () => {
  test("skipped: nothing sent means nothing saved, and the step is not done", async () => {
    const c = await patient("+919811700001");
    const s = await state(c);
    assert.equal(s.about.heightCm, null, "no height until the patient gives one");
    assert.equal(s.about.weightKg, null, "no weight until the patient gives one");
    assert.equal(s.aboutDone, false);
    const none = await stored(c);
    assert.equal(none["5.1"], undefined, "nothing stored for height");
    assert.equal(none["5.2"], undefined, "nothing stored for weight");
    // Only one of the two: still not done, and the other stays empty.
    assert.equal((await about(c, { heightCm: 170 })).status, 200);
    const one = await state(c);
    assert.equal(one.about.heightCm, 170);
    assert.equal(one.about.weightKg, null);
    assert.equal(one.aboutDone, false);
  });

  test("confirmed: the numbers the patient set are saved as they are", async () => {
    const c = await patient("+919811700002");
    assert.equal((await about(c, { heightCm: 158, weightKg: 71 })).status, 200);
    const s = await state(c);
    assert.equal(s.about.heightCm, 158);
    assert.equal(s.about.weightKg, 71);
    const saved = await stored(c);
    assert.deepEqual([saved["5.1"], saved["5.2"]], [158, 71], "stored exactly as set");
    assert.equal(s.aboutDone, true);
  });

  test("\"I don't know\" is stored as unknown, never as a number, and lets the patient go on", async () => {
    const c = await patient("+919811700003");
    assert.equal((await about(c, { heightCm: "unknown", weightKg: 64 })).status, 200);
    const s = await state(c);
    assert.equal(s.about.heightCm, "unknown");
    assert.equal((await stored(c))["5.1"], "unknown", "stored as the word unknown");
    assert.equal(s.about.weightKg, 64);
    assert.equal(s.aboutDone, true);
    assert.equal(measuredNumber((await stored(c))["5.1"]), undefined, "an unknown height is never a number in any calculation");
    // The patient can still put the real number in later.
    assert.equal((await about(c, { heightCm: 166 })).status, 200);
    assert.equal((await state(c)).about.heightCm, 166);
  });

  test("invalid values are refused and change nothing", async () => {
    const c = await patient("+919811700004");
    assert.equal((await about(c, { heightCm: 170, weightKg: 70 })).status, 200);
    for (const bad of [{ heightCm: 500 }, { heightCm: 50 }, { heightCm: -170 }, { heightCm: 170.5 }, { heightCm: "170" }, { heightCm: "tall" }, { weightKg: 0 }, { weightKg: 999 }, { weightKg: "not known" }, { weightKg: true }]) {
      assert.equal((await about(c, bad)).status, 400, JSON.stringify(bad));
    }
    const s = await state(c);
    assert.equal(s.about.heightCm, 170);
    assert.equal(s.about.weightKg, 70);
  });

  test("age comes from the confirmed date of birth; an age sent separately is ignored", async () => {
    const c = await patient("+919811700005", "1990-03-15");
    const s = await state(c);
    assert.equal(s.about.ageKnown, true);
    const expected = new Date().getFullYear() - 1990 - (new Date() < new Date(new Date().getFullYear(), 2, 15) ? 1 : 0);
    assert.equal(s.about.age, expected);
    assert.equal((await about(c, { age: 40, heightCm: 170, weightKg: 70 })).status, 200);
    const after = await state(c);
    assert.equal(after.about.age, expected, "the date of birth stands");
    assert.equal((await stored(c))["1.3"], undefined, "no separate age is stored");
  });

  test("date of birth and gender are required once, on the profile, whichever sign-up is on", async () => {
    const c = await signedIn("+919811700006");
    assert.equal((await profile(c, {})).status, 400, "no date of birth, no gender");
    assert.equal((await profile(c, { gender: "female" })).status, 400, "no date of birth");
    assert.equal((await profile(c, { dateOfBirth: "1980-05-01" })).status, 400, "no gender");
    assert.equal((await profile(c, { dateOfBirth: "2015-01-01", gender: "female" })).status, 400, "under 18");
    assert.equal((await profile(c, { dateOfBirth: "1980-05-01", gender: "female" })).status, 200);
    const s = await state(c);
    assert.equal(s.about.gender, "female", "gender from the profile: the sign-up does not ask it again");
    assert.equal(s.about.ageKnown, true, "age from the profile: the sign-up does not ask it");
  });
});

describe("the answer check (all sign-ups)", async () => {
  const sheet = checkSheet(await readFile(new URL("../seed/questions.csv", import.meta.url), "utf8"));
  assert.ok(sheet.ok);
  const by = (id: string) => sheet.questions.find((q) => q.questionId === id)!;

  test("height and weight take a whole number in range, or \"unknown\"; nothing else", () => {
    for (const id of ["5.1", "5.2"]) {
      const q = by(id);
      assert.deepEqual(checkAnswer(q, MEASURE_UNKNOWN), { ok: true, value: MEASURE_UNKNOWN });
      assert.deepEqual(checkAnswer(q, q.minValue), { ok: true, value: q.minValue });
      assert.equal(checkAnswer(q, (q.maxValue ?? 0) + 1).ok, false);
      assert.equal(checkAnswer(q, 1.5).ok, false);
      assert.equal(checkAnswer(q, "Unknown").ok, false, "only the exact word");
      assert.equal(checkAnswer(q, null).ok, false, "a required measurement cannot be skipped silently");
    }
  });

  test("age is never \"unknown\": it comes from the date of birth", () => {
    assert.equal(checkAnswer(by("1.3"), MEASURE_UNKNOWN).ok, false);
  });

  test("existing records read as they were saved: numbers stay numbers, anything else is not a number", () => {
    assert.equal(measuredNumber(172), 172);
    assert.equal(measuredNumber(MEASURE_UNKNOWN), undefined);
    assert.equal(measuredNumber(undefined), undefined);
    assert.equal(measuredNumber(null), undefined);
    assert.equal(measuredNumber("172"), undefined, "a stray text value is never taken as a measurement");
  });
});
