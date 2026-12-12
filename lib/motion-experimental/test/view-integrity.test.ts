// Frozen criteria VP1-VP10: docs/camera-evidence/2026-12-12_viewpoint-integrity-criteria.md
import assert from "node:assert/strict";
import { test } from "node:test";
import { EXERCISES, getExercise } from "../src/exercises/index.ts";
import { ExerciseTracker, type TrackerEvent } from "../src/tracker.ts";
import { reliabilityOf } from "../src/reliability.ts";
import { run, wave, type PoseParams } from "./synthetic.ts";

function feed(params: (t: number) => PoseParams, ms: number) {
  const tr = new ExerciseTracker(getExercise("shoulder-abduction")!);
  const events: TrackerEvent[] = [];
  for (const f of run(ms, params)) events.push(...tr.update(f));
  const result = tr.finish();
  const left = result.reps.filter((r) => r.side === "left");
  const unc = result.uncertain.filter((r) => r.side === "left");
  return { left, unc, events };
}
const BAD = 80; // a front exercise seen side-on: rejected
// One 2 s cycle 20 -> 160 -> 20 starting at t0.
const arm = (t: number, t0: number) => (t >= t0 && t < t0 + 2000 ? wave(t - t0, 20, 160, 2000) : 20);
const viewLost = /camera angle/;

test("VP1 brief view loss (< 1 s unseen) during a rep: the rep still counts", () => {
  const r = feed((t) => ({ abdL: arm(t, 2000) + arm(t, 5000) - 20, turn: t >= 2900 && t < 3700 ? BAD : 0 }), 8000);
  assert.equal(r.left.filter((x) => x.full).length, 2);
  assert.equal(r.unc.length, 0);
});

test("VP2 view lost >= 1 s over the top and lowering: not counted, one unverified attempt", () => {
  const r = feed((t) => ({ abdL: arm(t, 2000), turn: t >= 2500 && t < 4600 ? BAD : 0 }), 6000);
  assert.equal(r.left.length, 0, "no full or partial");
  assert.equal(r.unc.length, 1);
  assert.match(r.unc[0]!.uncertainReason ?? "", viewLost);
});

test("VP3 reappearance at the end of a rep: rise seen, rest unseen >= 1 s: not counted", () => {
  const r = feed((t) => ({ abdL: arm(t, 2000), turn: t >= 2800 && t < 4200 ? BAD : 0 }), 6000);
  assert.equal(r.left.length, 0);
  assert.equal(r.unc.length, 1);
});

test("VP4 movement made entirely while the view is rejected: nothing counted or fabricated", () => {
  const r = feed((t) => ({ abdL: arm(t, 3000), turn: t >= 2000 && t < 6000 ? BAD : 0 }), 8000);
  assert.equal(r.left.length, 0);
  assert.equal(r.unc.length, 0);
});

test("VP5 + VP6 a rep seen whole, then view lost >= 1 s, then new reps: each counts once", () => {
  const r = feed((t) => ({ abdL: arm(t, 2000) + arm(t, 7000) + arm(t, 9000) - 40, turn: t >= 4300 && t < 6500 ? BAD : 0 }), 12000);
  assert.equal(r.left.filter((x) => x.full).length, 3);
  assert.equal(r.unc.length, 0);
});

test("VP7 stationary repositioning: turning away and back without moving records nothing", () => {
  const r = feed((t) => ({ abdL: 20, turn: t >= 2000 && t < 4000 ? BAD : 0 }), 6000);
  assert.equal(r.left.length + r.unc.length, 0);
});

test("VP8 rapid flicker (< 700 ms wrong each time) during reps: reps still count", () => {
  const r = feed((t) => ({ abdL: wave(t, 20, 160, 2000), turn: t % 1000 < 400 && t > 1500 ? BAD : 0 }), 8000);
  assert.ok(r.left.filter((x) => x.full).length >= 3, `${r.left.length}`);
  assert.equal(r.unc.length, 0);
});

test("VP9 invalid angle throughout: zero reps", () => {
  const r = feed((t) => ({ abdL: wave(t, 20, 160, 2000), turn: BAD }), 8000);
  assert.equal(r.left.length, 0);
});

test("VP10 every view the gate accepts is measurable (never 'blind') for all 25 exercises", () => {
  for (const e of EXERCISES) {
    const accepted = e.view === "side" ? [35, 45, 60, 75, 90] : [0, 15, 30, 45, 55];
    for (const a of accepted) assert.ok(reliabilityOf(e.id, a).supported, `${e.id} at ${a} deg`);
  }
});
