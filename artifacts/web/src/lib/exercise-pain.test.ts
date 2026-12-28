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

test("the extreme-pain step calls it, and the camera screen stops the counter asking for another first rep", () => {
  const src = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
  const assistant = src("../components/next/Assistant.tsx");
  const painCase = assistant.slice(assistant.indexOf('case "report_extreme_pain"'), assistant.indexOf('case "answer_card"'));
  assert.match(painCase, /exercisePain\(\)/);
  const run = src("../components/ExerciseRun.tsx");
  assert.match(run, /onExercisePain\(/);
  assert.match(run, /endRangeTries\?\.\(\)/);
});
