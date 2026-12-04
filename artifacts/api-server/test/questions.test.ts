import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, describe, test } from "node:test";

delete process.env.DATABASE_URL;
process.env.SKIP_QUESTION_SEED = "1"; // these tests start from an empty question list
process.env.LOCAL_DB_DIR = "memory://";
process.env.DEMO_PASSWORD = "test-password-123";
process.env.SIGN_IN_LIMIT = "1000";

const { createApp } = await import("../src/app.ts");
const { prepareDatabase } = await import("../src/setup.ts");
const { checkSheet, parseCsv } = await import("../src/questions/sheet.ts");
const { ListQuestionsResponse } = await import("@kynex/api-zod");

const HEADER =
  "ID,Order,Chapter no,Chapter,Screen (F3 group),Question (what Kynex says),Answer type,Options (separated by |),Min,Max,Unit,Required,Show only if,Safety action,Re-ask every,Note for physio / team,Active";

/** One sheet row, with the given overrides. Defaults make a valid single-choice question. */
function row(over: Partial<Record<string, string>> = {}) {
  const base: Record<string, string> = {
    ID: "1.1",
    Order: "1",
    "Chapter no": "1",
    Chapter: "Hello",
    "Screen (F3 group)": "1",
    "Question (what Kynex says)": "What brings you to us today?",
    "Answer type": "Single choice",
    "Options (separated by |)": "Back pain | Neck pain | Something else",
    Min: "",
    Max: "",
    Unit: "",
    Required: "Yes",
    "Show only if": "",
    "Safety action": "",
    "Re-ask every": "",
    "Note for physio / team": "",
    Active: "Yes",
  };
  const merged = { ...base, ...over };
  return HEADER.split(",").map((h) => (merged[h] ?? "")).map((v) => (/[,"]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join(",");
}

const sheet = (...rows: string[]) => [HEADER, ...rows].join("\n");

describe("reading the sheet", () => {
  test("commas and quotes inside cells don't break the columns", () => {
    const rows = parseCsv('a,"b, c","say ""hi"""\n1,2,3\n');
    assert.deepEqual(rows, [["a", "b, c", 'say "hi"'], ["1", "2", "3"]]);
  });

  test("blank lines are ignored", () => {
    assert.equal(parseCsv("a,b\n\n\nc,d\n").length, 2);
  });
});

describe("checking the sheet", () => {
  test("a valid sheet gives its questions in order", () => {
    const result = checkSheet(sheet(row({ ID: "1.2", Order: "2" }), row()));
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.deepEqual(result.questions.map((q) => q.questionId), ["1.1", "1.2"]);
    assert.equal(result.activeCount, 2);
    assert.deepEqual(result.questions[0]!.options, ["Back pain", "Neck pain", "Something else"]);
  });

  test("a duplicate ID stops the import and names both rows", () => {
    const result = checkSheet(sheet(row({ Order: "1" }), row({ Order: "2" })));
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.ok(result.errors.some((e) => e.row === 3 && e.column === "ID" && /already used on row 2/.test(e.message)));
  });

  test("an ID stored as a number (2.1 for 2.10) is caught", () => {
    const result = checkSheet(sheet(row({ ID: "2" })));
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.ok(result.errors.some((e) => e.column === "ID"));
  });

  test("an answer type the app doesn't know is refused", () => {
    const result = checkSheet(sheet(row({ "Answer type": "Dropdown" })));
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.ok(result.errors.some((e) => e.column === "Answer type"));
  });

  test("a choice question with no options is refused", () => {
    const result = checkSheet(sheet(row({ "Options (separated by |)": "" })));
    assert.equal(result.ok, false);
  });

  test("a slider needs a range, and Min must be below Max", () => {
    const missing = checkSheet(sheet(row({ "Answer type": "Slider 0-10", "Options (separated by |)": "" })));
    assert.equal(missing.ok, false);
    const backwards = checkSheet(sheet(row({ "Answer type": "Slider 0-10", "Options (separated by |)": "", Min: "10", Max: "0" })));
    assert.equal(backwards.ok, false);
    const fine = checkSheet(sheet(row({ "Answer type": "Slider 0-10", "Options (separated by |)": "", Min: "0", Max: "10" })));
    assert.equal(fine.ok, true);
  });

  test("a safety action or show-only-if condition the app can't act on is refused", () => {
    assert.equal(checkSheet(sheet(row({ "Safety action": "Ring the bell" }))).ok, false);
    assert.equal(checkSheet(sheet(row({ "Show only if": "Likes tea" }))).ok, false);
    assert.equal(checkSheet(sheet(row({ "Safety action": "Yes: show call 112 now", "Show only if": "Main area is back or neck" }))).ok, true);
  });

  test("Required and Active must be Yes or No", () => {
    assert.equal(checkSheet(sheet(row({ Required: "Maybe" }))).ok, false);
    assert.equal(checkSheet(sheet(row({ Active: "yes please" }))).ok, false);
  });

  test("Active = No hides a question but keeps the row; at least one must be active", () => {
    const result = checkSheet(sheet(row({ ID: "1.2", Order: "2", Active: "No" }), row()));
    assert.equal(result.ok, true);
    if (result.ok) assert.equal(result.activeCount, 1);
    const none = checkSheet(sheet(row({ Active: "No" })));
    assert.equal(none.ok, false);
  });

  test("a sheet missing a column is refused and says which", () => {
    const withoutSafety = sheet(row()).replace(",Safety action", "");
    const result = checkSheet(withoutSafety);
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.match(result.errors[0]!.column, /Safety action/);
  });

  test("every error is reported together, not just the first", () => {
    const result = checkSheet(sheet(row({ "Answer type": "Dropdown", Required: "Maybe" })));
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.ok(result.errors.length >= 2);
  });
});

let base = "";
let close: () => void = () => {};
let adminCookie = "";
let patientCookie = "";

before(async () => {
  await prepareDatabase();
  const server = createApp().listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  close = () => server.close();
  const admin = await fetch(`${base}/api/auth/sign-in`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "admin@kynex.test", password: "test-password-123" }),
  });
  adminCookie = (admin.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
});
after(() => close());

const post = (path: string, cookie: string | undefined, body: unknown) =>
  fetch(`${base}/api${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  });

describe("importing and reading the questions", () => {
  test("nothing is published before an import", async () => {
    const res = await fetch(`${base}/api/questions`, { headers: { cookie: adminCookie } });
    const body = ListQuestionsResponse.parse(await res.json());
    assert.equal(body.version, null);
    assert.equal(body.questions.length, 0);
  });

  test("only admins can import", async () => {
    const res = await post("/admin/questions/import", undefined, { csv: sheet(row()) });
    assert.equal(res.status, 401);
  });

  test("a sheet with an error is not published; the errors come back", async () => {
    const res = await post("/admin/questions/import", adminCookie, { csv: sheet(row({ "Answer type": "Dropdown" })) });
    assert.equal(res.status, 422);
    const body = (await res.json()) as { published: boolean; errors: { row: number }[] };
    assert.equal(body.published, false);
    assert.equal(body.errors[0]!.row, 2);
    const current = ListQuestionsResponse.parse(await (await fetch(`${base}/api/questions`, { headers: { cookie: adminCookie } })).json());
    assert.equal(current.version, null, "a failed import leaves the previous version alone");
  });

  test("a good sheet is published as version 1, and the app reads it", async () => {
    const res = await post("/admin/questions/import", adminCookie, {
      csv: sheet(row({ ID: "1.2", Order: "2", Active: "No" }), row({ "Question (what Kynex says)": "Hi, what brings you?" })),
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as { published: boolean; version: number; activeCount: number };
    assert.equal(body.published, true);
    assert.equal(body.version, 1);
    assert.equal(body.activeCount, 1);
    const current = ListQuestionsResponse.parse(await (await fetch(`${base}/api/questions`, { headers: { cookie: adminCookie } })).json());
    assert.equal(current.version, 1);
    assert.deepEqual(current.questions.map((q) => q.questionId), ["1.1"], "inactive questions are not sent to the app");
    assert.equal(current.questions[0]!.prompt, "Hi, what brings you?");
  });

  test("the next good import becomes version 2 and replaces what the app reads", async () => {
    const res = await post("/admin/questions/import", adminCookie, { csv: sheet(row({ "Question (what Kynex says)": "Changed on the sheet" })) });
    assert.equal(((await res.json()) as { version: number }).version, 2);
    const current = ListQuestionsResponse.parse(await (await fetch(`${base}/api/questions`, { headers: { cookie: adminCookie } })).json());
    assert.equal(current.questions[0]!.prompt, "Changed on the sheet");
  });
});

test("the caesarean question is shown only to women whose main area is the back", async () => {
  const { isVisible } = await import("../src/questionnaire/logic.ts");
  const q = { questionId: "5.20", sortOrder: 49, chapterNo: 5, chapter: "Your body", screen: 22, prompt: "", answerType: "Single choice", options: [], minValue: null, maxValue: null, unit: "", required: true, showOnlyIf: "Gender = Female and main area is back", safetyAction: "", reaskEvery: "", note: "", active: true };
  const today = new Date("2026-12-04");
  const woman = { dateOfBirth: "1990-01-01", gender: "female" };
  assert.equal(isVisible(q, woman, { "2.2": "Lower back" }, today), true);
  assert.equal(isVisible(q, woman, { "2.2": "Right knee" }, today), false);
  assert.equal(isVisible(q, { ...woman, gender: "male" }, { "2.2": "Lower back" }, today), false);
});
