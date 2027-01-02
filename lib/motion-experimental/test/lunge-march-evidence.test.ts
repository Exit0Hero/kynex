// 2 Jan 2027: lunge counted at any camera angle with one foot ahead; a marching step needs a standing leg. SIMULATED.
// Real-video evidence: bench/results/2027-01-02-lunge-march/.
import assert from "node:assert/strict";
import { test } from "node:test";
import { getExercise } from "../src/exercises/index.ts";
import { ExerciseTracker, type TrackerOptions } from "../src/tracker.ts";
import type { PoseFrame } from "../src/types.ts";
import { makeFrame } from "./synthetic.ts";
import { lunges } from "./lunge-synthetic.ts";
import { limb } from "../src/exercises/anatomy.ts";

const count = (id: string, frames: PoseFrame[], o: TrackerOptions = {}) => {
  const tr = new ExerciseTracker(getExercise(id)!, { placement: true, ...o });
  for (const f of frames) tr.update(f);
  const s = tr.finish();
  return s.reps.filter((r) => r.full);
};
const wave = (n: number, per: number, at: (u: number, k: number) => Parameters<typeof makeFrame>[1]) => {
  const out: PoseFrame[] = [];
  for (let t = 0; t < 2500 + n * per; t += 1000 / 30) { const u = Math.max(0, t - 2500), k = Math.floor(u / per); out.push(makeFrame(t, at(t < 2500 ? 0 : (1 - Math.cos((2 * Math.PI * (u % per)) / per)) / 2, k))); }
  return out;
};
/** The same lunges, seen with the person turned `deg` towards the camera (orthographic, camera slightly above). */
const seenFrom = (frames: PoseFrame[], deg: number) => {
  const r = (deg * Math.PI) / 180;
  return frames.map((f) => {
    const world = f.world.map((q) => ({ ...q, x: q.x * Math.cos(r) - q.z * Math.sin(r), z: -q.x * Math.sin(r) - q.z * Math.cos(r) }));
    return { ...f, world, image: world.map((q, i) => ({ ...f.image[i]!, x: 0.5 + q.x / 2.4, y: 0.5 + (q.y - 0.2 * q.z) / 2.4 })) };
  });
};

test("marchOneLeg: genuine steps are kept, squats and sitting down are not steps", () => {
  const steps = wave(8, 1400, (h, k) => ({ hipFlexL: k % 2 ? 0 : 80 * h, hipFlexR: k % 2 ? 80 * h : 0 }));
  assert.equal(count("marching", steps).length, 8);
  assert.equal(count("marching", steps, { marchOneLeg: true }).length, 8);
  const both = wave(5, 2500, (h) => ({ hipFlexL: 85 * h, hipFlexR: 85 * h }));
  assert.equal(count("marching", both).length, 10, "today: one false step per leg");
  assert.equal(count("marching", both, { marchOneLeg: true }).length, 0);
});

test("lungeAnyView: lunges towards the camera count; squats never do, from any angle", () => {
  const order = ["left", "right", "left", "right"] as const;
  for (const deg of [0, 30, 60, 75]) {
    const f = seenFrom(lunges([...order]), deg);
    const sides = count("forward-lunge", f, { lungeAnyView: true }).map((r) => r.side);
    assert.equal(sides.length, 4, `${deg} degrees`);
  }
  for (const turn of [0, 30, 45, 60, 80]) assert.equal(count("forward-lunge", wave(5, 2500, (h) => ({ kneeFlex: 100 * h, turn })), { lungeAnyView: true }).length, 0, `squat at ${turn}`);
});

test("marching is not a lunge; quick steps are no longer dropped", () => {
  const steps = wave(8, 1400, (h, k) => ({ hipFlexL: k % 2 ? 0 : 80 * h, hipFlexR: k % 2 ? 80 * h : 0 }));
  assert.equal(count("forward-lunge", steps, { lungeAnyView: true }).length, 0);
  const quick = wave(8, 480, (h, k) => ({ hipFlexL: k % 2 ? 0 : 80 * h, hipFlexR: k % 2 ? 80 * h : 0 }));
  assert.equal(count("marching", quick).length, 0, "today: too quick");
  assert.equal(count("marching", quick, { marchOneLeg: true }).length, 8);
});

test("lungeAnyView reports the front knee's own depth, whichever knee bends more", () => {
  const tr = new ExerciseTracker(getExercise("forward-lunge")!, { placement: true, lungeAnyView: true });
  for (const f of lunges(["left", "right"])) tr.update(f);
  const reps = tr.finish().reps;
  assert.equal(reps.length, 2);
  for (const r of reps) assert.ok(typeof r.observations?.frontKnee === "number" && r.observations.frontKnee > 30 && r.observations.frontKnee < 140, String(r.observations?.frontKnee));
});

test("rightMovement: off by default; refuses a lunge as a squat and keeps every squat", () => {
  const sq = wave(5, 2500, (h) => ({ kneeFlex: 100 * h }));
  assert.equal(count("squat", sq).length, count("squat", sq, { rightMovement: true }).length);
  assert.ok(count("squat", sq).length >= 4);
  const l = seenFrom(lunges(["left", "right", "left", "right"]), 75), today = count("squat", l).length;
  assert.ok(count("squat", l, { rightMovement: true }).length === 0, `today ${today}`);
});

test("exerciseIdentity: off by default; knee raises are not hamstring curls or sit-to-stands; steps and squats are kept", () => {
  const steps = wave(8, 1400, (h, k) => ({ hipFlexL: k % 2 ? 0 : 80 * h, hipFlexR: k % 2 ? 80 * h : 0 })), squats = wave(5, 2500, (h) => ({ kneeFlex: 100 * h }));
  for (const id of ["hamstring-curl", "sit-to-stand", "hip-extension", "seated-knee-extension"]) {
    const on = count(id, steps, { rightMovement: true, exerciseIdentity: true }).length;
    assert.equal(on, 0, id);
    assert.deepEqual(count(id, steps, { exerciseIdentity: false }).length, count(id, steps).length, `${id}: off changes nothing`);
  }
  assert.equal(count("marching", steps, { marchOneLeg: true, exerciseIdentity: true }).length, 8);
  assert.equal(count("squat", squats, { rightMovement: true, exerciseIdentity: true }).length, count("squat", squats).length);
});

test("anatomical angles: a raised thigh is flexion, a raised arm is elevation, whichever way the person faces", () => {
  for (const turn of [0, 60]) {
    const f = makeFrame(0, { hipFlexL: 70, turn });
    assert.ok(Math.abs(limb(f, "left", "Hip", "Knee")!.forward - 70) < 8, `turn ${turn}: ${limb(f, "left", "Hip", "Knee")!.forward}`);
    assert.ok(Math.abs(limb(f, "right", "Hip", "Knee")!.forward) < 8);
  }
  assert.ok(limb(makeFrame(0, { abdL: 80 }), "left", "Shoulder", "Elbow")!.out > 60);
});

test("exerciseIdentity reports the true joint angle beside the counter's number, and only then", () => {
  const steps = wave(4, 1400, (h, k) => ({ hipFlexL: k % 2 ? 0 : 80 * h, hipFlexR: k % 2 ? 80 * h : 0 }));
  for (const r of count("marching", steps, { marchOneLeg: true, exerciseIdentity: true })) assert.ok(Math.abs(Number(r.observations!.jointAngle) - 80) < 10, String(r.observations!.jointAngle));
  assert.equal(count("marching", steps, { marchOneLeg: true })[0]!.observations?.jointAngle, undefined);
});
