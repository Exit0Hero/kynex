import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { exercisePain, onExercisePain } from "./exercise-pain.ts";

test("pain reported during an exercise reaches the camera screen, and nothing else after it closes", () => {
  let calls = 0;
  const off = onExercisePain(() => calls++);
  exercisePain();
  assert.equal(calls, 1);
  off();
  exercisePain();
  assert.equal(calls, 1);
});

// Fork (29 Dec 2026 sync): the first-rep retry this stops belongs to upstream's counter (b1590594, 7a3adc60), which this fork did not
// take (docs/camera-evidence/2026-12-29_upstream-camera-overlap.md); the fork's counter never asks for a second first rep.
test("the extreme-pain step calls it, and the camera screen stops the counter asking for another first rep", { todo: "upstream first-rep retry not in this fork; pending the project head's camera decision" }, () => {
  const src = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
  const assistant = src("../components/next/Assistant.tsx");
  const painCase = assistant.slice(assistant.indexOf('case "report_extreme_pain"'), assistant.indexOf('case "answer_card"'));
  assert.match(painCase, /exercisePain\(\)/);
  const run = src("../components/ExerciseRun.tsx");
  assert.match(run, /onExercisePain\(/);
  assert.match(run, /endRangeTries\?\.\(\)/);
});
