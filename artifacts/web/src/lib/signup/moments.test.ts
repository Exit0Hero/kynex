import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import type { Question } from "@kynex/api-client-react";
import type { SignupProfile } from "./api.ts";
import { askFor, blanksIn, finished, isSafety, MOMENTS, momentOf, needsSide, nextIn, partsFor, phrase, remembers } from "./moments.ts";

/** The bundled question sheet, read the way the server publishes it (active rows only). */
function sheet(): Question[] {
  const text = readFileSync(new URL("../../../../api-server/seed/questions.csv", import.meta.url), "utf8").replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') (cell += '"'), i++;
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") (row.push(cell), (cell = ""));
    else if (c === "\n") (row.push(cell), rows.push(row), (row = []), (cell = ""));
    else if (c !== "\r") cell += c;
  }
  const [head, ...body] = rows;
  const at = (name: string) => (head!.includes(name) ? head!.indexOf(name) : head!.findIndex((h) => h.startsWith(name)));
  return body
    .filter((r) => r[at("Active")] === "Yes")
    .map((r) => ({
      questionId: r[at("ID")]!,
      chapterNo: Number(r[at("Chapter no")]),
      chapter: r[at("Chapter")]!,
      screen: Number(r[at("Screen")]),
      prompt: r[at("Question")]!,
      answerType: r[at("Answer type")]!,
      options: r[at("Options")]!.split("|").map((o) => o.trim()).filter(Boolean),
      minValue: r[at("Min")] ? Number(r[at("Min")]) : null,
      maxValue: r[at("Max")] ? Number(r[at("Max")]) : null,
      unit: r[at("Unit")]!,
      required: r[at("Required")] === "Yes",
      showOnlyIf: r[at("Show only if")]!,
      safetyAction: r[at("Safety action")]!,
      reaskEvery: r[at("Re-ask")]!,
      note: r[at("Note")]!,
    })) as Question[];
}

const NOBODY: SignupProfile = { said: {}, extras: [], unsure: [] };

/** The sign-up conversation (approved 23 Dec 2026): the six parts and the sentence each one fills. */
describe("the sign-up conversation's parts", () => {
  const questions = sheet();

  test("every question on the sheet belongs to one part and has a blank, in English and in Hindi", () => {
    for (const lang of ["en", "hi"] as const) {
      const parts = partsFor(questions, {}, lang);
      assert.deepEqual(parts.map((p) => p.moment.id), ["trouble", "day", "safety", "health", "about", "goal"]);
      const placed = parts.flatMap((p) => p.questions.map((q) => q.questionId));
      assert.deepEqual([...placed].sort(), questions.map((q) => q.questionId).sort(), "no question is lost or asked twice");
      for (const p of parts) {
        if (p.moment.id === "safety") continue;
        const blanks = p.lines.flatMap(blanksIn);
        for (const q of p.questions) assert.equal(blanks.filter((b) => b === q.questionId).length, 1, `${q.questionId} has exactly one blank (${lang})`);
      }
    }
    for (const m of MOMENTS) assert.equal(m.lines.en.length, m.lines.hi.length, `${m.id}: the same lines in both languages`);
  });

  test("safety questions are their own part and never sit in a sentence", () => {
    const safety = questions.filter(isSafety);
    assert.ok(safety.some((q) => q.questionId === "2.8"));
    for (const q of safety) assert.equal(momentOf(q), "safety");
    const blanks = MOMENTS.flatMap((m) => [...m.lines.en, ...m.lines.hi]).flatMap(blanksIn);
    for (const q of safety) assert.ok(!blanks.includes(q.questionId));
  });

  test("Kynex asks the first thing it does not know, and never what it already knows", () => {
    const trouble = (answers: Record<string, unknown>) => partsFor(questions, answers, "en")[0]!;
    assert.equal(nextIn(trouble({}), {}, NOBODY), "2.1");
    const told = { "2.1": ["Lower back"], "2.3": "More than a year", "2.4": "Suddenly, after lifting or bending" };
    assert.equal(nextIn(trouble(told), told, NOBODY), "2.5", "where, since when and how it started are not asked again");
    const leg = { ...told, "2.5": 6, "2.6": 8, "2.7": "Goes down my leg" };
    assert.equal(needsSide(leg, NOBODY), true);
    assert.equal(nextIn(trouble(leg), leg, NOBODY), "x.side", "which leg is the one follow-up");
    assert.equal(askFor("x.side", questions, leg, "en"), "Which leg?");
    assert.equal(askFor("x.side", questions, { "2.7": "Goes down my arm" }, "hi"), "कौन सा हाथ?");
    const left: SignupProfile = { ...NOBODY, extras: [{ key: "x.side", text: "left", words: "" }] };
    assert.equal(nextIn(trouble(leg), leg, left), "2.11");
    const all = { ...leg, "2.11": "Night", "2.9": ["Stairs"] };
    assert.equal(nextIn(trouble(all), all, left), null);
    assert.equal(finished(trouble(all), all), true);
    assert.equal(finished(trouble(leg), leg), false);
  });

  test("answers read the patient's way inside the sentence", () => {
    const q = (id: string) => questions.find((x) => x.questionId === id)!;
    const said: SignupProfile = { said: { "2.3": { text: "6 years", words: "It started like 6 years back" } }, extras: [{ key: "x.side", text: "left", words: "" }, { key: "x.test", text: "DSA", words: "" }], unsure: [] };
    assert.equal(phrase(q("2.3"), "More than a year", "en", said), "6 years", "their own words, where Kynex has them");
    assert.equal(phrase(q("2.3"), "More than a year", "en", NOBODY), "more than a year");
    assert.equal(phrase(q("2.1"), ["Lower back", "Neck"], "en", NOBODY), "lower back and neck");
    assert.equal(phrase(q("2.5"), 6, "en", NOBODY), "6 out of 10");
    assert.equal(phrase(q("2.5"), 6, "hi", NOBODY), "10 में से 6");
    assert.equal(phrase(q("2.7"), "Goes down my leg", "en", said), "goes down my left leg");
    assert.equal(phrase(q("2.7"), "Goes down my leg", "en", NOBODY), "goes down my leg");
    assert.equal(phrase(q("2.11"), "Night", "en", NOBODY), "at night");
    assert.equal(phrase(q("6.1"), ["Other test", "MRI"], "en", said), "DSA and MRI", "a test with no choice of its own is named");
    assert.equal(phrase(q("6.4"), ["Diabetes", "High BP"], "en", NOBODY), "diabetes and high BP");
    assert.equal(phrase(q("7.1"), { choice: "Walk to the temple" }, "en", NOBODY), "walk to the temple");
    assert.equal(phrase(q("7.3"), "3 days (recommended)", "en", NOBODY), "3 days a week");
  });

  test("what Kynex keeps in mind comes only from what the patient said", () => {
    assert.deepEqual(remembers({}, NOBODY), []);
    const p: SignupProfile = { said: {}, extras: [{ key: "x.exercise", text: "worse", words: "" }, { key: "x.helped", text: "nothing", words: "" }], unsure: [] };
    assert.deepEqual(remembers({ "6.5": ["Other treatments"] }, p), ["gently", "let_down"]);
    assert.deepEqual(remembers({ "6.5": ["Nothing yet"] }, p), ["gently"], "nothing was tried, so nothing has let them down");
  });
});
