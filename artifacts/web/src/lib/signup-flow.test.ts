import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { lastLineSeen, moveOnFrom, safetyButton, TAP_PAUSE_MS, tapCounts } from "./signup-flow.ts";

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

describe("a safety line is never answered unseen", () => {
  test("the last line counts as seen only when its lower edge is inside what the screen shows", () => {
    assert.equal(lastLineSeen(700, 520), false, "below the edge: not seen");
    assert.equal(lastLineSeen(521, 520), true, "a hair over is still seen");
    assert.equal(lastLineSeen(520, 520), true);
    assert.equal(lastLineSeen(300, 520), true, "everything fits (a large screen): seen at once");
  });

  test("until then the button only shows the rest; after it, None of these, or Next when something is ticked", () => {
    assert.equal(safetyButton(false, 0), "rest");
    assert.equal(safetyButton(false, 2), "rest", "a tick does not unlock Next before the last line is seen");
    assert.equal(safetyButton(true, 0), "none");
    assert.equal(safetyButton(true, 1), "next");
  });

  test("the safety question uses this rule on both ways, and has no other way to reach None of these or Next", () => {
    const page = read("../pages/patient/QuestionnaireTwelve.tsx");
    const safety = page.slice(page.indexOf("function SafetyQuestion("));
    assert.match(safety, /useSeenLast</);
    // Two pages, one for each way. Each marks the end of its own lines and asks the rule before showing its button.
    const ways = ["function SafetyChoose(", "function SafetyAsk("].map((f) => safety.slice(safety.indexOf(f)).split(/\n}\n/)[0]!);
    for (const way of ways) {
      assert.equal((way.match(/useSeenLast</g) ?? []).length, 1);
      assert.equal((way.match(/ref=\{endRef\}/g) ?? []).length, 1, "the end of the list is marked");
      assert.equal((way.match(/safetyButton\(seen,/g) ?? []).length, 1);
      // Every way forward sits in the button at the foot, behind the rule.
      const rule = way.indexOf("safetyButton(seen,");
      for (const m of way.matchAll(/onClick=\{(onNext|onNone)\}/g)) assert.ok(rule > 0 && m.index > rule && rule > way.indexOf("foot={foot("), "a way forward outside the rule");
      assert.ok(way.includes("onClick={onNext}"));
    }
    // On the screen way "None of these" is a line the patient chooses, and Next waits until something is chosen.
    assert.match(ways[0]!, /disabled=\{busy \|\| picked\.length === 0\}/);
    // A long question comes in parts: each part is a fresh page, so its own last line has to be seen, and nothing is
    // saved before the last part.
    assert.match(safety, /<SafetyChoose\s+key=\{part\}/);
    assert.match(safety, /<SafetyAsk\s+key=\{part\}/);
    assert.equal((safety.match(/last \? save\(orNone\(/g) ?? []).length, 2);
    // A sign the patient mentioned is never filled in and never swept up by "None": it waits for its own yes or no.
    assert.match(safety, /yn\[l\] === undefined && !told\[l\]/);
    assert.match(safety, /here\.every\(\(l\) => now\[l\] !== undefined\)\) forward\(now\)/);
    assert.match(safety, /if \(open\) return setCheck\(open\)/);
    assert.match(safety, /See the rest/);
    assert.match(safety, /बाकी देखें/);
    assert.match(read("./use-seen-last.ts"), /lastLineSeen\(/);
  });
});
