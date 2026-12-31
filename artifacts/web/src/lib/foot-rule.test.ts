import assert from "node:assert/strict";
import { test } from "node:test";
import { EXERCISES, ExerciseTracker, framingFor, getExercise, type PoseFrame } from "@kynex/motion-experimental";
import { makeFrame } from "../../../../lib/motion-experimental/test/synthetic.ts";
import { EXPERIMENTAL_SWITCHES, TEST_ACCOUNT_DEFAULTS } from "./camera-switches.ts";
import { footRule } from "./foot-rule.ts";

/** The synthetic person scaled about the top of the picture so that the ankles stand at image height `y`. */
const feetAt = (f: PoseFrame, y: number, presence = 1): PoseFrame => {
  const k = y / Math.max(f.image[27]!.y, f.image[28]!.y);
  return { ...f, image: f.image.map((p, i) => ({ ...p, y: p.y * k, presence: i >= 27 ? presence : 1 })) };
};
const placed = (id: string, narrow: boolean, y: number, presence = 1): boolean => {
  const def = getExercise(id)!, tr = new ExerciseTracker(def, { placement: true, framing: framingFor(def), ...footRule(def, narrow) });
  for (let t = 0; t <= 2000; t += 50) tr.update(feetAt(makeFrame(t, {}), y, presence));
  return tr.snapshot().placed;
};

test("off: every exercise keeps the 0.90 foot rule", () => {
  for (const d of EXERCISES) assert.deepEqual(footRule(d, false), { startFootRoom: 0.9 }, d.id);
  assert.equal(placed("squat", false, 0.92), false);
});
test("on: only exercises measured from a standing reference keep the rule", () => {
  assert.deepEqual(footRule(getExercise("calf-raise")!, true), { startFootRoom: 0.9 });
  for (const id of ["squat", "forward-lunge"]) assert.deepEqual(footRule(getExercise(id)!, true), {}, id);
  for (const d of EXERCISES) assert.equal("startFootRoom" in footRule(d, true), !!d.metric.baselineOf, d.id);
});
test("on: feet low but seen may start; feet not seen may not", () => {
  assert.equal(placed("squat", true, 0.92), true);
  assert.equal(placed("squat", true, 0.92, 0.2), false, "feet the model does not see still stop the start");
  assert.equal(placed("squat", true, 1.05), false, "feet below the picture still stop the start");
  assert.equal(placed("calf-raise", true, 0.92), false);
});
test("off for patients and not a test-account default: test link only", () => {
  assert.equal(EXPERIMENTAL_SWITCHES.narrowFootRule, false);
  assert.equal("narrowFootRule" in TEST_ACCOUNT_DEFAULTS, false);
});
