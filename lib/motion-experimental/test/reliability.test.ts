/**
 * Final camera sprint, Section 6 (CAMERA_ROADMAP.md, measurement reliability record, RL1/RL2). SIMULATED.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { getExercise } from "../src/exercises/index.ts";
import { reliabilityOf, viewOf } from "../src/reliability.ts";
import { toSavedAnalysis } from "../src/saved.ts";
import { ExerciseTracker } from "../src/tracker.ts";
import { run, wave } from "./synthetic.ts";

test("RL2: squat at turn 0 / 45 / 80 deg: front / diagonal / side; depth / partly-depth / image-plane", () => {
  assert.deepEqual([0, 45, 80].map((d) => viewOf(d)), ["front", "diagonal", "side"]);
  assert.deepEqual([0, 45, 80].map((d) => reliabilityOf("squat", d).observability), ["depth", "partly-depth", "image-plane"]);
  for (const d of [0, 45, 80]) {
    const r = reliabilityOf("squat", d);
    assert.equal(r.quantity, "relative-range");
    assert.equal(r.angleSource, "estimated-3d");
    assert.equal(r.supported, true);
    assert.equal(r.evidence, "measured-view-bias");
    assert.equal(r.clinicallyValidated, false);
  }
});

test("RL2: side bend (image-plane metric, frontal plane): supported facing the camera, not side-on", () => {
  assert.equal(reliabilityOf("side-bend", 0).supported, true);
  assert.equal(reliabilityOf("side-bend", 0).observability, "image-plane");
  const side = reliabilityOf("side-bend", 80);
  assert.equal(side.supported, false);
  assert.equal(side.observability, "depth");
  assert.ok(side.reason);
});

test("RL2: no view measured, or an undeclared exercise: unknown, never claimed", () => {
  assert.equal(reliabilityOf("squat", null).view, null);
  assert.equal(reliabilityOf("squat", null).observability, "unknown");
  const other = reliabilityOf("neck-rotation", 0);
  assert.equal(other.plane, "unknown");
  assert.equal(other.angleSource, "other");
  assert.equal(other.evidence, "geometric-rule-only");
});

test("RL1: every analysed squat rep carries the record, and it is saved", () => {
  const tr = new ExerciseTracker(getExercise("squat")!, {});
  for (const f of run(12000, (t) => ({ kneeFlex: t < 1500 ? 0 : wave(t - 1500, 0, 95, 3000) }), 30)) tr.update(f);
  const reps = tr.finish().reps;
  assert.ok(reps.length >= 3);
  for (const r of reps) {
    assert.equal(r.analysis?.reliability.view, "front");
    assert.equal(r.analysis?.reliability.observability, "depth");
    assert.deepEqual(toSavedAnalysis(r.analysis!).reliability, r.analysis!.reliability);
  }
});
