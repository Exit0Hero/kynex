import assert from "node:assert/strict";
import { test } from "node:test";
import { EXERCISES, ExerciseTracker, framingFor, getExercise, type PoseFrame, type TrackerOptions } from "@kynex/motion-experimental";
import { makeFrame } from "../../../../lib/motion-experimental/test/synthetic.ts";
import { footRule, toeRule } from "./foot-rule.ts";

/** A standing person with the ankles at image height `ankle` and the toes at `toe`, the toes scored present with `presence`. */
const feet = (f: PoseFrame, ankle: number, toe: number, presence: number): PoseFrame => {
  const k = ankle / Math.max(f.image[27]!.y, f.image[28]!.y);
  return { ...f, image: f.image.map((p, i) => ({ ...p, y: i >= 31 ? toe : p.y * k, presence: i >= 31 ? presence : 1 })) };
};
const placed = (id: string, ankle: number, toe: number, presence = 1, then?: [number, number]) => {
  const def = getExercise(id)!, options: TrackerOptions = { placement: true, framing: framingFor(def), ...footRule(def, true), ...toeRule(def, true) };
  const tr = new ExerciseTracker(def, options), run = (from: number, to: number, a: number, b: number, p: number) => { for (let t = from; t <= to; t += 50) tr.update(feet(makeFrame(t, {}), a, b, p)); };
  run(0, 2000, ankle, toe, presence);
  if (then) run(2050, 4000, then[0], then[1], 0.1);
  return tr.snapshot();
};

test("off: no exercise gets the toe check", () => { for (const d of EXERCISES) assert.deepEqual(toeRule(d, false), {}, d.id); });
test("on: exactly the exercises freed from the 0.90 rule get the toe check", () => {
  for (const d of EXERCISES) assert.equal(toeRule(d, true).startToesSeen === true, !("startFootRoom" in footRule(d, true)), d.id);
});
test("low feet start only with both toes seen and inside the picture", () => {
  for (const id of ["squat", "forward-lunge"]) {
    assert.equal(placed(id, 0.92, 0.98).placed, true, id);
    assert.equal(placed(id, 0.95, 1.03).placed, false, `${id}: toes below the picture, scored as present`);
    assert.equal(placed(id, 0.92, 0.98, 0.3).placed, false, `${id}: toes placed inside the picture but not seen`);
  }
});
test("the person is told their feet are out of view", () => {
  assert.deepEqual(placed("squat", 0.95, 1.03).framing, { missing: [31, 32], edges: ["bottom"], view: "front" });
});
test("start only: toes lost later do not stop counting", () => { assert.equal(placed("squat", 0.92, 0.98, 1, [0.95, 1.03]).placed, true); });
test("exercises that need only the upper body never look at the toes", () => {
  const upper = EXERCISES.filter((d) => d.position === "standing" && framingFor(d) !== "full" && !d.metric.baselineOf);
  assert.ok(upper.length > 0);
  for (const d of upper) assert.equal(placed(d.id, 0.9, 1.4, 0).placed, true, d.id);
});
