/**
 * Camera sprint, defect A (CAMERA_ROADMAP.md, frozen in f49fc95): a tracking gap of TRACKING_GAP_MS or more abandons the
 * rep under way, and a rep can start again only after the rest zone is seen. SIMULATED: engine logic and timing only.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { getExercise } from "../src/exercises/index.ts";
import { ExerciseTracker, TRACKING_GAP_MS } from "../src/tracker.ts";
import type { PoseFrame } from "../src/types.ts";
import { run } from "./synthetic.ts";

const full = (frames: PoseFrame[]) => {
  const tr = new ExerciseTracker(getExercise("squat")!, {});
  for (const f of frames) tr.update(f);
  const reps = tr.finish().reps;
  return { full: reps.filter((r) => r.full).length, partial: reps.filter((r) => !r.full).length };
};
/** 1.5 s standing, then squats: 1 s down to 90, 0.6 s bottom, 1 s up, 1.5 s standing. */
const CYCLE = 4100;
const squat = (t: number) => {
  if (t < 1500) return 0;
  const u = (t - 1500) % CYCLE;
  return u < 1000 ? (u / 1000) * 90 : u < 1600 ? 90 : u < 2600 ? ((2600 - u) / 1000) * 90 : 0;
};
const rep2Bottom = 1500 + CYCLE + 1100;

for (const fps of [30, 15]) {
  test(`A4: a rep interrupted by a ${TRACKING_GAP_MS} ms+ gap is not completed (${fps} fps)`, () => {
    const frames = run(1500 + CYCLE * 3, (t) => ({ kneeFlex: squat(t) }), fps).filter((f) => !(f.t > rep2Bottom && f.t < rep2Bottom + 1500));
    assert.deepEqual(full(frames), { full: 2, partial: 0 });
  });

  test(`A4: a 700 ms gap inside a rep still counts (E2E1 case) (${fps} fps)`, () => {
    const frames = run(1500 + CYCLE * 3, (t) => ({ kneeFlex: squat(t) }), fps).filter((f) => !(f.t > rep2Bottom && f.t < rep2Bottom + 700));
    assert.deepEqual(full(frames), { full: 3, partial: 0 });
  });

  test(`A4: re-entry glitch as on the phone (deep readings in flickers between gaps, then standing) is not a rep; the next real squat counts (${fps} fps)`, () => {
    // Standing 3 s; gone 3 s; 200 ms reading 90 deg; gone 1.8 s; 150 ms reading 90 deg; standing 2 s; one real squat.
    const p = (t: number) => (t < 3000 ? 0 : t < 8150 ? 90 : t < 10150 ? 0 : squat(t - 10150 + 1500));
    const gone = (t: number) => (t >= 3000 && t < 6000) || (t >= 6200 && t < 8000);
    const frames = run(10150 + CYCLE, (t) => ({ kneeFlex: p(t) }), fps).filter((f) => !gone(f.t));
    assert.deepEqual(full(frames), { full: 1, partial: 0 });
  });

  test(`A4: after a gap, a movement that starts before the rest zone is seen is not counted (${fps} fps)`, () => {
    // Back from the gap already half-way down, go to 90 and up: not counted; then a real squat from standing counts.
    const p = (t: number) => (t < 3000 ? 0 : t < 7000 ? 45 + 45 * Math.min(1, (t - 6000) / 500) : t < 8000 ? 90 - (t - 7000) * 0.09 : t < 9500 ? 0 : squat(t - 9500 + 1500));
    const frames = run(9500 + CYCLE, (t) => ({ kneeFlex: p(t) }), fps).filter((f) => !(f.t >= 3000 && f.t < 6000));
    assert.deepEqual(full(frames), { full: 1, partial: 0 });
  });
}
