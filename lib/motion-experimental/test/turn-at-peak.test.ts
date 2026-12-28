/**
 * Body turn at each rep's peak (28 Dec 2026, criteria bench/results/2026-12-28-view-at-peak/CRITERIA.md, rule V2).
 * Diagnostics only. SIMULATED (test/synthetic.ts).
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { getExercise } from "../src/exercises/index.ts";
import { ExerciseTracker } from "../src/tracker.ts";
import type { PoseFrame } from "../src/types.ts";
import { run } from "./synthetic.ts";

const tri = (t: number, a: number) => (t >= a && t < a + 2000 ? 20 + 140 * (1 - Math.abs(t - a - 1000) / 1000) : 20);
function reps(turn: number, edit: (f: PoseFrame) => PoseFrame = (f) => f) {
  const tr = new ExerciseTracker(getExercise("shoulder-abduction")!, {});
  for (const f of run(9000, (t) => ({ abdL: Math.max(tri(t, 3000), tri(t, 6000)), abdR: 20, turn }))) tr.update(edit(f));
  return tr.finish().reps.filter((r) => r.full);
}

test("V2 a rep facing the camera records a turn of about 0 deg", () => {
  const r = reps(0);
  assert.equal(r.length, 2);
  for (const x of r) assert.ok(Math.abs(x.observations!.turnAtPeak!) <= 5, String(x.observations?.turnAtPeak));
});

test("V2 the same rep at a 40 deg turn records 40 +- 5 deg", () => {
  const r = reps(40);
  assert.equal(r.length, 2);
  for (const x of r) assert.ok(Math.abs(x.observations!.turnAtPeak! - 40) <= 5, String(x.observations?.turnAtPeak));
});

test("V2 turn unknown (hips and shoulders not visible enough) records null", () => {
  const low = new Set([11, 12, 23, 24]);
  // Visibility 0.45 on the turn landmarks: below the 0.5 the turn needs; the arm landmarks stay visible.
  const r = reps(0, (f) => ({ ...f, world: f.world.map((p, i) => (low.has(i) ? { ...p, visibility: 0.45 } : p)), image: f.image.map((p, i) => (low.has(i) ? { ...p, visibility: 0.45 } : p)) }));
  assert.ok(r.length >= 1, "control: reps still counted");
  for (const x of r) assert.equal(x.observations!.turnAtPeak, null);
});
