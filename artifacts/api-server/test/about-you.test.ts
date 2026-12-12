import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, test } from "node:test";
import { checkAnswer, isVisible } from "../src/questionnaire/logic.ts";
import { checkSheet } from "../src/questions/sheet.ts";

/** "About you" (gender, then age, height and weight) is asked first, as in the approved design. */
describe("about you", async () => {
  const sheet = checkSheet(await readFile(new URL("../seed/questions.csv", import.meta.url), "utf8"));
  assert.ok(sheet.ok, "the bundled sheet has no errors");
  const active = sheet.questions.filter((q) => q.active).sort((a, b) => a.sortOrder - b.sortOrder);

  test("the bundled sheet starts with gender, age, height and weight", () => {
    assert.deepEqual(
      active.slice(0, 4).map((q) => q.answerType),
      ["Single choice (cards)", "Number: age", "Number: height", "Number: weight"],
    );
  });

  test("an age under 18 is turned away", () => {
    const age = active.find((q) => q.answerType === "Number: age")!;
    assert.deepEqual(checkAnswer(age, 52), { ok: true, value: 52 });
    const child = checkAnswer(age, 15);
    assert.ok(!child.ok && /18 and over/.test(child.message));
  });

  test("conditions read the sign-up answers when the account has no gender or birth date", () => {
    const q = { ...active[0]!, showOnlyIf: "Gender = Female and age over 45" };
    const none = { dateOfBirth: null, gender: null };
    assert.equal(isVisible(q, none, { "1.2": "Female", "1.3": 52 }, new Date()), true);
    assert.equal(isVisible(q, none, { "1.2": "Male", "1.3": 52 }, new Date()), false);
    assert.equal(isVisible(q, none, { "1.2": "Female", "1.3": 30 }, new Date()), false);
  });
});
