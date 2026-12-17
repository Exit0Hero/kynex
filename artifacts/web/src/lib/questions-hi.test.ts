import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
// The sheet checker has no imports of its own, so the test can read the bundled sheet the same way the server does.
import { checkSheet } from "../../../api-server/src/questions/sheet.ts";
import { AREAS_HI, CHAPTERS_HI, optionText, QUESTIONS_HI, questionText } from "./questions-hi.ts";

const sheet = checkSheet(readFileSync(new URL("../../../api-server/seed/questions.csv", import.meta.url), "utf8"));
assert.ok(sheet.ok, "the bundled sheet has no errors");
const active = sheet.questions.filter((q) => q.active);

/** Answers that read the same in both languages. */
const SAME = /^(\d+|X-ray|MRI|CT)$/;
/** Types whose answers are not a list of words (their Hindi is on the screen itself). */
const NOT_A_LIST = new Set(["Number: age", "Number: height", "Number: weight", "Slider 0-10", "Goal picker", "Body map", "Steps: link app or type", "Text x3, each rated 0-10"]);

describe("every active sign-up question has its Hindi (D-100)", () => {
  for (const q of active) {
    test(`${q.questionId} ${q.prompt.slice(0, 40)}`, () => {
      const e = QUESTIONS_HI[q.questionId];
      assert.ok(e, `no Hindi for ${q.questionId}. Add it to lib/questions-hi.ts.`);
      assert.equal(e.en, q.prompt, `${q.questionId}: the English changed on the sheet, so the Hindi must be checked again.`);
      assert.notEqual(questionText(q, "hi"), q.prompt);
      assert.ok(CHAPTERS_HI[q.chapter], `no Hindi for the chapter "${q.chapter}"`);
      if (q.answerType === "Slider 0-10") assert.ok(e.ends, "a slider needs its two end labels in Hindi");
      if (!NOT_A_LIST.has(q.answerType)) {
        for (const o of q.options) assert.ok(SAME.test(o) || optionText(q, o, "hi") !== o, `${q.questionId}: no Hindi for the answer "${o}"`);
      }
    });
  }

  test("an edited English question shows in English, never an out-of-date Hindi line", () => {
    const q = active.find((x) => x.questionId === "2.3")!;
    assert.notEqual(questionText(q, "hi"), q.prompt);
    assert.equal(questionText({ ...q, prompt: "How long has it hurt?" }, "hi"), "How long has it hurt?");
  });

  test("the body map areas all have Hindi", () => {
    for (const [a, hi] of Object.entries(AREAS_HI)) assert.ok(hi && hi !== a);
  });

  test("the Hindi has no textbook words D-100 replaced", () => {
    const text = JSON.stringify(QUESTIONS_HI);
    assert.ok(!/की ओर|घुटनों|स्थिर रहिए/.test(text));
  });
});
