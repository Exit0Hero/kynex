import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, describe, test } from "node:test";
import { checkAnswer, isVisible, type Question } from "../src/questionnaire/logic.ts";

delete process.env.DATABASE_URL;
process.env.LOCAL_DB_DIR = "memory://";
process.env.DEMO_PASSWORD = "test-password-123";
process.env.TEST_SIGN_IN_CODE = "482915";
process.env.TEST_MOBILE_NUMBERS = "+919999900111";
process.env.SIGN_IN_LIMIT = "1000";

const { createApp } = await import("../src/app.ts");
const { prepareDatabase } = await import("../src/setup.ts");
const { getDb, schema } = await import("@kynex/db");
const { eq } = await import("drizzle-orm");

const PATIENT = "+919999900111";
const AGE_CONDITION: Question = {
  questionId: "5.9",
  sortOrder: 1,
  chapterNo: 5,
  chapter: "Your body",
  screen: 1,
  prompt: "Question?",
  answerType: "Number: age",
  options: [],
  minValue: 0,
  maxValue: 120,
  unit: "years",
  required: true,
  showOnlyIf: "",
  safetyAction: "",
  reaskEvery: "",
  note: "",
  active: true,
};
const FEMALE_AGE_CONDITION: Question = { ...AGE_CONDITION, answerType: "Single choice", showOnlyIf: "Gender = Female and age 16-50" };
const HEADER =
  "ID,Order,Chapter no,Chapter,Screen (F3 group),Question (what Kynex says),Answer type,Options (separated by |),Min,Max,Unit,Required,Show only if,Safety action,Re-ask every,Note for physio / team,Active";

/** One sheet row. Defaults make a required single-choice question; override what you need. */
function q(over: Record<string, string>) {
  const base: Record<string, string> = {
    ID: "1.1", Order: "1", "Chapter no": "1", Chapter: "Hello", "Screen (F3 group)": "1",
    "Question (what Kynex says)": "Question?", "Answer type": "Single choice", "Options (separated by |)": "A | B",
    Min: "", Max: "", Unit: "", Required: "Yes", "Show only if": "", "Safety action": "", "Re-ask every": "",
    "Note for physio / team": "", Active: "Yes",
  };
  const m = { ...base, ...over };
  return HEADER.split(",").map((h) => m[h] ?? "").map((v) => (/[,"]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join(",");
}

const SHEET = [
  HEADER,
  q({ ID: "1.1", Order: "1", "Options (separated by |)": "Back | Knee", "Answer type": "Single choice (cards)", "Question (what Kynex says)": "Where?" }),
  q({ ID: "2.1", Order: "2", "Chapter no": "2", Chapter: "Where it hurts", "Screen (F3 group)": "2", "Options (separated by |)": "", "Answer type": "Body map", "Question (what Kynex says)": "Show me where it hurts." }),
  q({ ID: "2.2", Order: "3", "Chapter no": "2", Chapter: "Where it hurts", "Screen (F3 group)": "3", "Options (separated by |)": "Areas picked in 2.1", "Answer type": "Single choice (cards)", "Question (what Kynex says)": "Which one?" }),
  q({ ID: "2.7", Order: "4", "Chapter no": "2", Chapter: "Where it hurts", "Screen (F3 group)": "4", "Options (separated by |)": "Stays | Goes down my leg", "Show only if": "Main area is back or neck", Required: "No", "Question (what Kynex says)": "Does it travel?" }),
  q({ ID: "3.1", Order: "5", "Chapter no": "3", Chapter: "Safety check", "Screen (F3 group)": "5", "Options (separated by |)": "Yes | No", "Answer type": "Yes / No toggle", "Safety action": "Yes: stop, urgent call from physio", "Question (what Kynex says)": "Any bladder trouble?" }),
  q({ ID: "3.4", Order: "6", "Chapter no": "3", Chapter: "Safety check", "Screen (F3 group)": "5", "Options (separated by |)": "Yes | No", "Answer type": "Yes / No toggle", "Safety action": "Yes: physio reviews before exercise", "Question (what Kynex says)": "After a fall?" }),
  q({ ID: "3.8", Order: "7", "Chapter no": "3", Chapter: "Safety check", "Screen (F3 group)": "6", "Options (separated by |)": "No | In both legs | Around my private parts or inner thighs | In my arm", "Answer type": "Multiple choice", Required: "No", "Safety action": "In both legs' or 'Around my private parts': safety alert", "Question (what Kynex says)": "Tingling?" }),
  q({ ID: "2.5", Order: "8", "Chapter no": "2", Chapter: "Where it hurts", "Screen (F3 group)": "7", "Answer type": "Slider 0-10", "Options (separated by |)": "", Min: "0", Max: "10", "Question (what Kynex says)": "How much pain?" }),
  q({ ID: "5.1", Order: "9", "Chapter no": "5", Chapter: "Your body", "Screen (F3 group)": "8", "Answer type": "Number: height", "Options (separated by |)": "", Min: "120", Max: "220", Unit: "cm", "Question (what Kynex says)": "How tall?" }),
  q({ ID: "7.1", Order: "10", "Chapter no": "7", Chapter: "Your goal", "Screen (F3 group)": "9", "Answer type": "Single choice", "Options (separated by |)": "Walk | Garden", Required: "No", Active: "No", "Question (what Kynex says)": "Hidden question" }),
].join("\n");

let base = "";
let close: () => void = () => {};
let patient = "";
let admin = "";

async function cookieFor(url: string, body: unknown) {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return (res.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
}

function call(method: string, path: string, cookie: string | undefined, body?: unknown) {
  return fetch(`${base}/api${path}`, {
    method,
    headers: { ...(body !== undefined ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

type State = {
  questions: { questionId: string; options: string[] }[];
  answers: Record<string, unknown>;
  progress: { answered: number; total: number; minutesLeft: number };
  stop: { questionId: string; kind: string } | null;
  done: boolean;
};
const state = async () => (await call("GET", "/questionnaire", patient)).json() as Promise<State>;
const answer = (id: string, value: unknown) => call("PUT", `/questionnaire/answers/${id}`, patient, { value });

describe("questionnaire age rules", () => {
  test("rejects under-18 ages and uses earlier answers for age-conditional questions", () => {
    assert.equal(checkAnswer(AGE_CONDITION, 17).ok, false);
    assert.deepEqual(checkAnswer(AGE_CONDITION, 18), { ok: true, value: 18 });

    const profile = { dateOfBirth: null, gender: null };
    const today = new Date("2026-12-19T12:00:00Z");
    assert.equal(isVisible(FEMALE_AGE_CONDITION, profile, { "1.2": "Female", "1.3": 29 }, today), true);
    assert.equal(isVisible(FEMALE_AGE_CONDITION, profile, { "1.2": "Female", "1.3": 51 }, today), false);
    assert.equal(isVisible(FEMALE_AGE_CONDITION, profile, { "1.2": "Male", "1.3": 29 }, today), false);
  });
});

before(async () => {
  await prepareDatabase();
  const server = createApp().listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  close = () => server.close();
  admin = await cookieFor(`${base}/api/auth/sign-in`, { email: "admin@kynex.test", password: "test-password-123" });
  const { db } = await getDb();
  await db.delete(schema.signInCodes).where(eq(schema.signInCodes.mobile, PATIENT));
  await call("POST", "/auth/code", undefined, { mobile: PATIENT });
  patient = await cookieFor(`${base}/api/auth/code/verify`, { mobile: PATIENT, code: "482915" });
  await call("POST", "/me/consent", patient, { terms: true, healthDetails: true, improveKynex: true });
  await call("PUT", "/me/profile", patient, { displayName: "Test Patient", dateOfBirth: "1960-01-01", gender: "female", city: "Pune", language: "en" });
  const imported = await call("POST", "/admin/questions/import", admin, { csv: SHEET });
  assert.equal(imported.status, 200, await imported.clone().text());
});
after(() => close());

describe("the questionnaire", () => {
  test("shows only the questions asked of this person, in order", async () => {
    const s = await state();
    assert.deepEqual(s.questions.map((x) => x.questionId), ["1.1", "2.1", "2.2", "3.1", "3.4", "3.8", "2.5", "5.1"], "2.7 is hidden until the main area is back or neck; 7.1 is inactive");
    assert.equal(s.done, false);
    assert.equal(s.progress.total, 8);
    assert.equal(s.progress.answered, 0);
  });

  test("answers that don't fit the question are refused with a reason", async () => {
    assert.equal((await answer("1.1", "Shoulder")).status, 400);
    assert.equal((await answer("2.5", 11)).status, 400);
    assert.equal((await answer("5.1", 300)).status, 400);
    const ok = await answer("1.1", "Knee");
    assert.equal(ok.status, 200);
    assert.equal(((await ok.json()) as State).progress.answered, 1);
  });

  test("a question that isn't asked can't be answered; an inactive one isn't found", async () => {
    assert.equal((await answer("2.7", "Stays")).status, 409);
    assert.equal((await answer("7.1", "Walk")).status, 404, "inactive questions aren't in the questionnaire");
    assert.equal((await answer("9.9", "x")).status, 404);
  });

  test("finishing is refused while a needed answer is missing", async () => {
    const res = await call("POST", "/questionnaire/finish", patient);
    assert.equal(res.status, 400);
    // The question is named in its own words, never by its code; the code travels beside it so the app can open it.
    const body = (await res.json()) as { error: string; missing: string };
    assert.equal(body.missing, "2.1");
    assert.match(body.error, /^One question still needs an answer: “Show me where it hurts/);
    assert.doesNotMatch(body.error, /2\.1/);
  });

  test("2.2 offers only the areas picked on 2.1, and the answer to 2.2 decides whether 2.7 is asked", async () => {
    assert.equal((await answer("2.2", "Knee")).status, 400, "2.2 has no choices until 2.1 is answered");
    assert.equal((await answer("2.1", ["Knee"])).status, 200);
    const s = await state();
    assert.deepEqual(s.questions.find((x) => x.questionId === "2.2")!.options, ["Knee"], "2.2 lists the picked areas");
    assert.equal((await answer("2.2", "Lower back")).status, 400, "an area that wasn't picked is refused");
    assert.equal((await answer("2.2", "Knee")).status, 200);
    assert.equal((await state()).questions.some((x) => x.questionId === "2.7"), false, "knee: 2.7 hidden");
    assert.equal((await answer("2.1", ["Lower back", "Knee"])).status, 200);
    assert.equal((await answer("2.2", "Lower back")).status, 200);
    assert.equal((await state()).questions.some((x) => x.questionId === "2.7"), true, "back: 2.7 shown");
  });

  test("a 'Yes' on an urgent safety question stops the questionnaire until the clinic speaks to the patient", async () => {
    assert.equal((await answer("3.1", "Yes")).status, 200);
    assert.deepEqual((await state()).stop, { questionId: "3.1", kind: "urgent_call" });
    assert.equal((await answer("2.5", 4)).status, 409, "no more answers while stopped");
    assert.equal((await call("POST", "/questionnaire/finish", patient)).status, 409);
  });

  test("changing that answer doesn't clear the stop; only the clinic can, once it has spoken to the patient", async () => {
    assert.equal((await answer("3.1", "No")).status, 409, "the patient can't talk their way past a stop");
    assert.equal((await state()).stop?.questionId, "3.1");
    const { db } = await getDb();
    await db.update(schema.safetyFlags).set({ acknowledgedAt: new Date() }).where(eq(schema.safetyFlags.questionId, "3.1"));
    assert.equal((await state()).stop, null, "acknowledged by the clinic");
    assert.equal((await answer("3.1", "No")).status, 200);
  });

  test("a physio-review safety answer is flagged without stopping", async () => {
    assert.equal((await answer("3.4", "Yes")).status, 200);
    assert.equal((await state()).stop, null);
  });

  test("tingling in both legs raises an alert without stopping the questionnaire", async () => {
    assert.equal((await answer("3.8", ["In both legs"])).status, 200);
    assert.equal((await state()).stop, null);
    const { db } = await getDb();
    const flags = await db.select().from(schema.safetyFlags).where(eq(schema.safetyFlags.questionId, "3.8"));
    assert.equal(flags.length, 1);
    assert.equal(flags[0]!.kind, "alert");
    assert.equal(flags[0]!.stopped, 0);
  });

  test("an empty optional answer clears it; a required one can't be cleared", async () => {
    assert.equal((await answer("3.8", [])).status, 200);
    assert.equal((await answer("1.1", null)).status, 400);
  });

  test("finishing needs every required answer, then the questionnaire is done", async () => {
    const slider = await answer("2.5", 6);
    assert.equal(slider.status, 200, await slider.clone().text());
    assert.equal((await answer("5.1", 170)).status, 200);
    assert.equal((await answer("3.1", "No")).status, 200);
    assert.equal((await answer("3.4", "No")).status, 200);
    const travel = await answer("2.7", "Stays");
    assert.equal(travel.status, 200, await travel.clone().text());
    assert.equal((await answer("3.8", ["No"])).status, 200);
    const res = await call("POST", "/questionnaire/finish", patient);
    assert.equal(res.status, 200, await res.clone().text());
    const s = (await res.json()) as State;
    assert.equal(s.done, true);
    assert.equal(s.progress.answered, s.progress.total);
  });

  test("an old stop from a question that has since been switched off no longer blocks", async () => {
    const { db } = await getDb();
    const [me] = await db.select().from(schema.users).where(eq(schema.users.mobile, PATIENT));
    // 7.1 is inactive in this sheet: a stop saved from it (e.g. answered before it was switched off) is ignored.
    await db.insert(schema.safetyFlags).values({ clinicId: me!.clinicId!, userId: me!.id, questionId: "7.1", kind: "call_112", stopped: 1 });
    assert.equal((await state()).stop, null);
    assert.equal((await answer("2.5", 5)).status, 200, "answers are still accepted");
  });

  test("staff can't open or answer the patient questionnaire", async () => {
    assert.equal((await call("GET", "/questionnaire", admin)).status, 403);
    assert.equal((await call("GET", "/questionnaire", undefined)).status, 401);
  });
});

test("fork: 'About you' gender and age are asked only when the account does not already hold them", () => {
  const today = new Date("2026-12-19T12:00:00Z");
  const gender: Question = { ...AGE_CONDITION, questionId: "1.2", showOnlyIf: "" };
  const age: Question = { ...AGE_CONDITION, questionId: "1.3", showOnlyIf: "" };
  const known = { dateOfBirth: "1990-01-01", gender: "male" };
  const unknown = { dateOfBirth: null, gender: null };
  assert.equal(isVisible(gender, known, {}, today), false);
  assert.equal(isVisible(age, known, {}, today), false);
  assert.equal(isVisible(gender, unknown, {}, today), true);
  assert.equal(isVisible(age, unknown, {}, today), true);
});
