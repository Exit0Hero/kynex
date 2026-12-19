// R4 (camera reconciliation 19 Dec 2026, criteria frozen in docs/camera-evidence/2026-12-19_camera-reconciliation-criteria.md):
// a side-view one-sided exercise chooses its side when the exercise starts, not from the first frame.
//
// Defect: the first frame often shows the person facing the camera (or a close-up while the phone is set down). Locking
// the side there picked the far side once the person turned side-on; that side is hidden, so the set stayed "not
// visible" and counted nothing. The original line fixed this in b9f5de0 (M2, never merged; QUOTED from its commit, not
// re-measured: a real side-view recording went from 0-1 of 7 reps to 7 of 7). Adapted here with hysteresis and limited
// to side-view exercises, so front-view single-leg stance is unchanged.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ExerciseTracker } from "../src/tracker.ts";
import { getExercise } from "../src/exercises/index.ts";
import { LM } from "../src/landmarks.ts";
import { makeFrame } from "./synthetic.ts";
import type { PoseFrame } from "../src/types.ts";
import type { Side } from "../src/landmarks.ts";

const RAD = Math.PI / 180;
const UPPER = 0.3, FORE = 0.27;
const RIGHT = [LM.rightShoulder, LM.rightElbow, LM.rightWrist, LM.rightHip, LM.rightKnee, LM.rightAnkle];
const LEFT = [LM.leftShoulder, LM.leftElbow, LM.leftWrist, LM.leftHip, LM.leftKnee, LM.leftAnkle];

/** Side-on person raising the `arm` forward to `elev` degrees; the other side has visibility `farVis`. */
function flex(t: number, elev: number, arm: Side = "right", farVis = 0.05): PoseFrame {
  const f = makeFrame(t, { turn: arm === "right" ? 90 : -90 });
  const [S, E, W, I] = arm === "right"
    ? [LM.rightShoulder, LM.rightElbow, LM.rightWrist, LM.rightIndex]
    : [LM.leftShoulder, LM.leftElbow, LM.leftWrist, LM.leftIndex];
  const sh = f.world[S]!;
  const dir = arm === "right" ? -1 : 1;
  const a = elev * RAD;
  const el = { x: sh.x + dir * UPPER * Math.sin(a), y: sh.y + UPPER * Math.cos(a), z: sh.z, visibility: 0.99 };
  const wr = { x: el.x + dir * FORE * Math.sin(a), y: el.y + FORE * Math.cos(a), z: sh.z, visibility: 0.99 };
  f.world[E] = el;
  f.world[W] = wr;
  f.world[I] = { ...wr };
  for (const i of [E, W, I]) {
    const q = f.world[i]!;
    f.image[i] = { x: 0.5 + q.x / 2.4, y: 0.55 + q.y / 2.4, z: q.z, visibility: 0.99 };
  }
  for (const i of arm === "right" ? LEFT : RIGHT) {
    f.image[i]!.visibility = farVis;
    f.world[i]!.visibility = farVis;
  }
  return f;
}

/** `n` reps 0 -> 170 -> 0 deg, 2.4 s each, at 30 fps. */
function reps(tr: ExerciseTracker, t0: number, n = 3, arm: Side = "right", farVis = 0.05): number {
  let t = t0;
  for (let r = 0; r < n; r++) {
    for (let k = 0; k <= 72; k++, t += 33) tr.update(flex(t, 170 * (0.5 - 0.5 * Math.cos((k / 72) * 2 * Math.PI)), arm, farVis));
    for (let k = 0; k < 15; k++, t += 33) tr.update(flex(t, 0, arm, farVis));
  }
  return t;
}

/** Facing the camera for 1.5 s; `nearer` is the side that looks slightly nearer (null: both equally visible). */
function facing(tr: ExerciseTracker, nearer: Side | null): number {
  let t = 0;
  for (; t < 1500; t += 33) {
    const f = makeFrame(t);
    if (nearer) for (const i of nearer === "left" ? RIGHT : LEFT) f.image[i]!.visibility = 0.6;
    tr.update(f);
  }
  return t;
}

/** Side-on, at rest, for 1.5 s. */
function settle(tr: ExerciseTracker, t0: number, arm: Side = "right"): number {
  let t = t0;
  for (; t < t0 + 1500; t += 33) tr.update(flex(t, 0, arm));
  return t;
}

const shoulderFlexion = () => getExercise("shoulder-flexion")!;

test("SL1: facing the camera first, then side-on: the near (right) arm is measured, 3 of 3 reps", () => {
  for (const nearer of ["left", null] as const) {
    const tr = new ExerciseTracker(shoulderFlexion());
    reps(tr, settle(tr, facing(tr, nearer)));
    const s = tr.snapshot();
    assert.equal(s.reps.total, 3, `facing start (${nearer ?? "equal"})`);
    assert.equal(s.reps.right, 3);
    assert.equal(s.reps.left, 0);
  }
});

test("SL1: the same for the left arm (mirror)", () => {
  const tr = new ExerciseTracker(shoulderFlexion());
  let t = facing(tr, "right");
  for (const t0 = t; t < t0 + 1500; t += 33) tr.update(flex(t, 0, "left"));
  reps(tr, t, 3, "left");
  const s = tr.snapshot();
  assert.equal(s.reps.total, 3);
  assert.equal(s.reps.left, 3);
});

test("SL2: side-on from the first frame is unchanged (3 of 3)", () => {
  const tr = new ExerciseTracker(shoulderFlexion());
  reps(tr, settle(tr, 0));
  const s = tr.snapshot();
  assert.equal(s.reps.total, 3);
  assert.equal(s.reps.right, 3);
});

test("SL3: an explicit side is never changed (left prescribed, right arm moving)", () => {
  const tr = new ExerciseTracker(shoulderFlexion(), { side: "left" });
  reps(tr, settle(tr, facing(tr, null)));
  const s = tr.snapshot();
  assert.equal(s.reps.right, 0);
  assert.equal(s.reps.left, 0);
});

test("SL4: once the first rep has started, a later visibility swap does not change the side", () => {
  const tr = new ExerciseTracker(shoulderFlexion());
  let t = reps(tr, settle(tr, 0), 1);
  // The person turns round: the left side is now near and clearly more visible for 3 s, then does 2 reps with it.
  for (const t0 = t; t < t0 + 3000; t += 33) tr.update(flex(t, 0, "left"));
  reps(tr, t, 2, "left");
  const s = tr.snapshot();
  assert.equal(s.reps.right, 1);
  assert.equal(s.reps.left, 0, "the locked right side is kept; the left arm is not counted");
});

test("SL4: a brief flicker before the start (shorter than SIDE_SWITCH_MS) does not change the side", () => {
  const tr = new ExerciseTracker(shoulderFlexion());
  let t = settle(tr, 0);
  for (const t0 = t; t < t0 + 300; t += 33) tr.update(flex(t, 0, "left")); // 0.3 s
  t = settle(tr, t);
  reps(tr, t);
  assert.equal(tr.snapshot().reps.right, 3);
});
