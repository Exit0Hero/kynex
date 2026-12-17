/**
 * P3-1 / D-MR-1 (CAMERA_ROADMAP.md MR1-MR2). Stepping toward or away from the phone bends the knees; with the feet moving
 * it must not be recorded as a squat rep or partial. Synthetic poses (SIMULATED).
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { getExercise } from "../src/exercises/index.ts";
import { ExerciseTracker, STEPPING_TEST_LIMIT, type TrackerOptions } from "../src/tracker.ts";
import type { PoseFrame } from "../src/types.ts";
import { makeFrame, run, wave } from "./synthetic.ts";

/** Moves and scales the whole picture about the feet (a step toward the phone makes the person bigger and lower). */
function shift(f: PoseFrame, dx: number, dy: number, scale = 1): PoseFrame {
  const ax = (f.image[27]!.x + f.image[28]!.x) / 2, ay = (f.image[27]!.y + f.image[28]!.y) / 2;
  return { ...f, image: f.image.map((p) => ({ ...p, x: ax + (p.x - ax) * scale + dx, y: ay + (p.y - ay) * scale + dy })) };
}
// The rule is behind a test switch (off by default since 7 Dec 2026, SR1 not met): these tests switch it on.
const RULE_ON = { overrides: { reps: { plantedFeet: STEPPING_TEST_LIMIT } } };
const outcome = (frames: PoseFrame[], opts: TrackerOptions = RULE_ON) => {
  const tr = new ExerciseTracker(getExercise("squat")!, opts);
  for (const f of frames) tr.update(f);
  const reps = tr.finish().reps;
  return { full: reps.filter((r) => r.full).length, partial: reps.filter((r) => !r.full).length };
};
/** Largest feet travel (body heights) between the start and end of any movement the tracker would treat as a rep. */
function feetTravelInReps(frames: PoseFrame[]): number {
  const tr = new ExerciseTracker(getExercise("squat")!, { overrides: { reps: { plantedFeet: 0 } } });
  for (const f of frames) tr.update(f);
  const feet = (f: PoseFrame) => [(f.image[27]!.x + f.image[28]!.x) / 2, (f.image[27]!.y + f.image[28]!.y) / 2] as const;
  let best = 0;
  for (const r of tr.finish().reps) {
    const w = frames.filter((f) => f.t >= r.startMs && f.t <= r.endMs);
    for (const f of w) best = Math.max(best, Math.hypot(feet(f)[0] - feet(w[0]!)[0], feet(f)[1] - feet(w[0]!)[1]) / H);
  }
  return best;
}
// Body height in the picture (shoulders to ankles) of the synthetic person.
const H = (() => { const f = makeFrame(0); return (f.image[27]!.y + f.image[28]!.y) / 2 - (f.image[11]!.y + f.image[12]!.y) / 2; })();

for (const fps of [30, 15]) {
  test(`MR1: two steps away from the phone and two back, knees bending to about half of the range, give no rep (${fps} fps)`, () => {
    // 2 s standing still, then four 2.5 s steps: knees bend to 52 deg (about half of the range) while the feet travel 0.2
    // body heights per step. (Without the feet moving, the same bends count: checked below.)
    const bends = run(12500, (t) => ({ kneeFlex: t < 2000 ? 0 : wave((t - 2000) % 2500, 0, 52, 2500) }), fps);
    assert.ok(outcome(bends).full >= 2, "control: the bends alone are counted (half of the range counts)");
    // Away, back, away, back: during each bend the feet travel 0.7 body heights (>= 0.3 within the rep, as MR1 asks;
    // the phone steps moved them 0.37-0.67). Away = up the picture and smaller.
    const frames = bends.map((f) => {
      if (f.t < 2000) return f;
      const k = (f.t - 2000) / 2500, ph = Math.min(1, k % 1), step = Math.floor(k);
      const out = step >= 4 ? 0 : step % 2 === 0 ? ph : 1 - ph;
      return shift(f, 0, -out * 0.7 * H, 1 - out * 0.15);
    });
    assert.ok(feetTravelInReps(frames) >= 0.3, `feet travel within reps ${feetTravelInReps(frames).toFixed(2)}`);
    assert.deepEqual(outcome(frames), { full: 0, partial: 0 });
  });

  test(`MR1: a sideways step with a knee bend to full depth gives no rep (${fps} fps)`, () => {
    // One bend (2-4 s) while stepping 0.6 body heights to the side, then standing still at the new spot.
    const frames = run(6000, (t) => ({ kneeFlex: t < 2000 || t > 4000 ? 0 : wave(t - 2000, 0, 80, 2000) }), fps).map((f) =>
      f.t < 2000 ? f : shift(f, Math.min(1, (f.t - 2000) / 2000) * 0.6 * H, 0),
    );
    assert.ok(feetTravelInReps(frames) >= 0.3, `feet travel within reps ${feetTravelInReps(frames).toFixed(2)}`);
    assert.deepEqual(outcome(frames), { full: 0, partial: 0 });
  });

  test(`MR2: squats with the feet planted still count, also with the camera picture drifting slightly (${fps} fps)`, () => {
    const squats = run(14000, (t) => ({ kneeFlex: t < 1500 ? 0 : wave((t - 1500) % 2500, 0, 90, 2500) }), fps);
    const base = outcome(squats);
    assert.ok(base.full >= 4, JSON.stringify(base));
    // Feet sway by 0.05 body heights (as in the phone sets: <= 0.06).
    const sway = squats.map((f) => shift(f, Math.sin(f.t / 700) * 0.05 * H, 0));
    assert.deepEqual(outcome(sway), base);
  });
}

test("SR1 decision: the stepping rule is off by default (a step with a knee bend is recorded as before)", () => {
  assert.equal(getExercise("squat")!.reps!.plantedFeet, undefined);
  const frames = run(6000, (t) => ({ kneeFlex: t < 2000 || t > 4000 ? 0 : wave(t - 2000, 0, 80, 2000) }), 30).map((f) =>
    f.t < 2000 ? f : shift(f, Math.min(1, (f.t - 2000) / 2000) * 0.6 * H, 0),
  );
  assert.equal(outcome(frames, {}).full + outcome(frames, {}).partial, 1);
});
