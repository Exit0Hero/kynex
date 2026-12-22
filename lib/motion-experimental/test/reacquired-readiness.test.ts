/**
 * Person re-acquisition (13 Dec 2026): a frame marked `reacquired` (the web person-tracking layer re-acquired the person
 * by body-size continuity, not continuous tracking) pauses counting until a fresh readiness confirmation: the existing
 * re-placement (start position for REPLACE_IN_MS) and the rest zone. SIMULATED (test/synthetic.ts).
 * Criteria: docs/camera-evidence/2026-12-13_person-reacquisition-criteria.md (RQ18).
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { getExercise } from "../src/exercises/index.ts";
import { ExerciseTracker, type TrackerOptions } from "../src/tracker.ts";
import type { PoseFrame } from "../src/types.ts";
import { run } from "./synthetic.ts";

const tri = (t: number, a: number) => (t >= a && t < a + 2000 ? 20 + 140 * (1 - Math.abs(t - a - 1000) / 1000) : 20);
const arm = (t: number) => Math.max(tri(t, 3000), tri(t, 8100), tri(t, 11500));
function go(flagAt: number | null, o: TrackerOptions) {
  const tr = new ExerciseTracker(getExercise("shoulder-abduction")!, o);
  const ev: { t: number; type: string; ok?: boolean }[] = [];
  let flagged = false;
  for (const f0 of run(15000, (t) => ({ abdL: arm(t), abdR: 20 }))) {
    const f: PoseFrame = flagAt !== null && !flagged && f0.t >= flagAt ? ((flagged = true), { ...f0, reacquired: true }) : f0;
    for (const e of tr.update(f)) ev.push({ t: f.t, type: e.type, ...(e.type === "placement" ? { ok: e.ok } : {}) });
  }
  return { r: tr.finish(), ev };
}
const full = (x: ReturnType<typeof go>) => x.r.reps.filter((r) => r.full).length;

test("RQ18 re-acquired: counting pauses for a fresh placement; earlier reps kept; counting resumes after readiness", () => {
  const base = go(null, { placement: true });
  const re = go(8000, { placement: true });
  assert.equal(full(base), 3, "control: all three reps without re-acquisition");
  assert.ok(re.ev.some((e) => e.type === "placement" && e.ok === false && e.t >= 8000 && e.t < 8100), "paused at the re-acquired frame");
  assert.ok(re.r.reps.some((r) => r.full && r.startMs < 8000), "the rep before the loss is kept");
  assert.equal(re.r.reps.filter((r) => r.full && r.startMs >= 8000 && r.startMs < 10500).length, 0, "no rep before fresh readiness");
  assert.ok(re.ev.some((e) => e.type === "placement" && e.ok === true && e.t > 8000), "fresh placement confirmed");
  assert.equal(re.r.reps.filter((r) => r.full && r.startMs >= 11000).length, 1, "counting resumes after readiness");
});
test("RQ18 without the placement option: the next rep needs the rest zone first; later reps still count", () => {
  const re = go(8000, {});
  assert.ok(re.r.reps.some((r) => r.full && r.startMs < 8000));
  assert.equal(re.r.reps.filter((r) => r.full && r.startMs >= 11000).length, 1);
});

test("a short reacquisition mid-raise cannot join two subjects into one rep in practice", () => {
  const before = go(null, {});
  assert.equal(full(before), 3);
  const re = go(4000, { resetCycleOnReacquisition: true });
  assert.equal(re.r.reps.filter(r => r.startMs < 4000 && r.endMs >= 4000).length, 0);
  assert.equal(full(re), 2);
});
