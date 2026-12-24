import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { moveOnFrom, TAP_PAUSE_MS, tapCounts } from "./signup-flow.ts";

const read = (file: string) => readFileSync(new URL(file, import.meta.url), "utf8");

describe("a sign-up question is never skipped", () => {
  test("the screen moves on only from the question that was answered", () => {
    assert.equal(moveOnFrom(3, 3, 4), 4);
    assert.equal(moveOnFrom(4, 3, 4), 4, "already moved: a second save of the same question moves nothing");
    assert.equal(moveOnFrom(2, 3, 4), 2, "the person went back: they stay where they are");
    assert.equal(moveOnFrom("s5", "s5", "s6"), "s6");
    assert.equal(moveOnFrom("s6", "s5", "s6"), "s6");
  });

  test("the recording of 23 Dec: a choice tapped, then changed, moves on once, to the very next question", () => {
    // "What does a normal day look like" is page 7; "Do you often lift heavy things" is page 8.
    let page = 7;
    const firstSave = () => (page = moveOnFrom(page, 7, 8));
    const secondSave = () => (page = moveOnFrom(page, 7, 8));
    firstSave();
    secondSave();
    assert.equal(page, 8, "the lifting question is shown, not passed");
  });

  test("both sign-up pages move on through this rule, and neither counts on from wherever the screen happens to be", () => {
    const classic = read("../pages/patient/QuestionnaireClassic.tsx");
    assert.match(classic, /moveOnFrom\(/);
    assert.doesNotMatch(classic, /const next = \(i \?\? 0\) \+ 1;/, "the old way: one more than the page showing");
    const twelve = read("../pages/patient/QuestionnaireTwelve.tsx");
    assert.match(twelve, /moveOnFrom\(/);
  });
});

describe("a second tap never lands on the next page", () => {
  test("taps are ignored for a moment after a page comes up", () => {
    assert.equal(tapCounts(1000, 1000), false);
    assert.equal(tapCounts(1000 + TAP_PAUSE_MS - 1, 1000), false);
    assert.equal(tapCounts(1000 + TAP_PAUSE_MS, 1000), true);
    assert.ok(TAP_PAUSE_MS >= 350 && TAP_PAUSE_MS <= 600, "long enough for a double tap, too short to notice");
  });

  test("both sign-up pages pause taps on every page change", () => {
    for (const file of ["../pages/patient/QuestionnaireClassic.tsx", "../pages/patient/QuestionnaireTwelve.tsx"]) assert.match(read(file), /useTapPause\(/, file);
  });

  test("Save and finish later is at the top of the page, away from the main button", () => {
    for (const file of ["../pages/patient/QuestionnaireClassic.tsx", "../pages/patient/QuestionnaireTwelve.tsx"]) {
      const code = read(file);
      // Whatever sits in the foot of a page (where Next and Continue are), "finish later" is not there.
      for (const foot of code.match(/<FlowFoot[\s\S]*?<\/FlowFoot>/g) ?? []) assert.doesNotMatch(foot, /finish later|T\.later|<FinishLater/, `${file}: finish later is in a foot`);
      assert.match(code, /<FinishLater/, `${file}: the link is on the page`);
    }
  });
});
