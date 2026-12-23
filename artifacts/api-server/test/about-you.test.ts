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

  test("the sheet asks the questions in the project head's order (17 Dec 2026; how it started and where the pain goes came back with the conversation, 23 Dec)", () => {
    assert.deepEqual(
      active.map((q) => q.questionId),
      ["1.2", "1.3", "5.1", "5.2", "2.1", "2.3", "2.4", "2.5", "2.6", "2.7", "2.8", "2.9", "2.11", "5.15", "5.21", "5.20", "4.12", "4.7", "5.10", "5.3", "5.22", "5.11", "5.12", "5.17", "6.1", "6.7", "6.4", "6.5", "7.1", "7.3", "7.4"],
    );
    for (const gone of ["1.1", "3.1", "3.10"]) assert.ok(!active.some((q) => q.questionId === gone), `${gone} is switched off`);
  });

  test("women's questions, and the walking aid, follow the answers before them", () => {
    const by = (id: string) => active.find((q) => q.questionId === id)!;
    const woman = { dateOfBirth: null, gender: "female" };
    const man = { dateOfBirth: null, gender: "male" };
    const now = new Date("2026-12-17");
    assert.equal(isVisible(by("5.21"), woman, {}, now), true, "children: women only");
    assert.equal(isVisible(by("5.21"), man, {}, now), false);
    assert.equal(isVisible(by("5.20"), woman, { "5.21": "2 children" }, now), true, "caesarean: women with children");
    assert.equal(isVisible(by("5.20"), woman, { "5.21": "No children" }, now), false);
    assert.equal(isVisible(by("5.20"), woman, {}, now), false);
    assert.equal(isVisible(by("5.20"), man, { "5.21": "2 children" }, now), false);
    assert.equal(isVisible(by("5.15"), { dateOfBirth: "1970-01-01", gender: "female" }, {}, now), true, "menopause: women over 45");
    assert.equal(isVisible(by("5.17"), man, { "2.6": 7 }, now), true, "walking aid: worst pain 7 or more");
    assert.equal(isVisible(by("5.17"), man, { "2.6": 6 }, now), false);
    assert.equal(isVisible(by("5.17"), man, {}, now), false);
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
