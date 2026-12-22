// 22 Dec 2026: forward-lunge orientation gate reads the trunk (larger of hip and shoulder turn). SIMULATED.
// Real-video evidence: bench/results/2026-12-22-landmarks/README.md (Drive lunges (7) and held-out lunges (5)).
import assert from "node:assert/strict";
import { test } from "node:test";
import { getExercise } from "../src/exercises/index.ts";
import { EXERCISES } from "../src/exercises/index.ts";
import { bodyTurn, trunkTurn } from "../src/geometry.ts";
import { LM } from "../src/landmarks.ts";
import { ExerciseTracker, type TrackerEvent } from "../src/tracker.ts";
import type { ExerciseDefinition, PoseFrame } from "../src/types.ts";
import { lunges } from "./lunge-synthetic.ts";

/** Set a left/right world pair to the given turn (degrees from facing the camera), keeping its midpoint and width. */
function turnPair(f: PoseFrame, a: number, b: number, deg: number): PoseFrame {
  const w = f.world.slice(), pa = w[a]!, pb = w[b]!;
  const mx = (pa.x + pb.x) / 2, mz = (pa.z + pb.z) / 2, half = Math.max(0.05, Math.hypot(pa.x - pb.x, pa.z - pb.z) / 2), r = (deg * Math.PI) / 180;
  w[a] = { ...pa, x: mx + half * Math.cos(r), z: mz + half * Math.sin(r) };
  w[b] = { ...pb, x: mx - half * Math.cos(r), z: mz - half * Math.sin(r) };
  return { ...f, world: w };
}
const withTurns = (frames: PoseFrame[], hipDeg: number, shoulderDeg: number) =>
  frames.map((f) => turnPair(turnPair(f, LM.leftHip, LM.rightHip, hipDeg), LM.leftShoulder, LM.rightShoulder, shoulderDeg));

function feed(def: ExerciseDefinition, frames: PoseFrame[]) {
  const tr = new ExerciseTracker(def, { placement: true });
  const events: TrackerEvent[] = [];
  for (const f of frames) events.push(...tr.update(f));
  return { events, full: tr.finish().reps.filter((r) => r.full).length };
}

test("trunkTurn takes the larger of the hip and shoulder turns; bodyTurn keeps reading the hips", () => {
  const g = withTurns([lunges(["left"])[0]!], 25, 45)[0]!;
  const pairs: number[] = [LM.leftHip, LM.rightHip, LM.leftShoulder, LM.rightShoulder];
  const f = { ...g, image: g.image.map((p, i) => (pairs.includes(i) ? { ...p, visibility: 0.95 } : p)) };
  assert.ok(Math.abs(bodyTurn(f)! - 25) < 0.5);
  assert.ok(Math.abs(trunkTurn(f)! - 45) < 0.5);
  const noShoulders = { ...f, image: f.image.map((p, i) => (i === LM.leftShoulder || i === LM.rightShoulder ? { ...p, visibility: 0 } : p)) };
  assert.ok(Math.abs(trunkTurn(noShoulders)! - 25) < 0.5, "hips alone when the shoulders are hidden");
  const none = { ...noShoulders, image: noShoulders.image.map((p, i) => (i === LM.leftHip || i === LM.rightHip ? { ...p, visibility: 0 } : p)) };
  assert.equal(trunkTurn(none), null);
});

test("only the forward lunge reads the trunk turn; every other exercise keeps the hip-based gate", () => {
  assert.equal(getExercise("forward-lunge")!.viewTurn, "trunk");
  assert.deepEqual(EXERCISES.filter((e) => e.viewTurn === "trunk").map((e) => e.id), ["forward-lunge"]);
});

test("lunge with the pelvis rotated by the stance but the trunk side-on: counted with the trunk gate, refused with hips only", () => {
  const lunge = getExercise("forward-lunge")!;
  const frames = withTurns(lunges(["left", "right", "left", "right"]), 25, 45);
  const trunk = feed(lunge, frames);
  assert.equal(trunk.full, 4);
  assert.ok(!trunk.events.some((e) => e.type === "view" && !e.ok));
  const hipsOnly = feed({ ...lunge, viewTurn: undefined }, frames);
  assert.ok(hipsOnly.events.some((e) => e.type === "view" && !e.ok), "the old gate rejects the view");
  assert.ok(hipsOnly.full < 4);
});

test("a person facing the camera (hips and shoulders both turned < 35 deg) is still refused for the lunge", () => {
  const r = feed(getExercise("forward-lunge")!, withTurns(lunges(["left", "right"]), 15, 20));
  assert.ok(r.events.some((e) => e.type === "view" && !e.ok));
  assert.equal(r.full, 0);
});
