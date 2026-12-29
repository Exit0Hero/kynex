import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, describe, test } from "node:test";

// The fixes after the phone test of 27 Dec 2026 (approved 28 Dec): what the patient said is kept and read back, a sign
// they mentioned is asked about and never filled in, and one thing marked both worse and better is asked about once.
delete process.env.DATABASE_URL;
// This fork has no open testing (CLAUDE.md): only listed numbers get the fixed code, and only the ready-made demo
// numbers are test accounts. Numbers this file signs in with are listed here.
process.env.TEST_MOBILE_NUMBERS = "+919811308801,+919811308802,+919811308803,+919811308804,+919811308811,+919811308812,+919811308813";
delete process.env.SMS_PROVIDER;
delete process.env.GEMINI_API_KEY;
process.env.KYNEX_NEW_SIGNUP = "twelve"; // the 12-question sign-up is opt-in in this fork (questionnaire/switch.ts)
process.env.KYNEX_SAFETY_CHECK = "on"; // these checks cover the safety questions too; without them: safety-not-asked.test.ts
process.env.LOCAL_DB_DIR = "memory://";
process.env.DEMO_PASSWORD = "test-password-123";
process.env.SIGN_IN_LIMIT = "1000";

const { createApp } = await import("../src/app.ts");
const { prepareDatabase } = await import("../src/setup.ts");
const { getDb, schema } = await import("@kynex/db");
const { legIn, signsIn, spreadIn, SIGNS } = await import("../src/questionnaire/told12.ts");
const T = await import("../src/questionnaire/twelve.ts");
const U = await import("../src/questionnaire/understand12.ts");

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
interface State {
  answers: Record<string, unknown>;
  next: string | null;
  howLong: string | null;
  spread: { limb: string; side: string | null; whole: boolean; end: boolean; feels: string[] } | null;
  told: { line: string; sign: string }[];
  leg: { which: string | null; far: string | null; done: boolean } | null;
  legAsk: boolean;
  clash: { worse: string; better: string } | null;
}
interface Heard {
  state: State;
  heard: { keys: string[]; ack: string; noted: boolean };
}
const said = async (cookie: string, text: string, focus?: string) => {
  const res = await call("POST", "/signup12/said", cookie, { text, lang: "en", focus });
  assert.equal(res.status, 200);
  return (await res.json()) as Heard;
};
const put = async (cookie: string, id: string, body: unknown) => {
  const res = await call("PUT", `/signup12/answers/${id}`, cookie, body);
  assert.equal(res.status, 200, await res.clone().text());
  return (await res.json()) as State;
};
const NUMB_LEG = "So it is basically my lower back and I have this numbness feeling throughout my left leg all the way to my foot.";
const LOWER = [{ place: "Lower back", spot: "Centre, or the whole lower back", level: "Low: some discomfort" }];
const signs = (t: string) => signsIn(t).map((s) => s.sign);

describe("the leg or arm the patient named", () => {
  test("which one, how far down, and what is felt", () => {
    assert.deepEqual(spreadIn(NUMB_LEG), { limb: "leg", side: "left", whole: true, end: true, feels: ["numb"] });
    assert.deepEqual(spreadIn("The pain goes down my right leg"), { limb: "leg", side: "right", whole: true, end: false, feels: ["pain"] });
    assert.deepEqual(spreadIn("Tingling in my left foot"), { limb: "leg", side: "left", whole: false, end: true, feels: ["tingling"] });
    assert.deepEqual(spreadIn("मेरे बाएँ पैर में सुन्नपन है"), { limb: "leg", side: "left", whole: true, end: false, feels: ["numb"] });
    assert.equal(spreadIn("I have pain and numbness in both legs")?.side, "both");
  });
  test("a no, somebody else, a doubt, or the right hand side of the back is never it", () => {
    for (const t of ["No numbness in my leg", "It does not go down my leg", "My leg is fine", "My mother has leg pain", "Maybe some leg pain", "Pain on the right hand side of my back", "I walk on both legs"]) assert.equal(spreadIn(t), null, t);
  });
  test("said again, the side is put right and nothing else is lost", () => {
    assert.deepEqual(spreadIn("Sorry, it is my right leg", spreadIn(NUMB_LEG)), { limb: "leg", side: "right", whole: true, end: true, feels: ["numb"] });
  });
});

describe("does it go down your leg", () => {
  test("which leg and how far, in their own words; a doubt is never taken as an answer", () => {
    const cases: [string, string | null, string | null][] = [
      ["Left leg, to the foot", "left", "foot"],
      ["It goes down both legs to below the knee", "both", "knee"],
      ["My right leg, just the thigh", "right", "thigh"],
      ["from my buttock down to my calf", null, "knee"],
      ["No", "none", null],
      ["No, it does not", "none", null],
      ["It doesn't go down my leg", "none", null],
      ["No, it is the right leg", "right", null],
      ["Not the left, the right", null, null],
      ["It does not go below the knee", null, null],
      ["Maybe the left leg", null, null],
      ["Yes, that's right", null, null],
      ["बाएँ पैर में, पंजे तक", "left", "foot"],
      ["दोनों पैर, घुटने के नीचे तक", "both", "knee"],
      ["पैर में नहीं जाता", "none", null],
      ["daayein pair mein, jaangh tak", "right", "thigh"],
    ];
    for (const [text, which, far] of cases) assert.deepEqual(legIn(text), { which, far }, text);
  });

  test("asked once, after question 1, only when the pain is in the back; what was said is chosen and confirmed", async () => {
    const cookie = await patient("+919811308811");
    const s = (await said(cookie, NUMB_LEG, "s1")).state;
    assert.equal(s.legAsk, false, "question 1 is not finished yet");
    const one = await put(cookie, "s1", { value: LOWER });
    assert.equal(one.legAsk, true);
    assert.deepEqual(one.leg, { which: "left", far: "foot", done: false });
    const yes = await said(cookie, "Yes, that's right", "leg");
    assert.deepEqual(yes.heard.keys, ["leg"]);
    assert.deepEqual(yes.state.leg, { which: "left", far: "foot", done: true });
    assert.equal(yes.state.legAsk, false);
    assert.deepEqual(yes.state.answers.s1, LOWER, "to my foot never adds a place that hurts");
    // Put right later: the answer follows.
    assert.equal((await said(cookie, "Sorry, it is my right leg")).state.leg?.which, "right");
    // "It does not" takes away what was heard, so the two never disagree.
    const no = (await (await call("PUT", "/signup12/leg", cookie, { which: "none", far: null, done: true })).json()) as State;
    assert.equal(no.leg?.which, "none");
    assert.equal(no.spread, null);
  });

  test("one part at a time, and a place away from the back is never asked", async () => {
    const cookie = await patient("+919811308812");
    const knee = await put(cookie, "s1", { value: [{ place: "Knee", level: LOWER[0]!.level }] });
    assert.equal(knee.leg, null);
    assert.equal(knee.legAsk, false);
    assert.equal((await call("PUT", "/signup12/leg", cookie, { which: "left", far: "foot", done: true })).status, 409);
    const spot = await put(cookie, "s1", { value: [{ ...LOWER[0], spot: "Spreads below the knee" }] });
    assert.deepEqual(spot.leg, { which: null, far: "knee", done: false }, "the spot already says how far");
    await put(cookie, "s1", { value: LOWER });
    const half = await said(cookie, "The left one", "leg");
    assert.deepEqual(half.heard.keys, []);
    assert.equal(half.heard.noted, true);
    assert.deepEqual(half.state.leg, { which: "left", far: null, done: false });
    assert.deepEqual((await said(cookie, "To the thigh", "leg")).state.leg, { which: "left", far: "thigh", done: true });
    for (const bad of [{ which: "left", far: null, done: true }, { which: "up", far: null, done: false }, {}]) assert.equal((await call("PUT", "/signup12/leg", cookie, bad)).status, 400);
  });

  test("while talking, a place touched on the body is kept before its spot and level", async () => {
    const cookie = await patient("+919811308813");
    const s = await put(cookie, "s1", { value: [{ place: "Neck" }], partial: true });
    assert.deepEqual(s.answers.s1, [{ place: "Neck" }]);
    assert.equal(s.next, "s1");
    assert.equal((await put(cookie, "s1", { value: [], partial: true })).answers.s1, undefined);
    assert.equal((await call("PUT", "/signup12/answers/s1", cookie, { value: [{ place: "Neck" }] })).status, 400);
  });
});

describe("a safety sign named in passing", () => {
  test("is matched to its own line", () => {
    assert.deepEqual(signs(NUMB_LEG), ["leg-numb"]);
    assert.deepEqual(signs("Pain in my back and numbness in my leg"), ["leg-numb"]);
    assert.deepEqual(signs("I can't walk far"), ["walking"]);
    assert.deepEqual(signs("I can't control my bladder"), ["bladder"]);
    assert.deepEqual(signs("I fell last week"), ["fall"]);
    const lines = [...T.Q2, ...Object.values(T.Q3).flat()];
    for (const line of Object.values(SIGNS)) assert.ok(lines.includes(line), `${line} is a line that is asked`);
  });
  test("a no, a wish, somebody else or long ago is not", () => {
    for (const t of ["No numbness in my leg", "I haven't lost control of my bladder", "There is no problem walking", "I am trying to lose weight, weight loss is my goal", "My father had fever", "I fell six years ago", "Maybe I get dizzy", "My lower back hurts"]) assert.deepEqual(signs(t), [], t);
  });
});

test("the tester's own sentences: how long, what brings it on, and what they can't do", () => {
  const answers = { s1: [{ place: "Lower back", spot: "Centre, or the whole lower back" }] };
  assert.equal(U.understand12("It's been more than six years", "en", answers, "s4")[0]?.text, "more than 6 years");
  assert.equal(U.understand12("6 साल से ज़्यादा हो गए", "hi", answers, "s4")[0]?.text, "6 साल से ज़्यादा");
  assert.equal(U.understand12("about 6 years", "en", answers, "s4")[0]?.text, "6 years");
  const on = U.understand12("Just that the numbness in my leg starts to feel a lot once I'm standing for too long or I'm walking for too long.", "en", answers, "s1");
  assert.deepEqual(on.find((f) => f.id === "s5")?.value, ["Standing", "Walking"]);
  const worse = U.understand12("If I walk for too long or if I'm sitting in a particular place for too long, I can't lie on my stomach as well.", "en", answers, "s5");
  assert.deepEqual(worse[0]?.value, ["Sitting", "Walking", { other: "Lying on my stomach" }]);
  // How it began is still how it began, and "I can't say" names nothing.
  assert.equal(U.understand12("It started when I was lifting a box", "en", answers, "s4").some((f) => f.id === "s5"), false);
  assert.deepEqual(U.understand12("I can't say", "en", answers, "s5"), []);
  assert.deepEqual(U.understand12("I can't sleep", "en", answers, "s6"), [], "what helps is never read from a can't");
});

describe("worse and better", () => {
  test("the same thing on both lists, under either of its names", () => {
    assert.deepEqual(T.clash12({ s5: ["Standing", "Sitting"], s6: ["Standing"] }), { worse: "Standing", better: "Standing" });
    assert.deepEqual(T.clash12({ s5: ["Lying down or sleeping"], s6: ["Lying down"] }), { worse: "Lying down or sleeping", better: "Lying down" });
    assert.equal(T.clash12({ s5: ["Standing"], s6: ["Standing"] }, ["Standing"]), null);
    assert.equal(T.clash12({ s5: [T.NONE], s6: [T.NONE] }), null);
    assert.equal(T.clash12({ s5: ["Sitting"], s6: ["Walking"] }), null);
  });
  test("which is right, from the patient's words; not clear is asked again", () => {
    assert.equal(U.readClash("It makes it worse, not better"), "worse");
    assert.equal(U.readClash("Better"), "better");
    assert.equal(U.readClash("Both"), "both");
    assert.equal(U.readClash("आराम मिलता है"), "better");
    for (const t of ["Standing", "I don't know", "Yes", "Not worse"]) assert.equal(U.readClash(t), null, t);
  });
});

describe("kept through the sign-up", () => {
  test("the phone test of 27 Dec, start to finish", async () => {
    const cookie = await patient("+919811308801");
    const first = await said(cookie, NUMB_LEG, "s1");
    assert.equal(first.state.spread?.side, "left");
    assert.deepEqual(first.state.told, [{ line: "Leg numbness or tingling", sign: "leg-numb" }]);
    assert.equal(first.state.answers.s2, undefined, "nothing is answered from a mention");
    assert.equal(first.state.answers.s3, undefined);

    // Finished on the screen: the leg stays.
    const tapped = await put(cookie, "s1", { value: LOWER });
    assert.equal(tapped.spread?.side, "left");
    assert.equal(tapped.told.length, 1);

    // Something kept while the question asked is still open: never "I did not catch that".
    const other = await said(cookie, "I also get tingling in my left leg, no question about it, and I feel dizzy", "s4");
    assert.equal(other.heard.noted, true);
    assert.doesNotMatch(other.heard.ack, /did not catch/);

    const long = await said(cookie, "It has been more than six years", "s4");
    assert.equal(long.state.answers.s4, "More than a year");
    assert.equal(long.state.howLong, "more than 6 years");
    // Picked by hand afterwards: the words no longer describe it.
    assert.equal((await put(cookie, "s4", { value: "3 to 12 months" })).howLong, null);

    // Taken away when it is not right.
    assert.equal(((await (await call("DELETE", "/signup12/spread", cookie)).json()) as State).spread, null);
  });

  test("tapped or spoken is stored for each safety line, and only for lines that are asked", async () => {
    const cookie = await patient("+919811308802");
    await put(cookie, "s1", { value: LOWER });
    await put(cookie, "s3", { value: ["Leg pain"], how: { "Leg pain": "voice", "Leg weakness": "tap", "Made up": "tap", "Leg numbness or tingling": "guess" } });
    const { db } = await getDb();
    const rows = (await db.select().from(schema.signupSaid)).filter((r) => r.key === "s3.how");
    assert.equal(rows.length, 1);
    assert.deepEqual(JSON.parse(rows[0]!.text), { "Leg pain": "voice", "Leg weakness": "tap" });
    // A changed line never keeps the old record; one that has not changed does.
    await put(cookie, "s3", { value: [T.NONE] });
    const after = (await db.select().from(schema.signupSaid)).filter((r) => r.key === "s3.how");
    assert.deepEqual(after.map((r) => JSON.parse(r.text)), [{ "Leg weakness": "tap" }]);
    // Not for a question that is no safety question.
    await put(cookie, "s4", { value: "Less than 2 weeks", how: { s4: "tap" } });
    assert.equal((await db.select().from(schema.signupSaid)).filter((r) => r.key === "s4.how").length, 0);
  });

  test("standing, both worse and better: asked once, by tap or aloud, and never guessed", async () => {
    const cookie = await patient("+919811308803");
    await put(cookie, "s1", { value: LOWER });
    await put(cookie, "s5", { value: ["Standing", "Sitting"] });
    const clashing = await put(cookie, "s6", { value: ["Standing", "Walking"] });
    assert.deepEqual(clashing.clash, { worse: "Standing", better: "Standing" });
    const unclear = await said(cookie, "Hmm, standing", "clash");
    assert.deepEqual(unclear.heard.keys, []);
    assert.ok(unclear.state.clash);
    const clear = await said(cookie, "It makes it worse", "clash");
    assert.deepEqual(clear.heard.keys, ["clash"]);
    assert.equal(clear.state.clash, null);
    assert.deepEqual(clear.state.answers.s5, ["Standing", "Sitting"]);
    assert.deepEqual(clear.state.answers.s6, ["Walking"]);

    // "Both" is a real answer: kept, and not asked again.
    await put(cookie, "s6", { value: ["Standing"] });
    const both = (await (await call("PUT", "/signup12/clash", cookie, { answer: "both" })).json()) as State;
    assert.equal(both.clash, null);
    assert.deepEqual(both.answers.s6, ["Standing"]);
    assert.equal((await put(cookie, "s6", { value: ["Standing", "Walking"] })).clash, null);
    assert.equal((await call("PUT", "/signup12/clash", cookie, { answer: "maybe" })).status, 400);
  });

  test("when nothing is left of an answer it is asked again, never filled with None", async () => {
    const cookie = await patient("+919811308804");
    await put(cookie, "s1", { value: LOWER });
    await put(cookie, "s5", { value: ["Standing"] });
    await put(cookie, "s6", { value: ["Standing"] });
    const s = (await (await call("PUT", "/signup12/clash", cookie, { answer: "worse" })).json()) as State;
    assert.equal(s.answers.s6, undefined);
    assert.deepEqual(s.answers.s5, ["Standing"]);
  });
});
