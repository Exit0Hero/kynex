import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, describe, test } from "node:test";

// The sign-up with the project head's 12 questions (approved and switched on 23 Dec 2026): what is asked, what is
// saved, the two safety rules for the test build, and the questions the app asks later on Home.
delete process.env.DATABASE_URL;
// This fork has no open testing (CLAUDE.md): only listed numbers get the fixed code, and only the ready-made demo
// numbers are test accounts. Numbers this file signs in with are listed here.
process.env.TEST_MOBILE_NUMBERS = "+919811300001,+919811300002,+919811300003,+919811300004,+919811300005,+919811300006,+919811300007,+919811300011,+919811300012,+919811300013,+919811300014,+919811300015,+919811300021,+919811300022,+919811300023,+919811300024,+919811300025,+919811300031,+919811300032"; // 31 and 32: upstream signed 21 and 22 in twice, which only open testing allowed
delete process.env.SMS_PROVIDER;
delete process.env.GEMINI_API_KEY;
process.env.KYNEX_NEW_SIGNUP = "twelve"; // the 12-question sign-up is opt-in in this fork (questionnaire/switch.ts)
process.env.KYNEX_SAFETY_CHECK = "on"; // these checks cover the safety questions too; without them: safety-not-asked.test.ts
process.env.LOCAL_DB_DIR = "memory://";
process.env.DEMO_PASSWORD = "test-password-123";
process.env.SIGN_IN_LIMIT = "1000";

const { createApp } = await import("../src/app.ts");
const { prepareDatabase } = await import("../src/setup.ts");
const T = await import("../src/questionnaire/twelve.ts");
const U = await import("../src/questionnaire/understand12.ts");

/** Owner, 29 Dec 2026: age comes only from the date of birth on the profile (test patients are born 1 May 1980). */
const DOB_AGE = (() => { const t = new Date(); return t.getFullYear() - 1980 - (t.getMonth() < 4 ? 1 : 0); })();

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
  return cookie;
}
interface Q {
  id: string;
  n: number;
  kind: string;
  options: string[];
  groups: { title: string; options: string[] }[];
  none: string | null;
  safety: boolean;
}
interface State {
  version: number;
  questions: Q[];
  answers: Record<string, unknown>;
  next: string | null;
  about: { gender: string | null; age: number | null; heightCm: number | null; weightKg: number | null };
  aboutDone: boolean;
  stop: { questionId: string; kind: string } | null;
  done: boolean;
}
const get = async (cookie: string) => (await (await call("GET", "/signup12", cookie)).json()) as State;
const put = (cookie: string, id: string, value: unknown) => call("PUT", `/signup12/answers/${id}`, cookie, { value });
const say = async (cookie: string, text: string, focus?: string, lang = "en") => (await (await call("POST", "/signup12/said", cookie, { text, lang, focus })).json()) as { state: State; heard: { keys: string[]; ack: string } };
const LOW = "Low: some discomfort";
/** A knee patient's answers to everything after question 1, none of them worrying. */
const REST: [string, unknown][] = [
  ["s2", ["None of these"]],
  ["s3", "No"],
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

describe("the 12 questions, as they are defined", () => {
  const q = (answers: Record<string, unknown>, id: string) => T.twelveFor(answers).find((x) => x.id === id)!;

  test("there are exactly twelve, in order, and questions 2 and 3 are the safety questions", () => {
    const all = T.twelveFor({});
    assert.deepEqual(all.map((x) => x.id), ["s1", "s2", "s3", "s4", "s5", "s6", "s7", "s8", "s9", "s10", "s11", "s12"]);
    assert.deepEqual(all.filter((x) => x.safety).map((x) => x.id), ["s2", "s3"]);
    assert.deepEqual(q({}, "s1").options, ["Neck", "Upper back", "Lower back", "Hip", "Shoulder", "Knee", "Elbow", "Wrist", "Ankle"]);
    assert.equal(q({}, "s2").options.length, 10, "nine lines and None of these");
    assert.deepEqual(q({}, "s4").options, ["Less than 2 weeks", "2 to 6 weeks", "6 weeks to 3 months", "3 to 12 months", "More than a year"]);
    assert.deepEqual(q({}, "s9").options, ["Comes and goes", "Always there"]);
    assert.ok(q({}, "s10").options.includes("Other medicines"));
    assert.equal(T.LEVELS.length, 4);
  });

  test("question 3 is a short list for each spine area ticked, and yes or no for joints", () => {
    assert.deepEqual(q({ s1: [{ place: "Knee" }] }, "s3").options, ["Yes", "No"]);
    assert.deepEqual(q({ s1: [{ place: "Lower back" }] }, "s3").options, ["Leg pain", "Leg numbness or tingling", "Leg weakness", "Difficulty walking distances", "None of these"]);
    const both = q({ s1: [{ place: "Lower back" }, { place: "Neck" }, { place: "Knee" }] }, "s3");
    assert.deepEqual(both.groups.map((g) => g.title), ["Neck", "Lower back"]);
    assert.equal(both.options.length, 4 + 4 + 1);
  });

  test("question 5 uses the neck's and the upper back's own lists, and the general list for the lower back and joints", () => {
    assert.deepEqual(q({ s1: [{ place: "Neck" }] }, "s5").options, ["Looking up", "Looking down", "Turning my head", "Staying in one position for long", "Lying down or sleeping", "None of these"]);
    assert.deepEqual(q({ s1: [{ place: "Upper back" }] }, "s5").options, ["Sitting for long", "Bending forward", "Twisting", "Deep breathing", "None of these"]);
    assert.deepEqual(q({ s1: [{ place: "Knee" }] }, "s5").options, [...T.MOVES, "None of these"]);
    assert.deepEqual(q({ s1: [{ place: "Neck" }, { place: "Knee" }] }, "s5").groups.map((g) => g.title), ["Neck", "Knee"]);
    assert.deepEqual(q({}, "s6").options, [...T.MOVES, "None of these"], "question 6 is the same list for everyone");
  });

  test("an answer must be one the question offers, and None is never ticked with another", () => {
    const s1 = q({}, "s1");
    assert.equal(T.check12(s1, [{ place: "Knee", level: LOW }]).ok, true);
    assert.equal(T.check12(s1, [{ place: "Knee" }]).ok, false, "a place needs its level");
    assert.equal(T.check12(s1, [{ place: "Lower back", level: LOW }]).ok, false, "a spine place needs its exact spot");
    assert.equal(T.check12(s1, [{ place: "Lower back", spot: "Head or face", level: LOW }]).ok, false, "the spot must belong to the place");
    assert.equal(T.check12(s1, [{ place: "Mid back", level: LOW }]).ok, false);
    assert.equal(T.check12(s1, [{ place: "Lower back" }], true).ok, true, "while talking, the spot and level may come next");
    assert.equal(T.check12(q({}, "s2"), ["Loss of balance", "None of these"]).ok, false);
    assert.equal(T.check12(q({}, "s12"), ["Diabetes", "Malaria"]).ok, false);
    assert.equal(T.check12(q({}, "s9"), "Stays for a long time").ok, false);
  });

  test("the two safety rules of the test build, and nothing else stops anyone", () => {
    const s2 = q({}, "s2");
    assert.deepEqual(T.safety12(s2, [T.BLADDER]), { kind: "urgent_call", stop: true });
    assert.deepEqual(T.safety12(s2, ["Loss of balance", T.NUMB]), { kind: "urgent_call", stop: true });
    for (const line of T.Q2.filter((l) => l !== T.BLADDER && l !== T.NUMB)) assert.deepEqual(T.safety12(s2, [line]), { kind: "alert", stop: false }, line);
    assert.equal(T.safety12(s2, ["None of these"]), null);
    assert.deepEqual(T.safety12(q({ s1: [{ place: "Lower back" }] }, "s3"), ["Leg weakness"]), { kind: "alert", stop: false });
    assert.deepEqual(T.safety12(q({}, "s3"), "Yes"), { kind: "alert", stop: false });
    assert.equal(T.safety12(q({}, "s3"), "No"), null);
    for (const x of T.twelveFor({}).filter((x) => !x.safety)) assert.equal(T.safety12(x, x.options), null, `${x.id} never raises a flag`);
  });

  test("no condition, percentage, severity or number of weeks is worked out anywhere in the 12", async () => {
    const { readFileSync } = await import("node:fs");
    for (const file of ["../src/questionnaire/twelve.ts", "../src/routes/signup12.ts"]) {
      const code = readFileSync(new URL(file, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
      assert.doesNotMatch(code, /diagnos|spine ?age|severity|percent|probab|weeks? of treatment|success rate|95/i, file);
    }
  });
});

describe("answering the 12 on the screen", () => {
  test("a new patient starts at About you and question 1, with nothing saved", async () => {
    const cookie = await patient("+919811300001");
    const s = await get(cookie);
    assert.equal(s.version, T.TWELVE_VERSION);
    assert.equal(s.questions.length, 12);
    assert.equal(s.next, "s1");
    assert.equal(s.aboutDone, false);
    assert.deepEqual(s.answers, {});
    assert.equal(s.done, false);
  });

  test("About you is entered directly: gender, height and weight; age is the profile's date of birth", async () => {
    const cookie = await patient("+919811300002");
    // Fork (owner, 29 Dec 2026): a separate age is never taken; the date of birth (18 and over, checked on the profile) stands.
    assert.equal((await call("PUT", "/signup12/about", cookie, { age: 12 })).status, 200, "a sent age is ignored");
    assert.equal((await get(cookie)).about.age, DOB_AGE, "and changes nothing");
    assert.equal((await call("PUT", "/signup12/about", cookie, { heightCm: 20 })).status, 400);
    assert.equal((await call("PUT", "/signup12/about", cookie, { gender: "robot" })).status, 400);
    const res = await call("PUT", "/signup12/about", cookie, { gender: "other", age: 52, heightCm: 160, weightKg: 70 });
    assert.equal(res.status, 200);
    const s = (await res.json()) as State;
    assert.deepEqual({ gender: s.about.gender, age: s.about.age, heightCm: s.about.heightCm, weightKg: s.about.weightKg }, { gender: "other", age: DOB_AGE, heightCm: 160, weightKg: 70 });
    assert.equal(s.aboutDone, true);
    assert.equal(s.next, "s1", "About you is not one of the 12");
  });

  test("a knee patient goes through all twelve and finishes", async () => {
    const cookie = await patient("+919811300003");
    await call("PUT", "/signup12/about", cookie, { gender: "female", age: 52, heightCm: 160, weightKg: 70 });
    assert.equal((await call("POST", "/signup12/finish", cookie)).status, 400, "not before the questions are answered");
    assert.equal((await put(cookie, "s1", [{ place: "Knee", spot: "One side", level: LOW }])).status, 400, "a knee has no exact spot");
    assert.equal((await put(cookie, "s1", [{ place: "Knee", level: LOW }])).status, 200);
    let s = await get(cookie);
    assert.deepEqual(s.questions.find((q) => q.id === "s3")!.options, ["Yes", "No"]);
    for (const [id, value] of REST) {
      assert.equal(s.next, id, `${id} is asked next`);
      const res = await put(cookie, id, value);
      assert.equal(res.status, 200, `${id}: ${await res.clone().text()}`);
      s = (await res.json()) as State;
    }
    assert.equal(s.next, null);
    assert.equal(s.stop, null);
    assert.equal((await call("POST", "/signup12/finish", cookie)).status, 200);
    assert.equal((await get(cookie)).done, true);
    const me = (await (await call("GET", "/auth/me", cookie)).json()) as { questionnaireNeeded?: boolean; user?: { questionnaireNeeded?: boolean } };
    assert.notEqual(me.questionnaireNeeded ?? me.user?.questionnaireNeeded, true, "the sign-up is not asked again");
  });

  test("two places ticked: the exact spot is needed for the back, and questions 3 and 5 show a list for each", async () => {
    const cookie = await patient("+919811300004");
    assert.equal((await put(cookie, "s1", [{ place: "Lower back", level: LOW }, { place: "Neck", spot: "One side", level: LOW }])).status, 400, "the lower back needs its spot");
    const res = await put(cookie, "s1", [
      { place: "Lower back", spot: "Spreads below the knee", level: "I can't do my regular activities" },
      { place: "Neck", spot: "One side", level: LOW },
    ]);
    assert.equal(res.status, 200);
    const s = (await res.json()) as State;
    const s3 = s.questions.find((q) => q.id === "s3")!;
    assert.deepEqual(s3.groups.map((g) => g.title), ["Neck", "Lower back"]);
    assert.ok(s3.options.includes("Both hands affected") && s3.options.includes("Leg weakness") && s3.none === "None of these");
    const s5 = s.questions.find((q) => q.id === "s5")!;
    assert.deepEqual(s5.groups.map((g) => g.title), ["Neck", "Lower back"]);
    assert.equal((await put(cookie, "s3", ["Leg pain", "Headaches"])).status, 200);
    assert.equal((await put(cookie, "s3", ["Leg pain", "None of these"])).status, 400);
    assert.equal((await put(cookie, "s5", ["Looking down", "Sitting"])).status, 200);
  });

  test("when question 1 changes, questions 3 and 5 keep only what they still offer", async () => {
    const cookie = await patient("+919811300005");
    await put(cookie, "s1", [{ place: "Lower back", spot: "One side", level: LOW }, { place: "Neck", spot: "One side", level: LOW }]);
    await put(cookie, "s3", ["Leg pain", "Headaches"]);
    await put(cookie, "s5", ["Looking down", "Sitting"]);
    let s = (await (await put(cookie, "s1", [{ place: "Lower back", spot: "One side", level: LOW }])).json()) as State;
    assert.deepEqual(s.answers.s3, ["Leg pain"]);
    assert.deepEqual(s.answers.s5, ["Sitting"]);
    s = (await (await put(cookie, "s1", [{ place: "Knee", level: LOW }])).json()) as State;
    assert.equal(s.answers.s3, undefined, "the list answer does not fit the yes or no question, so it is asked again");
    assert.deepEqual(s.answers.s5, ["Sitting"]);
  });

  test("a worrying answer: bladder or numbness stops the sign-up; any other is saved and the sign-up goes on", async () => {
    const calm = await patient("+919811300006");
    await put(calm, "s1", [{ place: "Knee", level: LOW }]);
    let s = (await (await put(calm, "s2", ["Fever, chills or night sweats", "Loss of balance"])).json()) as State;
    assert.equal(s.stop, null, "flagged for the physio, not stopped");
    assert.equal(s.next, "s3");

    const urgent = await patient("+919811300007");
    await put(urgent, "s1", [{ place: "Knee", level: LOW }]);
    s = (await (await put(urgent, "s2", ["A change in bladder or bowel control"])).json()) as State;
    assert.deepEqual(s.stop, { questionId: "s2", kind: "urgent_call" });
    assert.equal((await put(urgent, "s2", ["None of these"])).status, 409, "changing the answer does not clear the stop");
    assert.equal((await put(urgent, "s4", "More than a year")).status, 409);
    assert.equal((await call("POST", "/signup12/said", urgent, { text: "it is fine now", lang: "en" })).status, 409);
    assert.equal((await call("POST", "/signup12/finish", urgent)).status, 409);
  });
});

describe("answering the 12 by talking", () => {
  test("one answer fills several questions, and what is known is not asked again", async () => {
    const cookie = await patient("+919811300011");
    let r = await say(cookie, "It started like 6 years back. I was lifting some weights, and I cranked my low back. After that I've gone for multiple therapies, but nothing's really worked.", "s1");
    assert.deepEqual(r.state.answers.s1, [{ place: "Lower back" }]);
    assert.equal(r.state.answers.s4, "More than a year");
    assert.deepEqual(r.state.answers.s7, ["Lifting"]);
    assert.match(r.heard.ack, /^6 years is a long time, and I'm sorry nothing has helped yet\.$/);
    assert.equal(r.state.next, "s1", "the exact spot and the level are still to come");
    r = await say(cookie, "one side", "s1");
    assert.deepEqual(r.state.answers.s1, [{ place: "Lower back", spot: "One side" }]);
    r = await say(cookie, "some things are hard to do", "s1");
    assert.deepEqual(r.state.answers.s1, [{ place: "Lower back", spot: "One side", level: "Some things are hard to do" }]);
    assert.equal(r.state.next, "s2");
  });

  test("the safety questions are never filled from what is said", async () => {
    const cookie = await patient("+919811300012");
    await put(cookie, "s1", [{ place: "Lower back", spot: "One side", level: LOW }]);
    for (const [text, focus] of [["no, nothing like that", "s2"], ["yes I have fever and I lost weight", "s2"], ["none of these", "s2"], ["leg pain", "s3"], ["I have numbness around my private parts", undefined]] as [string, string | undefined][]) {
      const r = await say(cookie, text, focus);
      assert.equal(r.state.answers.s2, undefined, text);
      assert.equal(r.state.answers.s3, undefined, text);
      assert.equal(r.state.stop, null, text);
    }
  });

  test("a no is not saved as a yes, and words Kynex cannot place are asked again", async () => {
    const cookie = await patient("+919811300013");
    await put(cookie, "s1", [{ place: "Knee", level: LOW }]);
    let r = await say(cookie, "No surgery, and nobody has advised surgery", "s11");
    assert.equal(r.state.answers.s11, "No surgery");
    r = await say(cookie, "my mother has diabetes, not me", "s12");
    assert.equal(r.state.answers.s12, undefined);
    r = await say(cookie, "hmm what do you mean", "s9");
    assert.equal(r.state.answers.s9, undefined);
    assert.deepEqual(r.heard.keys, []);
    assert.match(r.heard.ack, /^I did not catch that/);
  });

  test("what is said beyond the 12 is kept, so the app does not ask it later", async () => {
    const cookie = await patient("+919811300014");
    const r = await say(cookie, "I am 52 years old, 160 cm and 70 kg. I want to walk to the temple again and I can exercise 4 days a week.", "1.3");
    assert.deepEqual({ age: r.state.about.age, h: r.state.about.heightCm, w: r.state.about.weightKg }, { age: DOB_AGE, h: 160, w: 70 }); // age: the date of birth stands over a spoken age
    const sheet = (await (await call("GET", "/questionnaire", cookie)).json()) as { answers: Record<string, unknown> };
    assert.deepEqual(sheet.answers["7.1"], { choice: "Walk to the temple" });
    assert.equal(sheet.answers["7.3"], "4 days");
    assert.equal(r.state.answers.s4, undefined, "an age is not how long it has hurt");
  });

  test("Hinglish is understood, and an answer by tap replaces one that was said", async () => {
    const cookie = await patient("+919811300015");
    let r = await say(cookie, "meri kamar mein dard hai, do hafte se", "s1", "hi");
    assert.deepEqual(r.state.answers.s1, [{ place: "Lower back" }]);
    assert.equal(r.state.answers.s4, "2 to 6 weeks");
    r = (await (await put(cookie, "s4", "Less than 2 weeks")).json()) as unknown as typeof r;
    assert.equal((await get(cookie)).answers.s4, "Less than 2 weeks");
  });
});

describe("own words, and two answers where one fits (round style, approved 24 Dec 2026)", () => {
  const q = (answers: Record<string, unknown>, id: string) => T.twelveFor(answers).find((x) => x.id === id)!;
  test("questions 5, 6 and 7 take one answer in the patient's own words; no other question does", () => {
    for (const x of T.twelveFor({})) assert.equal(x.other, ["s5", "s6", "s7"].includes(x.id), x.id);
    const s5 = q({}, "s5");
    assert.deepEqual(T.check12(s5, ["Sitting", { other: "  Climbing   stairs " }]), { ok: true, value: ["Sitting", { other: "Climbing stairs" }] });
    assert.equal(T.check12(s5, [{ other: "a" }, { other: "b" }]).ok, false);
    assert.equal(T.check12(s5, [{ other: " " }]).ok, false);
    assert.equal(T.check12(s5, [{ other: "x".repeat(101) }]).ok, false);
    assert.equal(T.check12(s5, ["None of these", { other: "Driving" }]).ok, false);
    assert.equal(T.check12(q({}, "s2"), [{ other: "Driving" }]).ok, false, "never on a safety question");
    assert.ok(T.complete(s5, [{ other: "Driving" }]));
  });

  test("a choice read out in Hindi just as the screen shows it is that choice, and a late \"that is all\" is not a none", () => {
    const a = { s1: [{ place: "Lower back", spot: "One side", level: LOW }] };
    const got = (text: string, id: import("../src/questionnaire/twelve.ts").Id12, labels = {}) => U.apply12(U.understand12(text, "hi", a, id, labels), a).find((x) => x.id === id)?.value;
    const labels = { "Less than 2 weeks": "2 हफ़्ते से कम", "6 weeks to 3 months": "6 हफ़्ते से 3 महीने" };
    assert.equal(got("2 हफ़्ते से कम", "s4", labels), "Less than 2 weeks");
    assert.equal(got("6 हफ़्ते से 3 महीने", "s4", labels), "6 weeks to 3 months");
    assert.equal(U.closer12("6 हफ़्ते से 3 महीने", "s4", labels), null);
    for (const id of ["s5", "s6", "s7", "s12"] as const) {
      for (const t of ["no, that is all", "nothing else", "bas", "नहीं, बस इतना ही"]) assert.equal(got(t, id), undefined, `${id} ${t}`);
      assert.deepEqual(got("no", id), ["None of these"]);
      assert.deepEqual(got("none of these", id), ["None of these"]);
    }
    assert.deepEqual(U.apply12(U.understand12("कमर में एक तरफ़ दर्द है", "hi", {}, "s1"), {})[0]?.value, [{ place: "Lower back", spot: "One side" }]);
  });

  test("what is not on the list is kept in their words, and a no ends the list without clearing it", async () => {
    const cookie = await patient("+919811300021");
    await put(cookie, "s1", [{ place: "Lower back", spot: "One side", level: LOW }]);
    const more = async (text: string) => (await (await call("POST", "/signup12/said", cookie, { text, lang: "en", focus: "s5", more: true })).json()) as { state: State; heard: { keys: string[]; ack: string; done: boolean } };
    let r = await say(cookie, "Sitting in the car, climbing stairs, and when I lift my grandson", "s5");
    assert.deepEqual(r.state.answers.s5, ["Sitting", "Carrying weight", { other: "Climbing stairs" }]);
    r = await more("and driving");
    assert.deepEqual(r.state.answers.s5, ["Sitting", "Carrying weight", { other: "Climbing stairs, driving" }]);
    const end = await more("no, that's all");
    assert.equal(end.heard.done, true);
    assert.deepEqual(end.heard.keys, []);
    assert.deepEqual(end.state.answers.s5, ["Sitting", "Carrying weight", { other: "Climbing stairs, driving" }]);
    await put(cookie, "s1", [{ place: "Neck", spot: "One side", level: LOW }]);
    assert.deepEqual((await get(cookie)).answers.s5, [{ other: "Climbing stairs, driving" }], "their own words stay when the list changes");
  });

  test("own words are never taken from a no, from somebody else, or from words that name nothing", async () => {
    const { understand12 } = await import("../src/questionnaire/understand12.ts");
    for (const text of ["not climbing stairs", "my mother has trouble climbing stairs", "I don't know", "in the morning", "nothing", "resting helps, climbing stairs hurts", "मुझे सीढ़ियाँ चढ़ने से दर्द नहीं होता"]) {
      const got = understand12(text, "en", {}, "s5").find((f) => f.id === "s5")?.value;
      assert.ok(!Array.isArray(got) || !got.some(T.isOwn), text);
    }
  });

  test("two answers where only one fits: neither is saved, both are offered, and their words are kept", async () => {
    const cookie = await patient("+919811300022");
    const r = (await say(cookie, "It started three weeks ago, but I first had it a couple of years ago", "s4")) as unknown as { state: State; heard: { closer: unknown } };
    assert.deepEqual(r.heard.closer, { id: "s4", options: ["2 to 6 weeks", "More than a year"] });
    assert.equal(r.state.answers.s4, undefined);
    assert.equal((await say(cookie, "more than a year", "s4")).state.answers.s4, "More than a year");
    const { closer12 } = await import("../src/questionnaire/understand12.ts");
    assert.deepEqual(closer12("it got better and then worse again", "s8"), ["Got better", "Got worse"]);
    assert.deepEqual(closer12("it comes and goes but sometimes it is there all the time", "s9"), ["Comes and goes", "Always there"]);
    for (const [t, f] of [["6 weeks to 3 months", "s4"], ["two or three months", "s4"], ["not better, worse", "s8"], ["it comes and goes", "s9"], ["sitting and bending", "s5"]] as [string, "s4"][]) assert.equal(closer12(t, f), null, t);
  });

  test("more than a year is more than a year", async () => {
    const { understand12 } = await import("../src/questionnaire/understand12.ts");
    for (const [text, band] of [["more than a year", "More than a year"], ["over a year", "More than a year"], ["ek saal se zyada", "More than a year"], ["6 weeks to 3 months", "6 weeks to 3 months"], ["1 year", "3 to 12 months"], ["6 months", "3 to 12 months"]] as const) {
      assert.equal(understand12(text, "en", {}, "s4").find((f) => f.id === "s4")?.value, band, text);
    }
  });
});

describe("the questions asked later, on Home", () => {
  const later = async (cookie: string) => ((await (await call("GET", "/signup12/later", cookie)).json()) as { card: { id: string; prompt: string; options: string[] } | null }).card;
  async function finished(mobile: string) {
    const cookie = await patient(mobile);
    await call("PUT", "/signup12/about", cookie, { gender: "male", age: 40, heightCm: 170, weightKg: 75 });
    await put(cookie, "s1", [{ place: "Knee", level: LOW }]);
    for (const [id, value] of REST) await put(cookie, id, value);
    assert.equal((await call("POST", "/signup12/finish", cookie)).status, 200);
    return cookie;
  }

  /** Someone who has also done the detailed assessment, yesterday: Home then asks the few questions left. */
  async function assessed(mobile: string) {
    const cookie = await finished(mobile);
    const D = await import("../src/questionnaire/detailed.ts");
    for (const q of D.detailedFor({})) {
      const options = q.id === "7.1" ? ["Walk to the temple"] : q.id === "4.7" ? ["No, I sleep well"] : q.options;
      const value = q.kind === "number" ? 3 : q.kind === "goal" ? { choice: options[0] } : q.kind === "many" ? [q.none ?? options[0]] : options[0];
      assert.equal((await call("PUT", `/detailed/answers/${q.id}`, cookie, { value })).status, 200, q.id);
    }
    const { getDb, schema } = await import("@kynex/db");
    const { eq } = await import("drizzle-orm");
    const { db } = await getDb();
    const [u] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.mobile, mobile));
    await db.update(schema.questionnaireAnswers).set({ answeredAt: new Date(Date.now() - 86_400_000) }).where(eq(schema.questionnaireAnswers.userId, u!.id));
    return cookie;
  }

  test("nothing is asked before the sign-up is finished", async () => {
    const cookie = await patient("+919811300031");
    assert.equal(await later(cookie), null);
  });

  test("the first card asks about exercise days; once answered, nothing more is asked that day", async () => {
    const cookie = await assessed("+919811300032");
    const card = await later(cookie);
    assert.equal(card?.id, "7.3");
    assert.ok(card!.options.length > 2);
    assert.equal((await call("PUT", "/questionnaire/answers/7.3", cookie, { value: card!.options[0] })).status, 200);
    assert.equal(await later(cookie), null, "at most one a day");
  });

  test("a finish that cannot go through names the question in plain words, never by a code", async () => {
    const cookie = await patient("+919811300025");
    await call("PUT", "/signup12/about", cookie, { gender: "male", age: 40, heightCm: 170, weightKg: 75 });
    await put(cookie, "s1", [{ place: "Knee", level: LOW }]);
    for (const [id, value] of REST.filter(([id]) => id !== "s9")) await put(cookie, id, value);
    const res = await call("POST", "/signup12/finish", cookie);
    assert.equal(res.status, 400);
    const body = (await res.json()) as { error: string; missing: string };
    assert.equal(body.missing, "s9");
    assert.match(body.error, /^One question still needs an answer: “Does your pain come and go, or is it always there\?”$/);
    assert.doesNotMatch(body.error, /\bs9\b|Question \d/);
    // The earlier sign-up says it the same way.
    const old = await call("POST", "/questionnaire/finish", cookie);
    const oldBody = (await old.json()) as { error: string; missing: string };
    assert.equal(old.status, 400);
    assert.match(oldBody.error, /^One question still needs an answer: “.+”$/);
    assert.doesNotMatch(oldBody.error, /\d\.\d/);
    assert.match(oldBody.missing, /^\d+\.\d+$/);
  });

  test("Not now puts the question off, and it is not asked again that day", async () => {
    const cookie = await assessed("+919811300023");
    assert.equal((await later(cookie))?.id, "7.3");
    assert.equal((await call("POST", "/signup12/later/not-now", cookie)).status, 200);
    assert.equal(await later(cookie), null);
  });

  test("a question answered aloud at sign-up is never asked on a card", async () => {
    const cookie = await patient("+919811300024");
    await call("PUT", "/signup12/about", cookie, { gender: "male", age: 40, heightCm: 170, weightKg: 75 });
    await say(cookie, "I can exercise 3 days a week, in the morning", "s1");
    await put(cookie, "s1", [{ place: "Knee", level: LOW }]);
    for (const [id, value] of REST) await put(cookie, id, value);
    await call("POST", "/signup12/finish", cookie);
    // Both were answered today, so today there is no card at all; and neither is on the list of what is left.
    assert.equal(await later(cookie), null);
    const sheet = (await (await call("GET", "/questionnaire", cookie)).json()) as { answers: Record<string, unknown> };
    assert.equal(sheet.answers["7.3"], "3 days (recommended)");
    assert.equal(sheet.answers["7.4"], "Morning");
  });
});
