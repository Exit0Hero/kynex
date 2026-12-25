// Head-and-shoulders framing (23 Dec 2026 investigation; never chosen by framingFor). SIMULATED.
import assert from "node:assert/strict";
import { test } from "node:test";
import { getExercise } from "../src/exercises/index.ts";
import { countingPoints } from "../src/framing.ts";
import { framingFor, headFramingEligible, inStartPosition } from "../src/tracker.ts";
import type { PoseFrame } from "../src/types.ts";

const pt = (x: number, y: number) => ({ x, y, z: 0, visibility: .9, presence: .9 });
function head(noseX: number, noseY: number): PoseFrame {
  const image = Array.from({ length: 33 }, () => pt(.5, .5));
  image[0] = pt(noseX, noseY); image[11] = pt(.4, .7); image[12] = pt(.6, .7);
  return { t: 0, aspect: 1, image, world: image.map((p) => ({ ...p })) } as unknown as PoseFrame;
}

test("only neck rotation and side bend are eligible (chin tuck measures against the hips), and framingFor never picks head framing", () => {
  for (const id of ["neck-rotation", "neck-side-bend"]) {
    const d = getExercise(id)!;
    assert.ok(headFramingEligible(d), id);
    assert.notEqual(framingFor(d), "head");
  }
  for (const id of ["chin-tuck", "squat", "shoulder-abduction", "elbow-flexion", "glute-bridge"]) assert.equal(headFramingEligible(getExercise(id)!), false, id);
});

test("head framing counts with the nose and shoulders only", () => {
  assert.deepEqual(countingPoints(getExercise("neck-rotation")!, "head"), [0, 11, 12]);
});

test("head framing upright: the nose above the shoulders, not lying sideways", () => {
  assert.equal(inStartPosition(head(.5, .4), "seated", "head"), true);
  assert.equal(inStartPosition(head(.9, .68), "seated", "head"), false, "head beside the shoulders");
  assert.equal(inStartPosition(head(.5, .9), "seated", "head"), false, "head below the shoulders");
});
