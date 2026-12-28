import assert from "node:assert/strict";
import { test } from "node:test";
import { bothWays, FIRST_REP, nameAndDose, sideLabel, sideNext, sideStart } from "./guidance.ts";

test("a leg or arm exercise names the limb, and again when the side changes", () => {
  assert.equal(sideStart("straight-leg-raise", "left")!.en, "Use your left leg.");
  assert.equal(sideNext("straight-leg-raise", "right")!.en, "Now your right leg.");
  assert.equal(sideStart("shoulder-flexion", "right")!.en, "Use your right arm.");
  assert.equal(sideLabel("seated-knee-extension", "left").en, "Left leg");
});

test("single-leg balance says which leg to stand on: the tracked side is the lifted foot", () => {
  assert.equal(sideStart("single-leg-stance", "left")!.en, "Stand on your right leg.");
  assert.equal(sideNext("single-leg-stance", "right")!.en, "Now stand on your left leg.");
  assert.equal(sideLabel("single-leg-stance", "left").hi, "राइट पैर पर");
});

test("an exercise with no named limb keeps the plain side line", () => {
  assert.equal(sideStart("squat", "left"), null);
  assert.equal(sideLabel("squat", "left").en, "Left side");
});

test("left-and-right exercises say which way first", () => {
  assert.equal(bothWays("neck-rotation").en, "Turn to your left first, then to your right.");
  assert.equal(bothWays("neck-side-bend").en, "Tilt to your left first, then to your right.");
  assert.equal(bothWays("marching").en, "Left side first, then right.");
});

test("the first-rep line never says baseline", () => {
  assert.ok(!/baseline/i.test(FIRST_REP.en));
});

test("name and dose: reps, sets only when more than one, holds in seconds", () => {
  const squat = { en: "Squat", hi: "स्क्वाट" };
  assert.equal(nameAndDose(squat, { reps: true, perSet: 10, sets: 1, holdSeconds: 10 }).en, "Squat. 10 reps.");
  assert.equal(nameAndDose(squat, { reps: true, perSet: 8, sets: 2, holdSeconds: 10 }).en, "Squat. 2 sets. 8 reps.");
  assert.equal(nameAndDose({ en: "Forearm plank", hi: "प्लैंक" }, { reps: false, perSet: 1, sets: 1, holdSeconds: 10 }).en, "Forearm plank. Hold for 10 seconds.");
});
