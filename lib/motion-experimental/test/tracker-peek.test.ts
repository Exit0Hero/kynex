// Criteria: docs/camera-evidence/2026-12-23_manual-fallback-carryover-criteria.md, addendum rule 10.
import assert from "node:assert/strict";
import { test } from "node:test";
import { getExercise } from "../src/exercises/index.ts";
import { ExerciseTracker } from "../src/tracker.ts";
import { run, wave } from "./synthetic.ts";

test("peek: reports counted reps, leaves the tracker running, never includes the rep in progress", () => {
  const def = getExercise("shoulder-abduction")!;
  const frames = run(7000, (t) => ({ abdL: wave(t, 20, 160, 2000), abdR: 15 }));
  const a = new ExerciseTracker(def), b = new ExerciseTracker(def);
  // Stop mid-way through the 3rd rep (t = 5.0 s: arm near the top).
  const cut = frames.findIndex((f) => f.t >= 5000);
  for (const f of frames.slice(0, cut)) { a.update(f); b.update(f); }
  const mid = a.peek();
  assert.equal(mid.reps.filter((r) => r.side === "left").length, 2, "two finished reps; the third is still in progress");
  const again = a.peek();
  assert.deepEqual(again.reps, mid.reps, "peek ends nothing");
  for (const f of frames.slice(cut)) { a.update(f); b.update(f); }
  const done = a.finish(), ref = b.finish();
  assert.equal(done.reps.length, ref.reps.length, "the tracker kept counting after peek");
  assert.deepEqual(done.reps.map((r) => [r.side, r.full, Math.round(r.peak)]), ref.reps.map((r) => [r.side, r.full, Math.round(r.peak)]));
  assert.equal(mid.reps.length, 2, "an earlier peek is a copy, not a live view");
});
