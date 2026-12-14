/** Prescription integrity R4-R7 (docs/PRESCRIPTION-INTEGRITY.md): saved target = the tracker's effective target. SIMULATED. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { EXERCISES as ORIGINAL, ExerciseTracker as OriginalTracker } from "@kynex/motion";
import { ExerciseTracker as ExperimentalTracker, getExercise as experimentalExercise } from "@kynex/motion-experimental";
import { countedTarget, targetForResult, type RangeLevel } from "../src/care/counted-target.ts";

const RANGES: RangeLevel[] = ["reduced", "standard", "advanced"];
const close = (a: number | null, b: number | null) => (a === null || b === null ? a === b : Math.abs(a - b) < 1e-9);

test("R7: every exercise x both engines x three range levels: saved goal/rest = the tracker's effective target", () => {
  let n = 0;
  for (const d of ORIGINAL) {
    for (const range of RANGES) {
      const o = new OriginalTracker(d, { range } as never).repRule;
      const co = countedTarget(d.id, "original", range);
      if (o) { assert.ok(close(co.goal, o.target) && close(co.rest, o.rest) && co.tolerance === o.full && co.holdMs === o.holdMs, `original ${d.id} ${range}`); assert.equal(co.rangeApplied, false); }
      const xd = experimentalExercise(d.id)!;
      const x = new ExperimentalTracker(xd, { range }).repRule;
      const cx = countedTarget(d.id, "experimental", range);
      if (x) assert.ok(close(cx.goal, x.target) && close(cx.rest, x.rest) && cx.tolerance === x.full && cx.holdMs === x.holdMs, `experimental ${d.id} ${range}: ${cx.goal} vs ${x.target}`);
      if (!o && !x) assert.equal(co.goal, (d as { hold?: { threshold?: number } }).hold?.threshold ?? null);
      n++;
    }
  }
  assert.equal(n, 25 * 3);
});

test("R4: calf raise, standard range: experimental saves 3.5, original saves 5; a 3.6 cm raise reaches one and not the other", () => {
  const x = countedTarget("calf-raise", "experimental"), o = countedTarget("calf-raise", "original");
  assert.equal(x.goal, 3.5);
  assert.equal(o.goal, 5);
  const full = (t: typeof x) => t.rest! + t.tolerance! * (t.goal! - t.rest!);
  assert.ok(3.6 >= full(x), `experimental full at ${full(x)}`);
  assert.ok(3.6 < full(o), `original full at ${full(o)}`);
});

test("R5: the original engine never claims a range level it did not apply", () => {
  const o = countedTarget("squat", "original", "reduced"), s = countedTarget("squat", "original", "standard");
  assert.equal(o.rangeApplied, false);
  assert.equal(o.goal, s.goal);
  assert.equal(countedTarget("squat", "experimental", "reduced").rangeApplied, true);
});

test("R6: no substitution when the engine has no such exercise", () => {
  const c = countedTarget("not-an-exercise", "experimental");
  assert.equal(c.goal, null);
  assert.match(c.goalReason!, /no exercise/);
});

test("R2: the source is always the engine's built-in value", () => {
  for (const e of ["original", "experimental"] as const) assert.equal(countedTarget("squat", e).source, "engine-built-in");
});

test("QA D1: tap-counted and engine-less results claim no engine, target or tolerance", () => {
  for (const [mode, engine] of [["manual", null], ["manual", "original"], ["camera", null]] as const) {
    const t = targetForResult(mode, engine, "calf-raise", "standard");
    assert.deepEqual([t.engine, t.goal, t.rest, t.tolerance, t.source, t.rangeApplied], [null, null, null, null, null, null]);
    assert.ok(t.goalReason);
  }
  assert.equal(targetForResult("camera", "experimental", "calf-raise", "standard").goal, 3.5);
});
