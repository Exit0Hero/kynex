// Brief pose loss during a rep (docs/camera-evidence/2026-12-24_brief-loss-criteria.md, B2).
import assert from "node:assert/strict";
import { test } from "node:test";
import { ExerciseTracker } from "../src/tracker.ts";
import { getExercise } from "../src/exercises/index.ts";
import { makeFrame } from "./synthetic.ts";

const DT = 62;
function stand(tr: ExerciseTracker, t0: number, ms: number): number {
  let t = t0;
  for (; t < t0 + ms; t += DT) tr.update(makeFrame(t, { kneeFlex: 0 }));
  return t;
}
/** One squat to `depth` degrees; `gapMs` of no detections after reaching it; the first frame back optionally flagged. */
function squat(tr: ExerciseTracker, t0: number, depth: number, gapMs: number, flag: "briefGap" | "reacquired" | null): number {
  let t = t0;
  for (let a = 0; a <= depth; a += 5, t += DT / 1.5) tr.update(makeFrame(t, { kneeFlex: a }));
  t += gapMs;
  let first = true;
  for (let a = depth; a >= 0; a -= 5, t += DT / 1.5) {
    const f = makeFrame(t, { kneeFlex: a });
    if (first && flag) Object.assign(f, { [flag]: true });
    first = false;
    tr.update(f);
  }
  return stand(tr, t, 1500);
}
const make = (on: boolean) => new ExerciseTracker(getExercise("squat")!, { resetCycleOnReacquisition: true, ...(on ? { briefGapResume: true } : {}) } as never);

test("a 1.2 s loss at the bottom of a full rep, same person back: the rep counts (rule on)", () => {
  const tr = make(true);
  squat(tr, stand(tr, 0, 2500), 90, 1200, "briefGap");
  assert.equal(tr.snapshot().reps.full, 1);
});

test("rule off: the same loss still drops the rep (unchanged behaviour)", () => {
  const tr = make(false);
  squat(tr, stand(tr, 0, 2500), 90, 1200, "briefGap");
  assert.equal(tr.snapshot().reps.total, 0);
});

test("a 1.6 s loss is not brief: dropped", () => {
  const tr = make(true);
  squat(tr, stand(tr, 0, 2500), 90, 1600, "briefGap");
  assert.equal(tr.snapshot().reps.full, 0);
});

test("a brief loss before full depth: dropped (nothing is invented)", () => {
  const tr = make(true);
  squat(tr, stand(tr, 0, 2500), 40, 1200, "briefGap");
  assert.equal(tr.snapshot().reps.full, 0);
});

test("a re-acquired person (identity not established) is never a brief resume", () => {
  const tr = make(true);
  squat(tr, stand(tr, 0, 2500), 90, 1200, "reacquired");
  assert.equal(tr.snapshot().reps.full, 0);
});
