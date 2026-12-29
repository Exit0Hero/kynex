import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, describe, test } from "node:test";

// The sign-up conversation as the test app runs it (approved 23 Dec 2026): the patient's own words, typed or
// spoken, go to one place; everything they answer is saved in one go and never asked again. No AI service here:
// the key is taken away, so these run on the rules alone and give the same result every time.
delete process.env.DATABASE_URL;
// This fork has no open testing (CLAUDE.md): only listed numbers get the fixed code, and only the ready-made demo
// numbers are test accounts. Numbers this file signs in with are listed here.
process.env.TEST_MOBILE_NUMBERS = "+919811100001,+919811100002,+919811100003,+919811100004,+919811100005";
delete process.env.SMS_PROVIDER;
delete process.env.GEMINI_API_KEY;
process.env.KYNEX_NEW_SIGNUP = "conversation"; // the earlier conversation, kept only so these checks keep running (see questionnaire/switch.ts)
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
  // A profile with no date of birth: in this fork the server takes that only while the 12-question sign-up is on
  // (routes/me.ts), so it is saved under that setting and the conversation setting is put back straight after.
  process.env.KYNEX_NEW_SIGNUP = "twelve";
  try {
    assert.equal((await call("PUT", "/me/profile", cookie, { displayName: "Asha Verma", dateOfBirth: "1980-05-01", city: "Mumbai", language: "en", gender: "female" })).status, 200);
  } finally {
    process.env.KYNEX_NEW_SIGNUP = "conversation";
  }
  return cookie;
}
type Profile = { said: Record<string, { text: string; words: string }>; extras: { key: string; text: string; words: string }[]; unsure: { id: string; words: string; text: string; about: string }[] };
type Reply = { state: { answers: Record<string, unknown>; questions: { questionId: string }[] }; profile: Profile; heard: { keys: string[]; ack: string; by: string } };
const say = async (cookie: string, text: string, focus?: string) => {
  const res = await call("POST", "/questionnaire/understand", cookie, { text, lang: "en", focus });
  assert.equal(res.status, 200);
  return (await res.json()) as Reply;
};

const SAID =
  "It started like 6 years back. I was lifting some weights, and I cranked my low back. After that I've gone for multiple therapies, multiple kinds of treatments, DSAs and everything, but nothing's really worked. I do try to exercise, but it just starts to pain a lot more.";

describe("the sign-up conversation", () => {
  test("one answer fills many things, and builds the profile in the patient's own words", async () => {
    const cookie = await patient("+919811100001");
    const r = await say(cookie, SAID, "2.3");
    assert.deepEqual(r.state.answers["2.1"], ["Lower back"]);
    assert.equal(r.state.answers["2.3"], "More than a year");
    assert.equal(r.state.answers["2.4"], "Suddenly, after lifting or bending");
    assert.deepEqual(r.state.answers["6.5"], ["Other treatments"]);
    assert.deepEqual(r.state.answers["6.1"], ["Other test"]);
    assert.equal(r.heard.by, "rules");
    assert.match(r.heard.ack, /6 years is a long time/);
    assert.equal(r.profile.said["2.3"]!.text, "6 years");
    assert.match(r.profile.said["2.3"]!.words, /6 years back/);
    assert.deepEqual(Object.fromEntries(r.profile.extras.map((x) => [x.key, x.text])), { "x.exercise": "worse", "x.helped": "nothing", "x.test": "DSA" });
    assert.equal(r.profile.unsure.length, 1, "the word Kynex does not know is asked about");
    assert.equal(r.profile.unsure[0]!.words, "DSAs");

    // The profile is the same when read again, and what was answered stays answered.
    const again = (await (await call("GET", "/questionnaire/profile", cookie)).json()) as Profile;
    assert.deepEqual(again, r.profile);
    const state = (await (await call("GET", "/questionnaire", cookie)).json()) as Reply["state"];
    for (const id of ["2.1", "2.3", "2.4", "6.5"]) assert.notEqual(state.answers[id], undefined, `${id} is not asked again`);
  });

  test("the patient can say no to a guess, and correct anything", async () => {
    const cookie = await patient("+919811100002");
    const r = await say(cookie, SAID);
    const no = (await (await call("POST", `/questionnaire/profile/unsure/${r.profile.unsure[0]!.id}`, cookie, { yes: false })).json()) as Profile;
    assert.equal(no.unsure.length, 0);
    assert.ok(!no.extras.some((x) => x.key === "x.test"), "a no takes the guess away");
    const cleared = (await (await call("GET", "/questionnaire", cookie)).json()) as Reply["state"];
    assert.equal(cleared.answers["6.1"], undefined, "and the \"another test\" choice it had ticked");
    assert.equal((await call("POST", "/questionnaire/profile/unsure/not-an-id", cookie, { yes: true })).status, 404);

    // A choice picked by touch replaces the words the earlier answer came from.
    assert.equal((await call("PUT", "/questionnaire/answers/2.3", cookie, { value: "3 to 12 months" })).status, 200);
    const after = (await (await call("GET", "/questionnaire/profile", cookie)).json()) as Profile;
    assert.equal(after.said["2.3"], undefined);
    assert.notEqual(after.said["2.4"], undefined);

    // Something no question asks is corrected in the patient's words, or removed.
    const side = (await (await call("PUT", "/questionnaire/profile/extra/x.eases", cookie, { text: "lying down helps" })).json()) as Profile;
    assert.ok(side.extras.some((x) => x.key === "x.eases" && x.text === "lying down helps"));
    const gone = (await (await call("PUT", "/questionnaire/profile/extra/x.eases", cookie, { text: "" })).json()) as Profile;
    assert.ok(!gone.extras.some((x) => x.key === "x.eases"));
    assert.equal((await call("PUT", "/questionnaire/profile/extra/x.madeup", cookie, { text: "x" })).status, 404);
    assert.equal((await call("PUT", "/questionnaire/profile/extra/x.exercise", cookie, { text: "cures everything" })).status, 400, "only the fixed choices");
    assert.equal((await call("PUT", "/questionnaire/profile/extra/x.side", cookie, { text: "left" })).status, 200);
  });

  test("safety questions are never filled from what the patient says", async () => {
    const cookie = await patient("+919811100003");
    const r = await say(cookie, "I have numbness in both legs and around my private parts", "2.8");
    assert.equal(r.state.answers["2.8"], undefined);
    assert.equal(r.heard.keys.length, 0);
    // Asked directly, it is saved, with its safety alert.
    assert.equal((await call("PUT", "/questionnaire/answers/2.8", cookie, { value: ["In both legs"] })).status, 200);
  });

  test("words that say nothing change nothing, and empty or very long words are turned away", async () => {
    const cookie = await patient("+919811100004");
    const r = await say(cookie, "hmm, let me think");
    assert.equal(Object.keys(r.state.answers).length, 0);
    assert.match(r.heard.ack, /did not catch/);
    assert.equal((await call("POST", "/questionnaire/understand", cookie, { text: "" })).status, 400);
    assert.equal((await call("POST", "/questionnaire/understand", cookie, { text: "a".repeat(1501) })).status, 400);
    assert.equal((await call("POST", "/questionnaire/understand", undefined, { text: "my back" })).status, 401);
  });

  test("starting again wipes what Kynex was told", async () => {
    const cookie = await patient("+919999900011"); // Start again is for ready-made test accounts only (routes/me.ts)
    await say(cookie, SAID);
    assert.equal((await call("POST", "/me/start-again", cookie)).status, 200);
    const profile = (await (await call("GET", "/questionnaire/profile", cookie)).json()) as Profile;
    assert.deepEqual(profile, { said: {}, extras: [], unsure: [] });
  });
});
