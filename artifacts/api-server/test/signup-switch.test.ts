import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, describe, test } from "node:test";

// The one switch for the sign-up (questionnaire/switch.ts). Upstream turned the 12 questions on for everyone on
// 23 Dec 2026; in this fork they are on only with KYNEX_NEW_SIGNUP=twelve (or "on"), so patients' sign-up is unchanged.
delete process.env.DATABASE_URL;
// This fork has no open testing (CLAUDE.md): only listed numbers get the fixed code, and only the ready-made demo
// numbers are test accounts. Numbers this file signs in with are listed here.
process.env.TEST_MOBILE_NUMBERS = "+919811200001,+919811200002,+919811200003";
delete process.env.SMS_PROVIDER;
delete process.env.GEMINI_API_KEY;
delete process.env.KYNEX_NEW_SIGNUP;
process.env.LOCAL_DB_DIR = "memory://";
process.env.DEMO_PASSWORD = "test-password-123";
process.env.SIGN_IN_LIMIT = "1000";

const { createApp } = await import("../src/app.ts");
const { prepareDatabase } = await import("../src/setup.ts");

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
  // A profile with no date of birth (upstream's sign-up asks age later). In this fork the server takes that only while
  // the 12-question sign-up is on (routes/me.ts), so it is saved under that setting; these checks then run without it.
  process.env.KYNEX_NEW_SIGNUP = "twelve";
  try {
    assert.equal((await call("PUT", "/me/profile", cookie, { displayName: "Asha Verma", dateOfBirth: "1980-05-01", city: "Mumbai", language: "en", gender: "female" })).status, 200);
  } finally {
    delete process.env.KYNEX_NEW_SIGNUP;
  }
  return cookie;
}
type State = { questions: { questionId: string; options: string[] }[]; answers: Record<string, unknown> };

describe("one switch chooses the sign-up, and the question sheet stays as it was", () => {
  test("fork default: the sign-up of before unless the switch asks for the 12 questions", async () => {
    const cookie = await patient("+919811200001");
    // Upstream shows the 12 when the setting is not set; this fork keeps patients' sign-up as it is (switch.ts).
    assert.deepEqual(await (await call("GET", "/questionnaire/mode", cookie)).json(), { mode: "classic", conversation: false });
    for (const [value, mode] of [["off", "classic"], ["twelve", "twelve"], ["on", "twelve"], ["anything", "classic"]] as const) {
      process.env.KYNEX_NEW_SIGNUP = value;
      try {
        // "on" was the word for the earlier conversation; it must not bring that back.
        assert.deepEqual(await (await call("GET", "/questionnaire/mode", cookie)).json(), { mode, conversation: false }, value);
      } finally {
        delete process.env.KYNEX_NEW_SIGNUP;
      }
    }
  });

  test("the sheet's questions and choices are exactly those of before the conversation", async () => {
    const cookie = await patient("+919811200002");
    const state = (await (await call("GET", "/questionnaire", cookie)).json()) as State;
    const ids = state.questions.map((q) => q.questionId);
    // A woman born in 1980: the list the sign-up of 17 and 18 Dec asked, in the same order. Fork: 1.2 and 1.3 are not asked,
    // because the profile always holds gender and date of birth (owner, 29 Dec 2026); over 45, the menopause question (5.15) shows.
    assert.deepEqual(ids, ["5.1", "5.2", "2.1", "2.3", "2.5", "2.6", "2.8", "2.9", "2.11", "5.15", "5.21", "4.12", "4.7", "5.10", "5.3", "5.22", "5.11", "5.12", "6.1", "6.7", "6.4", "6.5", "7.1", "7.3", "7.4"]);
    assert.ok(!ids.includes("2.4") && !ids.includes("2.7"), "how it started and where the pain goes are not asked");
    const options = (id: string) => state.questions.find((q) => q.questionId === id)!.options;
    assert.deepEqual(options("6.5"), ["Painkillers", "Physiotherapy", "Yoga", "Massage", "Injections", "Ayurveda", "Rest", "Nothing yet"]);
    assert.deepEqual(options("6.1"), ["X-ray", "MRI", "CT", "Blood tests", "None"]);
    assert.equal((await call("PUT", "/questionnaire/answers/2.4", cookie, { value: "Slowly, by itself" })).status, 404);
    assert.equal((await call("PUT", "/questionnaire/answers/6.5", cookie, { value: ["Other treatments"] })).status, 400);
    assert.equal((await call("PUT", "/questionnaire/answers/6.5", cookie, { value: ["Yoga"] })).status, 200);
  });

  test("the earlier conversation's own routes do not exist", async () => {
    const cookie = await patient("+919811200003");
    assert.equal((await call("POST", "/questionnaire/understand", cookie, { text: "my lower back hurts", lang: "en" })).status, 404);
    assert.equal((await call("GET", "/questionnaire/profile", cookie)).status, 404);
    assert.equal((await call("PUT", "/questionnaire/profile/extra/x.side", cookie, { text: "left" })).status, 404);
    const state = (await (await call("GET", "/questionnaire", cookie)).json()) as State;
    assert.deepEqual(state.answers, {}, "and nothing was saved");
  });
});
