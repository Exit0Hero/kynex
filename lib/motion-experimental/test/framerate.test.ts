/**
 * R-LL (CAMERA_ROADMAP.md): timing rules must depend on elapsed time, not on how many frames arrive. The same poses at
 * the same times are fed at 30 fps and at 15 fps (every other frame); the outcome must match.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { getExercise } from "../src/exercises/index.ts";
import { LM } from "../src/landmarks.ts";
import { ExerciseTracker, type TrackerEvent } from "../src/tracker.ts";
import type { PoseFrame } from "../src/types.ts";
import { makeFrame, run, wave } from "./synthetic.ts";

const every = (frames: PoseFrame[], n: number) => frames.filter((_, i) => i % n === 0);
function feed(id: string, frames: PoseFrame[]) {
  const tr = new ExerciseTracker(getExercise(id)!);
  const events: (TrackerEvent & { at: number })[] = [];
  for (const f of frames) for (const e of tr.update(f)) events.push({ ...e, at: f.t });
  return { events, result: tr.finish() };
}

/** Shoulder shrug (as in tracker.test.ts) with a sideways hip lean held for `leanMs` at the top of each rep. */
function shrugWithLean(leanMs: number): PoseFrame[] {
  const lift = (t: number) => {
    if (t < 2000) return 0;
    const u = (t - 2000) % 2500;
    return u < 400 ? (u / 400) * 0.08 : u < 1500 ? 0.08 : u < 1900 ? ((1900 - u) / 400) * 0.08 : 0;
  };
  return run(2000 + 2500 * 3, () => ({})).map((f) => {
    const image = f.image.map((p) => ({ ...p }));
    const u = (f.t - 2000) % 2500;
    const lean = f.t >= 2000 && u >= 500 && u < 500 + leanMs;
    for (const i of [LM.leftShoulder, LM.rightShoulder]) image[i]!.y -= lift(f.t);
    for (const i of [LM.leftHip, LM.rightHip]) {
      image[i]!.y = 0.55;
      image[i]!.x += lean ? 0.2 : 0;
    }
    return { ...f, image };
  });
}

// At 15 fps the old 8-frame minimum (467 ms of observed span) differs from 400 ms by less than one frame interval, so
// the defect shows below 15 fps: intermittent delivery (10 fps here), where 8 frames took 700 ms.
test("R-LL: a form fault held 600 ms is judged the same at 10 fps (intermittent delivery) as at 30 fps", () => {
  const frames = shrugWithLean(600);
  const faulted = (fr: PoseFrame[]) => feed("shoulder-shrug", fr).result.reps.map((r) => r.faults.includes("trunk-side-lean"));
  const at30 = faulted(frames);
  assert.ok(at30.length >= 2 && at30.every(Boolean), `30 fps ${JSON.stringify(at30)}`);
  assert.deepEqual(faulted(every(frames, 3)), at30, "10 fps");
});

test("R-LL: \"I can't see your ...\" comes after the same time at 15 fps as at 30 fps", () => {
  // Ankles off-screen from 2.0 s to 2.6 s.
  const frames = run(4000, () => ({})).map((f) =>
    f.t >= 2000 && f.t < 2600 ? { ...f, image: f.image.map((p, i) => (i === 27 || i === 28 ? { ...p, y: 1.2 } : p)) } : f,
  );
  const lost = (fr: PoseFrame[]) => feed("squat", fr).events.find((e) => e.type === "visibility" && !e.ok)?.at ?? null;
  const a = lost(frames);
  const b = lost(every(frames, 2));
  assert.ok(a !== null && b !== null, `30 fps ${a}, 15 fps ${b}`);
  assert.ok(Math.abs(a - b) <= 70, `30 fps ${a} ms, 15 fps ${b} ms`);
});

/* ------------------------------ L1-L4 (SIMULATED) ------------------------------ */

const squatParams = (t: number) => ({ kneeFlex: t < 1500 ? 0 : wave((t - 1500) % 2500, 0, 90, 2500) });
const outcome = (fr: PoseFrame[]) => {
  const { events, result } = feed("squat", fr);
  return { full: result.reps.filter((r) => r.full).length, partial: result.reps.filter((r) => !r.full).length, repAt: events.filter((e) => e.type === "rep").map((e) => e.at) };
};

test("L1: squat reps are the same at 30, 20 and 15 fps; rep times within one frame of 15 fps", () => {
  const a = outcome(run(14000, squatParams, 30));
  assert.ok(a.full >= 4, `30 fps ${a.full}`);
  for (const fps of [20, 15]) {
    const b = outcome(run(14000, squatParams, fps));
    assert.equal(b.full, a.full, `${fps} fps full`);
    assert.equal(b.partial, a.partial, `${fps} fps partial`);
    b.repAt.forEach((t, i) => assert.ok(Math.abs(t - a.repAt[i]!) <= 1000 / 15 + 1, `${fps} fps rep ${i}: ${t} vs ${a.repAt[i]}`));
  }
});

test("L2: frame spacing jittered by +-30% at 15 fps gives the same squat outcome", () => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const frames: PoseFrame[] = [];
  for (let t = 0; t <= 14000; t += (1000 / 15) * (0.7 + 0.6 * rnd())) frames.push(makeFrame(t, squatParams(t)));
  const a = outcome(run(14000, squatParams, 30));
  const b = outcome(frames);
  assert.equal(b.full, a.full);
  assert.equal(b.partial, a.partial);
});

test("L3: single 300 ms gaps in delivery neither create nor lose squat reps", () => {
  const frames = run(14000, squatParams, 15).filter((f) => !(f.t > 1500 && Math.floor(f.t / 1700) % 2 === 0 && f.t % 1700 < 300));
  const a = outcome(run(14000, squatParams, 15));
  const b = outcome(frames);
  assert.equal(b.full, a.full);
  assert.equal(b.partial, a.partial);
});

test("L3: a balance hold loses at most the gap time beyond 200 ms per gap", () => {
  const params = (t: number) => ({ liftR: t > 1500 ? 0.1 : 0 });
  const full = run(14000, params, 15);
  const gapped = full.filter((f) => !(f.t > 3000 && f.t % 2000 < 300)); // a 300 ms gap every 2 s
  const held = (fr: PoseFrame[]) => {
    const tr = new ExerciseTracker(getExercise("single-leg-stance")!, { side: "right", overrides: { hold: { targetSeconds: 60 } } });
    for (const f of fr) tr.update(f);
    return tr.snapshot().holdSeconds;
  };
  const a = held(full);
  const b = held(gapped);
  // Allowed loss: for each delivered interval, the part beyond 200 ms.
  const allowed = gapped.slice(1).reduce((sum, f, i) => sum + Math.max(0, f.t - gapped[i]!.t - 200), 0) / 1000;
  assert.ok(a > 10, `hold ${a} s`);
  assert.ok(a - b <= allowed + 0.07, `continuous ${a.toFixed(2)} s, gapped ${b.toFixed(2)} s, allowed ${allowed.toFixed(2)} s`);
});

test("L4: landmarks lost for under 350 ms cause no pause, no \"I can't see\" line and no lost rep, at 15 and 30 fps", () => {
  for (const fps of [30, 15]) {
    const frames = run(14000, squatParams, fps).map((f) =>
      f.t > 2000 && f.t % 3000 < 300 ? { ...f, image: f.image.map((p, i) => (i === 27 || i === 28 ? { ...p, y: 1.2 } : p)) } : f,
    );
    const { events, result } = feed("squat", frames);
    assert.ok(!events.some((e) => e.type === "visibility" && !e.ok), `${fps} fps: no visibility loss`);
    assert.equal(result.reps.filter((r) => r.full).length, outcome(run(14000, squatParams, fps)).full, `${fps} fps reps`);
  }
});
