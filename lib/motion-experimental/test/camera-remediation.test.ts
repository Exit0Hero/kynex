/**
 * Camera remediation (10 Dec 2026, separate from the TrueMotion phases): regression tests for the movement-engine part of
 * the 15 reported problems (FIX-09 counting vs form, FIX-10 squat cycles and range levels, FIX-11 support, FIX-12
 * footwear, FIX-13 balance contact, FIX-15 forward lunge). SIMULATED: synthetic poses (test/synthetic.ts) with seeded
 * noise; they test engine logic, not accuracy on real people. Real-clip replays are in bench/camera.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { getExercise } from "../src/exercises/index.ts";
import { ExerciseTracker, type TrackerOptions } from "../src/tracker.ts";
import type { ExerciseDefinition, PoseFrame } from "../src/types.ts";
import { makeFrame, run, type PoseParams } from "./synthetic.ts";

/** Deterministic noise (mulberry32). */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Adds landmark noise (picture and 3D) to frames, like a pose model on a still person. */
function noisy(frames: PoseFrame[], imgSd: number, wldSd: number, seed = 1): PoseFrame[] {
  const r = rng(seed);
  const g = () => (r() + r() + r() - 1.5) * 2; // ~N(0,1)-ish
  return frames.map((f) => ({
    ...f,
    image: f.image.map((q) => ({ ...q, x: q.x + g() * imgSd, y: q.y + g() * imgSd })),
    world: f.world.map((q) => ({ ...q, x: q.x + g() * wldSd, y: q.y + g() * wldSd, z: q.z + g() * wldSd })),
  }));
}

/** Squats: standing 2 s, then `n` reps to `depth` degrees of knee flexion (period 3 s), standing at the end. */
function squats(depth: number, n: number, extra: (t: number) => PoseParams = () => ({})): PoseFrame[] {
  const period = 3000;
  return run(2000 + period * n + 1500, (t) => {
    const u = t - 2000;
    const k = u < 0 || u >= period * n ? 0 : depth * (0.5 - 0.5 * Math.cos(((u % period) / period) * 2 * Math.PI));
    return { kneeFlex: k, ...extra(t) };
  });
}

function feed(id: string, frames: PoseFrame[], o: TrackerOptions = {}) {
  const def = getExercise(id)!;
  const tr = new ExerciseTracker(def, o);
  const events = frames.flatMap((f) => tr.update(f));
  return { events, result: tr.finish(), tracker: tr };
}
const counted = (x: ReturnType<typeof feed>) => x.result.reps.filter((r) => r.full).length;

/* ---------------- FIX-10: squat cycles ---------------- */

test("FIX-10: standing without movement produces zero squats (all range levels, with landmark noise)", () => {
  const still = noisy(run(30000, () => ({})), 0.003, 0.01, 7);
  for (const range of ["reduced", "standard", "advanced"] as const) {
    const x = feed("squat", still, { range });
    assert.equal(counted(x), 0, range);
    assert.equal(x.result.reps.length, 0, `${range}: no partial either`);
  }
});

test("FIX-10: minor knee jitter (+/- 8 deg, 2-4 Hz) and tiny bends (<= 20 deg) produce zero squats, even on reduced range", () => {
  const r = rng(3);
  const jitter = run(30000, (t) => ({ kneeFlex: Math.max(0, 8 * Math.sin(t / 60) + (r() - 0.5) * 6) }));
  const tiny = squats(20, 8);
  for (const range of ["reduced", "standard"] as const) {
    assert.equal(counted(feed("squat", noisy(jitter, 0.002, 0.008, 11), { range })), 0, `jitter ${range}`);
    assert.equal(counted(feed("squat", noisy(tiny, 0.002, 0.008, 12), { range })), 0, `tiny ${range}`);
  }
});

test("FIX-10: the pose model's knee angle swinging while the body stays still is not counted on reduced range either", () => {
  // Large 3D knee swings (+/- 30 deg spikes for ~1 s) with the picture still: the failure seen on dance footage.
  const def = getExercise("squat")!;
  const r = rng(5);
  let spike = 0;
  const metric = (f: PoseFrame) => {
    if (f.t % 4000 < 30) spike = 30 + r() * 25;
    return 168 - (f.t % 4000 < 1300 ? spike : 0) + (r() - 0.5) * 4;
  };
  const sim: ExerciseDefinition = { ...def, metric: { ...def.metric, compute: metric, perSide: metric } };
  for (const range of ["reduced", "standard"] as const) {
    const tr = new ExerciseTracker(sim, { range });
    for (const f of noisy(run(32000, () => ({})), 0.002, 0.005, 9)) tr.update(f);
    const res = tr.finish();
    assert.equal(res.reps.filter((x) => x.full).length, 0, range);
  }
});

test("FIX-10: properly completed squats count exactly once each", () => {
  const x = feed("squat", noisy(squats(85, 6), 0.002, 0.008, 21));
  assert.equal(counted(x), 6, JSON.stringify(x.result.reps.map((r) => [r.full, r.classification, r.corroboration?.value])));
  assert.equal(x.events.filter((e) => e.type === "rep").length, 6);
  assert.ok(x.result.reps.every((r) => r.corroboration?.ok), "the body's descent confirmed every counted rep");
});

test("FIX-10: reduced-range squats count on a reduced target, are partial on standard, and advanced needs more depth", () => {
  const shallow = noisy(squats(52, 5), 0.002, 0.008, 31);
  const reduced = feed("squat", shallow, { range: "reduced" });
  const standard = feed("squat", shallow, { range: "standard" });
  assert.equal(counted(reduced), 5, `reduced: ${JSON.stringify(reduced.result.reps.map((r) => [r.full, r.classification, Math.round(r.progress * 100)]))}`);
  assert.equal(counted(standard), 0, "the same movement does not reach the standard target");
  const deep = noisy(squats(85, 4), 0.002, 0.008, 32);
  assert.equal(counted(feed("squat", deep, { range: "standard" })), 4);
  const adv = feed("squat", noisy(squats(72, 4), 0.002, 0.008, 33), { range: "advanced" });
  assert.equal(counted(adv), 0, "72 deg flexion is short of the advanced target");
  assert.equal(counted(feed("squat", noisy(squats(102, 4), 0.002, 0.008, 34), { range: "advanced" })), 4, "deeper squats reach it");
});

/* ---------------- FIX-09: counting vs form ---------------- */

test("FIX-09: squats with a sideways trunk lean count, each once, and carry the form deviation", () => {
  const x = feed("squat", noisy(squats(85, 5, () => ({ trunkSide: 22 })), 0.002, 0.008, 41));
  assert.equal(counted(x), 5, JSON.stringify(x.result.reps.map((r) => [r.full, r.faults])));
  assert.ok(x.result.reps.every((r) => r.classification === "completed-deviation" && r.faults.includes("trunk-side-lean")));
  assert.ok(!x.events.some((e) => e.type === "partial"), "no 'do it again' for form");
});

test("FIX-09: a partial movement is recorded separately and does not count; an unconfirmed one is uncertain, never partial", () => {
  const half = feed("squat", noisy(squats(48, 4), 0.002, 0.008, 51));
  assert.equal(counted(half), 0);
  assert.ok(half.result.reps.length >= 3 && half.result.reps.every((r) => r.classification === "partial"), JSON.stringify(half.result.reps.map((r) => r.classification)));
  assert.equal(half.result.uncertain.length, 0);
});

test("FIX-09: no repetitions are made up across a tracking gap", () => {
  // Pose lost (no frames) for 3 s in the middle of each rep's descent.
  const frames = squats(85, 4).filter((f) => !(f.t > 2500 && f.t < 5500));
  const x = feed("squat", frames);
  assert.ok(counted(x) <= 3, `counted ${counted(x)}`);
});
