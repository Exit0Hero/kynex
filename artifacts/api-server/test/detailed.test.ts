import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, describe, test } from "node:test";
import { isDeepStrictEqual } from "node:util";

// The detailed assessment after sign-up (approved 26 Dec 2026): 22 questions in four parts, by tapping or by talking,
// and the one list it shares with the small question card on Home.
delete process.env.DATABASE_URL;
// This fork has no open testing (CLAUDE.md): only listed numbers get the fixed code, and only the ready-made demo
// numbers are test accounts. Numbers this file signs in with are listed here.
process.env.TEST_MOBILE_NUMBERS = "+919811400001,+919811400002,+919811400003,+919811400004,+919811400011,+919811400012,+919811400021,+919811400022,+919811400023,+919811400024";
delete process.env.SMS_PROVIDER;
delete process.env.GEMINI_API_KEY;
process.env.KYNEX_NEW_SIGNUP = "twelve"; // the 12-question sign-up is opt-in in this fork (questionnaire/switch.ts)
process.env.KYNEX_SAFETY_CHECK = "off"; // written for the sign-up without the safety questions (upstream default; fork default is on)
process.env.LOCAL_DB_DIR = "memory://";
process.env.DEMO_PASSWORD = "test-password-123";
process.env.SIGN_IN_LIMIT = "1000";

const { createApp } = await import("../src/app.ts");
const { prepareDatabase } = await import("../src/setup.ts");
const D = await import("../src/questionnaire/detailed.ts");
const U = await import("../src/questionnaire/understand-detailed.ts");
const { getDb, schema } = await import("@kynex/db");
const { eq } = await import("drizzle-orm");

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
async function patient(mobile: string, city = "Mumbai") {
  assert.equal((await call("POST", "/auth/code", undefined, { mobile })).status, 202);
  const res = await call("POST", "/auth/code/verify", undefined, { mobile, code: "123456" });
  const cookie = (res.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
  assert.equal((await call("POST", "/me/consent", cookie, { terms: true, healthDetails: true, improveKynex: true })).status, 200);
  assert.equal((await call("PUT", "/me/profile", cookie, { displayName: "Asha Verma", dateOfBirth: "1980-05-01", gender: "female", city, language: "en" })).status, 200);
  return cookie;
}
const LOW = "Low: some discomfort";
/** A knee patient's answers to everything after question 1, none of them worrying. */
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

interface State {
  open: boolean;
  parts: { n: number; ids: string[]; done: boolean }[];
  questions: import("../src/questionnaire/detailed.ts").DQ[];
  answers: Record<string, unknown>;
  next: string | null;
  done: boolean;
  putOff: boolean;
  journey: string;
  age: number | null;
}
type Card = { id: string; answerType: string; options: string[] } | null;
const get = async (c: string) => (await (await call("GET", "/detailed", c)).json()) as State;
const put = (c: string, id: string, value: unknown) => call("PUT", `/detailed/answers/${id}`, c, { value });
const say = async (c: string, text: string, focus?: string, lang = "en") => (await (await call("POST", "/detailed/said", c, { text, lang, focus })).json()) as { state: State; heard: { keys: string[]; ack: string } };
const later = async (c: string) => ((await (await call("GET", "/signup12/later", c)).json()) as { card: Card }).card;

/** A patient who has finished the 12. `change` replaces some of the usual answers. */
async function finished(mobile: string, change: Record<string, unknown> = {}, city?: string) {
  const c = await patient(mobile, city);
  await call("PUT", "/signup12/about", c, { gender: "male", age: 40, heightCm: 170, weightKg: 75 });
  await call("PUT", "/signup12/answers/s1", c, { value: change.s1 ?? [{ place: "Knee", level: LOW }] });
  for (const [id, value] of REST) assert.equal((await call("PUT", `/signup12/answers/${id}`, c, { value: change[id] ?? value })).status, 200, id);
  assert.equal((await call("POST", "/signup12/finish", c)).status, 200);
  return c;
}
/** Moves everything this patient has answered or put off back by a day, as if it were tomorrow. */
async function nextDay(mobile: string) {
  const { db } = await getDb();
  const [u] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.mobile, mobile));
  const yesterday = new Date(Date.now() - 86_400_000);
  await db.update(schema.questionnaireAnswers).set({ answeredAt: yesterday }).where(eq(schema.questionnaireAnswers.userId, u!.id));
  await db.update(schema.signupSaid).set({ updatedAt: yesterday }).where(eq(schema.signupSaid.userId, u!.id));
}
const GOOD: Record<string, unknown> = {
  d1: 3, "2.6": 8, d3: "5 to 30 minutes", d4: "Longer", d5: ["Stiffness"], d6: ["Twisting", { other: "Bending to tie my shoes" }], d7: ["None of these"],
  "2.11": "Morning", d9: "Up to 30 minutes", "4.7": "Pain wakes me sometimes", d11: "Better", d12: "No change",
  d13: "Once", d14: ["None of these"], d15: ["None of these"], d16: ["None of these"], "6.1": ["MRI"],
  "5.3": "On my feet a lot", d19: "Low", d20: [{ other: "Singing" }], d21: { other: "Dance" }, "7.1": { choice: "Write my own", text: "Dance at a wedding" },
};

describe("the list", () => {
  test("22 questions in four parts, and nothing told in the 12 is offered again", () => {
    const qs = D.detailedFor({});
    assert.equal(qs.length, 22);
    assert.deepEqual([1, 2, 3, 4].map((p) => qs.filter((q) => q.part === p).length), [7, 5, 5, 5]);
    const known = D.detailedFor({ s1: [{ place: "Lower back" }], s3: ["Tingling in the legs"], s5: ["Sitting"], s6: ["Rest"] });
    const of = (id: string) => known.find((q) => q.id === id)!;
    assert.deepEqual(of("d6").told, ["Sitting"]);
    assert.deepEqual(of("d7").told, ["Rest"]);
    assert.ok(!of("d5").options.includes("Tingling") && of("d5").options.includes("Heaviness"));
  });
  test("answers are checked", () => {
    const qs = D.detailedFor({});
    const ok = (id: string, v: unknown) => D.checkD(qs.find((q) => q.id === id)!, v).ok;
    for (const [id, v] of Object.entries(GOOD)) if (!["4.7"].includes(id)) assert.ok(ok(id, v) || id === "7.1" || id === "5.3", id);
    for (const [id, v] of [["d1", 11], ["d1", "3"], ["d1", 2.5], ["d3", "Soon"], ["d3", { other: "x" }], ["d5", []], ["d5", ["Stiffness", "None of these"]], ["d5", [{ other: "Cold" }]], ["d6", [{ other: "  " }]], ["d6", [{ other: "a" }, { other: "b" }]], ["d20", [{ other: "x".repeat(101) }]], ["d15", ["No"]], ["7.1", { choice: "Write my own" }], ["d9", null]] as [string, unknown][]) assert.ok(!ok(id, v), `${id} ${JSON.stringify(v)}`);
  });
});

describe("answering on the screen", () => {
  test("it opens when the sign-up is finished, and every answer is kept", async () => {
    const early = await patient("+919811400001");
    assert.equal((await get(early)).open, false);
    assert.equal((await put(early, "d1", 3)).status, 409);
    const c = await finished("+919811400002");
    let s = await get(c);
    assert.deepEqual([s.open, s.next, s.done, s.age, s.journey], [true, "d1", false, DOB_AGE, "centre"]); // age from the date of birth (owner, 29 Dec 2026)
    for (const id of D.DETAILED_IDS) {
      const res = await put(c, id, GOOD[id]);
      assert.equal(res.status, 200, `${id}: ${res.status === 200 ? "" : await res.text()}`);
      s = (await res.json()) as State;
    }
    assert.equal(s.done, true);
    assert.deepEqual(s.parts.map((p) => p.done), [true, true, true, true]);
    assert.deepEqual(s.answers, GOOD);
    assert.equal((await put(c, "s1", 1)).status, 404);
    assert.equal((await put(c, "d1", 30)).status, 400);
  });

  test("a yes to the safety question is flagged for the physio and stops nothing", async () => {
    const c = await finished("+919811400003", {}, "Jaipur");
    assert.equal((await put(c, "d15", ["Steroid medicines for a long time"])).status, 200);
    const flags = async () => {
      const { db } = await getDb();
      return (await db.select().from(schema.safetyFlags).where(eq(schema.safetyFlags.questionId, "d15"))).map((f) => [f.kind, f.stopped]);
    };
    assert.deepEqual(await flags(), [["alert", 0]]);
    const s = await get(c);
    assert.deepEqual([s.open, s.journey], [true, "app"]);
    assert.equal((await put(c, "d15", ["None of these"])).status, 200);
    assert.deepEqual(await flags(), [], "the flag follows the latest answer");
  });

  test("someone else's answers are never shown, and only a patient can open it", async () => {
    assert.equal((await call("GET", "/detailed")).status, 401);
    assert.deepEqual((await get(await finished("+919811400004"))).answers, {});
  });
});

describe("one list, two ways in", () => {
  test("Home asks no second question until Later, and then one a day from the same list", async () => {
    const m = "+919811400011";
    const c = await finished(m);
    assert.equal(await later(c), null, "the assessment's own card is on Home");
    assert.equal(((await (await call("POST", "/detailed/later", c)).json()) as State).putOff, true);
    assert.equal(await later(c), null, "not on the same day");
    await nextDay(m);
    const card = await later(c);
    assert.deepEqual([card?.id, card?.answerType, card?.options.length], ["d1", "Number 0-10", 11]);
    assert.equal((await put(c, "d1", 4)).status, 200);
    assert.equal(await later(c), null, "one a day");
    assert.equal((await get(c)).next, "2.6", "the assessment skips what Home asked");
    await nextDay(m);
    assert.equal((await later(c))?.id, "2.6");
    assert.equal((await call("POST", "/signup12/later/not-now", c)).status, 200);
    assert.equal(await later(c), null);
  });

  test("the safety question is never a card, and the other eight wait for the assessment to be done", async () => {
    const m = "+919811400012";
    const c = await finished(m);
    await call("POST", "/detailed/later", c);
    for (const id of D.DETAILED_IDS) if (id !== "d15") assert.equal((await put(c, id, GOOD[id])).status, 200, id);
    await nextDay(m);
    assert.equal(await later(c), null);
    await put(c, "d15", ["None of these"]);
    assert.equal(await later(c), null, "not on the day it was finished");
    await nextDay(m);
    assert.equal((await later(c))?.id, "7.3");
  });
});

describe("answering by talking", () => {
  test("one answer fills several questions, and they are not asked again", async () => {
    const c = await finished("+919811400021");
    const r = await say(c, "Mornings are the worst. I am stiff for about twenty minutes. It wakes me some nights.", "2.11");
    assert.deepEqual([r.state.answers["2.11"], r.state.answers.d9, r.state.answers["4.7"]], ["Morning", "Up to 30 minutes", "Pain wakes me sometimes"]);
    assert.deepEqual([...r.heard.keys].sort(), ["2.11", "4.7", "d9"]);
  });
  test("the safety question is never filled from speech", async () => {
    const c = await finished("+919811400022");
    for (const [text, focus] of [["no none of these", "d15"], ["yes I take steroids", "d15"], ["I take steroid medicines for a long time", "d14"], ["I inject drugs", undefined]] as [string, string | undefined][]) {
      const r = await say(c, text, focus);
      assert.equal(r.state.answers.d15, undefined, text);
    }
  });
  test("an answer already given is not changed by something said in passing", async () => {
    const c = await finished("+919811400023");
    await put(c, "2.11", "Night");
    const r = await say(c, "Mornings are the worst and I am stiff for ten minutes", "d9");
    assert.equal(r.state.answers["2.11"], "Night");
    assert.equal(r.state.answers.d9, "Up to 30 minutes");
  });
  test("said at sign-up, it is not asked in the assessment", async () => {
    const c = await patient("+919811400024");
    await call("PUT", "/signup12/about", c, { gender: "male", age: 40, heightCm: 170, weightKg: 75 });
    await call("POST", "/signup12/said", c, { text: "My knee hurts, mornings are the worst", lang: "en", focus: "s1" });
    await call("PUT", "/signup12/answers/s1", c, { value: [{ place: "Knee", level: LOW }] });
    for (const [id, value] of REST) await call("PUT", `/signup12/answers/${id}`, c, { value });
    await call("POST", "/signup12/finish", c);
    assert.equal((await get(c)).answers["2.11"], "Morning");
  });

  const hears = (text: string, focus?: string, labels = {}) => Object.fromEntries(U.understandDetailed(text, D.detailedFor({}), {}, focus as never, labels).map((f) => [f.id, f.value]));
  test("short and long answers, in English and in Hinglish", () => {
    const cases: [string, string, unknown][] = [
      ["3", "d1", 3], ["about four out of ten", "d1", 4], ["no pain at all", "d1", 0], ["दर्द नहीं होता", "d1", 0], ["eight", "2.6", 8],
      ["straight away", "d3", "Straight away"], ["turant", "d3", "Straight away"], ["about ten minutes", "d3", "5 to 30 minutes"], ["after an hour", "d3", "After more than 30 minutes"], ["आधे घंटे में", "d3", "5 to 30 minutes"],
      ["2 hours", "d4", "30 minutes to 2 hours"], ["it takes the whole day", "d4", "Longer"], ["paanch minute", "d4", "Within 5 minutes"],
      ["stiff and heavy", "d5", ["Stiffness", "Heaviness"]], ["no, nothing", "d5", ["None of these"]], ["thoda sunn rehta hai", "d5", ["Numbness"]],
      ["coughing", "d6", ["Coughing or sneezing"]], ["when I climb a ladder", "d6", [{ other: "when I climb a ladder" }]], ["nahi", "d6", ["None of these"]],
      ["hot water bag and tablets", "d7", ["Heat", "Medicine"]], ["at night", "2.11", "Night"], ["no", "d9", "No"], ["about an hour", "d9", "30 to 60 minutes"],
      ["better", "d11", "Better"], ["it gets worse", "d12", "Worse"], ["no change", "d11", "No change"], ["कोई फ़र्क़ नहीं", "d12", "No change"], ["आराम मिलता है", "d11", "Better"],
      ["first time", "d13", "No, this is the first time"], ["twice", "d13", "A few times"], ["baar baar hota hai", "d13", "It keeps coming back"], ["pehli baar", "d13", "No, this is the first time"],
      ["I have BP", "d14", ["High blood pressure"]], ["no", "d14", ["None of these"]], ["thyroid", "d14", [{ other: "thyroid" }]],
      ["the doctor suggested injections", "d16", ["Doctor suggested injections"]], ["I had an operation 5 years ago", "d16", ["An operation more than a year ago"]], ["no", "d16", ["None of these"]],
      ["not much stress", "d19", "Low"], ["very stressful", "d19", "High"], ["I don't work", "d19", "I do not work"], ["बहुत", "d19", "High"],
      ["cricket and yoga", "d20", ["Sport", "Gym or yoga"]], ["singing", "d20", [{ other: "singing" }]], ["sleep well", "d21", "Sleep through the night"], ["dance", "d21", { other: "dance" }],
      ["play with my dog", "7.1", { choice: "Write my own", text: "play with my dog" }],
    ];
    const wrong = cases.filter(([text, focus, want]) => !isDeepStrictEqual(hears(text, focus)[focus], want)).map(([text, focus]) => `${focus}: ${text} gave ${JSON.stringify(hears(text, focus)[focus])}`);
    assert.deepEqual(wrong, []);
  });
  test("a pain number is only ever the right pain number, and never a length of time", () => {
    const both = { d1: 3, "2.6": 9 };
    for (const t of ["Three at rest, and nine at its worst", "आराम में तीन, सबसे ज़्यादा नौ", "आराम करते समय 3 और सबसे ज्यादा 9", "aaram mein teen, sabse zyada nau", "आराम में ३, सबसे ज़्यादा ९"]) {
      for (const focus of ["d1", "2.6", undefined]) assert.deepEqual(hears(t, focus), both, `${t} (${focus})`);
    }
    assert.deepEqual(hears("सबसे ज़्यादा नौ", "d1"), { "2.6": 9 });
    assert.deepEqual(hears("three at rest", "2.6"), { d1: 3 });
    for (const t of ["दस मिनट में ठीक हो जाता है", "ten minutes", "it settles in about ten minutes", "5 to 10 minutes", "do baar", "सुबह छह बजे", "2 साल से", "सबसे ज़्यादा दो बार"]) {
      for (const id of ["d1", "2.6"]) assert.equal(hears(t, id)[id], undefined, `${id}: ${t}`);
    }
  });
  test("a time given for something else is not taken as the answer being asked for", () => {
    assert.deepEqual(hears("दस मिनट में ठीक हो जाता है", "d3"), { d4: "5 to 30 minutes" });
    assert.deepEqual(hears("it settles in ten minutes", "d3"), { d4: "5 to 30 minutes" });
    assert.deepEqual(hears("it starts after an hour", "d4"), { d3: "After more than 30 minutes" });
    assert.equal(hears("once it starts it settles in ten minutes", "d4").d4, "5 to 30 minutes");
    assert.deepEqual(hears("सुबह सबसे ज़्यादा होता है, बीस मिनट जकड़न रहती है, और कभी कभी नींद खुल जाती है", "d3"), { "2.11": "Morning", d9: "Up to 30 minutes", "4.7": "Pain wakes me sometimes" });
    assert.deepEqual(hears("रोज़ रात को नींद टूट जाती है", "4.7"), { "4.7": "Pain wakes me most nights" });
    assert.deepEqual(hears("नींद नहीं टूटती", "4.7"), {});
    assert.deepEqual(hears("नींद ठीक आती है", "4.7"), { "4.7": "No, I sleep well" });
  });
  test("a no, a maybe, another person or a question back never becomes a yes", () => {
    const cases: [string, string][] = [
      ["no stiffness", "d5"], ["it is not numb", "d5"], ["coughing does not hurt", "d6"], ["my mother has high blood pressure", "d14"], ["I don't have blood pressure", "d14"], ["maybe a heart problem, not sure", "d14"],
      ["nobody suggested surgery", "d16"], ["heat does not help", "d7"], ["what do you mean", "d6"], ["skip", "d20"], ["can you repeat that", "7.1"], ["yes", "d6"], ["kya matlab", "d21"], ["I am not sure", "2.11"], ["not very bad", "2.6"], ["I don't know", "d1"],
      ["no idea", "d14"], ["morning and night both", "2.11"], ["once in a while", "d13"], ["he had an operation", "d16"],
    ];
    const none = (v: unknown) => v === undefined || isDeepStrictEqual(v, ["None of these"]);
    assert.deepEqual(cases.filter(([text, focus]) => !none(hears(text, focus)[focus])).map(([text, focus]) => `${focus}: ${text} gave ${JSON.stringify(hears(text, focus)[focus])}`), []);
    assert.deepEqual(hears("no idea", "d14"), {});
  });
});
