/**
 * Day 1, defect E attempt 4 under the owner's revised requirement (8 Dec 2026; CAMERA_ROADMAP.md, "Defect E, attempt 4"):
 * count a rep normally with sufficient reliable evidence; count and flag it when some landmarks are unreliable but the
 * movement cycle is still established; do not count a movement the model could not track; guide repositioning.
 * The CF1 test (movement.test.ts) is kept unchanged: squats seen through ankles at visibility 0.3 are flagged, not dropped.
 * SIMULATED: engine logic and timing only.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { getExercise } from "../src/exercises/index.ts";
import { LM } from "../src/landmarks.ts";
import { ExerciseTracker, type TrackerEvent } from "../src/tracker.ts";
import type { PoseFrame } from "../src/types.ts";
import { run } from "./synthetic.ts";

const ANKLES: number[] = [LM.leftAnkle, LM.rightAnkle, LM.leftHeel, LM.rightHeel, LM.leftFootIndex, LM.rightFootIndex];
const dimLegs = (f: PoseFrame, vis: number, ids = ANKLES): PoseFrame => ({ ...f, image: f.image.map((p, i) => (ids.includes(i) ? { ...p, visibility: vis } : p)) });
function feed(frames: PoseFrame[]) {
  const tr = new ExerciseTracker(getExercise("squat")!, {});
  const events: (TrackerEvent & { at: number })[] = [];
  for (const f of frames) for (const e of tr.update(f)) events.push({ ...e, at: f.t });
  const reps = tr.finish().reps;
  return { events, reps, full: reps.filter((r) => r.full).length, partial: reps.filter((r) => !r.full).length };
}
/** 1.5 s standing, then squats: 1 s down to 95, 0.6 s bottom, 1 s up, 1.4 s standing. */
const C = 4000;
const flex = (t: number) => { if (t < 1500) return 0; const u = (t - 1500) % C; return u < 1000 ? (u / 1000) * 95 : u < 1600 ? 95 : u < 2600 ? ((2600 - u) / 1000) * 95 : 0; };
const bottom = (k: number) => 1500 + k * C + 1300;
const squats = (fps: number, n = 3) => run(1500 + C * n, (t) => ({ kneeFlex: flex(t) }), fps);

for (const fps of [30, 15]) {
  test(`E4-T1: partially visible squats (ankles at visibility 0.25 while bent) are counted and flagged low confidence (${fps} fps)`, () => {
    const r = feed(squats(fps).map((f) => (flex(f.t) > 20 ? dimLegs(f, 0.25) : f)));
    assert.deepEqual([r.full, r.partial], [3, 0]);
    assert.ok(r.reps.every((x) => x.analysis!.confidence.level === "low"));
  });

  test(`E4-T2: one ankle out of sight for 300 ms at the bottom does not lose the rep (${fps} fps)`, () => {
    const r = feed(squats(fps).map((f) => (Math.abs(f.t - bottom(1)) < 150 ? dimLegs(f, 0.05, [LM.leftAnkle]) : f)));
    assert.deepEqual([r.full, r.partial], [3, 0]);
  });

  test(`E4-T3: intermittent loss (legs out of sight twice for 400 ms in one rep, seen in between) still counts (${fps} fps)`, () => {
    const gone = (t: number) => (t >= bottom(1) - 900 && t < bottom(1) - 500) || (t >= bottom(1) && t < bottom(1) + 400);
    const r = feed(squats(fps).map((f) => (gone(f.t) ? dimLegs(f, 0.05) : f)));
    assert.deepEqual([r.full, r.partial], [3, 0]);
  });

  test(`E4-T4: a deep "squat" seen only through legs the model cannot see (after a short dropout) is not counted, guidance is given, and a real squat after it counts (${fps} fps)`, () => {
    // Standing 3 s; no pose 200 ms; 4 s reading 95 deg with the legs out of sight (as close to the camera); standing 2 s; one real squat.
    const T0 = 9200;
    const p = (t: number) => (t < 3000 ? 0 : t < 7200 ? 95 : t < T0 ? 0 : flex(t - T0 + 1500));
    const frames = run(T0 + C, (t) => ({ kneeFlex: p(t) }), fps)
      .filter((f) => !(f.t >= 3000 && f.t < 3200))
      .map((f) => (f.t >= 3200 && f.t < 7200 ? dimLegs(f, f.t < 3300 ? 0.4 : 0.1) : f));
    const r = feed(frames);
    assert.deepEqual([r.full, r.partial], [1, 0], JSON.stringify(r.reps.map((x) => [x.startMs, x.endMs, x.full])));
    assert.ok(r.events.some((e) => e.type === "visibility" && !e.ok && e.at > 3200 && e.at < 7200), "repositioning guidance (visibility event)");
  });

  test(`E4-T5: legs out of sight for 1.5 s at the bottom of a squat: that rep is not counted (insufficient evidence), the others are (${fps} fps)`, () => {
    const r = feed(squats(fps).map((f) => (Math.abs(f.t - bottom(1)) < 750 ? dimLegs(f, 0.05) : f)));
    assert.deepEqual([r.full, r.partial], [2, 0]);
  });
}
