import assert from "node:assert/strict";
import { test } from "node:test";
import { DisplaySmoother } from "../src/filters.ts";
import type { PoseFrame } from "../src/types.ts";

const frame = (t: number, presence?: number): PoseFrame => ({
  t, aspect: 4 / 3,
  image: [{ x: 0.3 + t / 1000, y: 0.5, z: 0, visibility: 0.9, ...(presence !== undefined ? { presence } : {}) }],
  world: [{ x: 0, y: 0, z: 0 }],
});

test("display smoothing preserves the current presence score including zero", () => {
  const smoother = new DisplaySmoother();
  assert.equal(smoother.apply(frame(0, 0.9)).image[0]?.presence, 0.9);
  assert.equal(smoother.apply(frame(33, 0)).image[0]?.presence, 0);
  assert.equal(smoother.apply(frame(66, 0.8)).image[0]?.presence, 0.8);
});
test("missing presence stays absent; input and world geometry remain untouched", () => {
  const smoother = new DisplaySmoother();
  smoother.apply(frame(0, 0.9));
  const input = frame(33), before = JSON.stringify(input);
  const output = smoother.apply(input);
  assert.equal(Object.hasOwn(output.image[0]!, "presence"), false);
  assert.equal(output.image[0]?.visibility, 0.9);
  assert.equal(output.world, input.world);
  assert.equal(JSON.stringify(input), before);
});
