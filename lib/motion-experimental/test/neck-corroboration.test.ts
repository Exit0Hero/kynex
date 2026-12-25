// Neck false-rep fixes (23 Dec 2026, approach A): the head must be seen moving on its own in the picture. SIMULATED.
import assert from "node:assert/strict";
import { test } from "node:test";
import { getExercise } from "../src/exercises/index.ts";
import type { PoseFrame } from "../src/types.ts";

const pt = (x: number, y: number) => ({ x, y, z: 0, visibility: 0.9, presence: 0.9 });
interface Head { nose?: number; ears?: [number, number]; shoulders?: [[number, number], [number, number]]; hand?: [number, number] }
/** Seated, facing: shoulders 0.2 apart at y 0.7, ears 0.1 apart at y 0.4, nose between the ears; hands at the lap. */
function frame(o: Head = {}): PoseFrame {
  const image = Array.from({ length: 33 }, () => pt(0.5, 0.95));
  const [ls, rs] = o.shoulders ?? [[0.6, 0.7], [0.4, 0.7]];
  const [le, re] = o.ears ?? [0.55, 0.45];
  image[0] = pt(o.nose ?? 0.5, 0.42);
  image[7] = pt(le, 0.4); image[8] = pt(re, 0.4);
  image[11] = pt(ls[0], ls[1]); image[12] = pt(rs[0], rs[1]);
  for (const i of [15, 16, 19, 20]) image[i] = pt(i % 2 ? 0.42 : 0.58, 0.95);
  if (o.hand) image[15] = pt(o.hand[0], o.hand[1]);
  return { t: 0, aspect: 1, image, world: image.map((p) => ({ ...p })) } as unknown as PoseFrame;
}
const rotation = getExercise("neck-rotation")!.reps!.corroborate!;
const sideBend = getExercise("neck-side-bend")!.reps!.corroborate!;
const REST = 0.2; // resting shoulder width

test("rotation: the reference is the resting shoulder width in the picture", () => {
  assert.ok(Math.abs(rotation.reference(frame())! - REST) < 1e-9);
});

test("rotation: a real turn shows in the picture (nose moves past the near ear, ears close up)", () => {
  const turned = frame({ nose: 0.58, ears: [0.54, 0.5] });
  assert.ok(rotation.measure(turned, REST)! >= rotation.required(50), "turned head");
});

test("rotation: a turn only in the 3D ear depth (nose still between the ears) is not confirmed", () => {
  assert.ok(rotation.measure(frame(), REST)! < rotation.required(50));
  assert.ok(rotation.measure(frame({ nose: 0.53 }), REST)! < rotation.required(50), "nose barely off centre");
});

test("rotation: a hand at the head or the trunk turned away fails the check", () => {
  const turnedHead = { nose: 0.58, ears: [0.54, 0.5] as [number, number] };
  assert.equal(rotation.measure(frame({ ...turnedHead, hand: [0.55, 0.45] }), REST), 0, "hand at the head");
  assert.equal(rotation.measure(frame({ ...turnedHead, shoulders: [[0.53, 0.7], [0.47, 0.7]] }), REST), 0, "trunk turned round");
});

test("side bend: a tilt with the trunk facing, shoulders level and hands away is confirmed", () => {
  assert.equal(sideBend.measure(frame({ ears: [0.55, 0.45] }), REST), 1);
});

test("side bend: lying on the side, a hand holding the head, or the trunk turned away is not", () => {
  assert.equal(sideBend.measure(frame({ shoulders: [[0.6, 0.6], [0.43, 0.75]] }), REST), 0, "shoulder line 41 degrees from level");
  assert.equal(sideBend.measure(frame({ hand: [0.56, 0.4] }), REST), 0, "hand on the head");
  assert.equal(sideBend.measure(frame({ shoulders: [[0.53, 0.7], [0.47, 0.7]] }), REST), 0, "trunk turned round");
});

test("rotation (attempt 2): the head must stay level through the rep; a head circle's drop exceeds the allowed swing", () => {
  const steady = getExercise("neck-rotation")!.reps!.steady!;
  const level = steady.value(frame())!; // nose 0.28 above the shoulders, shoulders 0.2 apart: 1.4 shoulder widths
  assert.ok(Math.abs(level - 1.4) < 1e-9);
  const dropped = frame(); dropped.image[0] = { ...dropped.image[0]!, y: 0.52 }; // head rolled forward and down
  assert.ok(Math.abs(level - steady.value(dropped)!) > steady.maxRange, "circle");
  const turned = frame({ nose: 0.58, ears: [0.54, 0.5] }); turned.image[0] = { ...turned.image[0]!, y: 0.44 }; // a turn, nose slightly lower
  assert.ok(Math.abs(level - steady.value(turned)!) <= steady.maxRange, "turn");
  assert.equal(getExercise("neck-side-bend")!.reps!.steady, undefined, "side bend unchanged");
});
