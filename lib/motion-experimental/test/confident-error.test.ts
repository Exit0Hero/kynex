import assert from "node:assert/strict";
import { test } from "node:test";
import { ConfidentErrorDetector } from "../src/confident-error.ts";
import { makeFrame } from "./synthetic.ts";
import type { PoseFrame } from "../src/types.ts";

const shift = (f: PoseFrame, j: number, dx: number, dy: number): PoseFrame => {
  const image = [...f.image]; image[j] = { ...image[j]!, x: image[j]!.x + dx, y: image[j]!.y + dy }; return { ...f, image };
};

test("an abrupt knee misplacement stretching thigh and shank flags the knee (shared joint), not the ankle", () => {
  const d = new ConfidentErrorDetector();
  for (let t = 0; t <= 300; t += 33) assert.deepEqual(d.observe(makeFrame(t, {})).joints, []);
  const s = d.observe(shift(makeFrame(333, {}), 25, 0, 0.09));
  assert.deepEqual(s.joints, [25]);
  assert.ok(s.reasons.includes("bilateral"), "one side only");
});

test("gradual foreshortening (slow deep squat) is not flagged; frames > 70 ms apart are not judged", () => {
  const d = new ConfidentErrorDetector();
  for (let t = 0; t < 4000; t += 33) assert.deepEqual(d.observe(makeFrame(t, { kneeFlex: 100 * (0.5 - 0.5 * Math.cos((2 * Math.PI * t) / 3000)) })).joints, [], `t ${t}`);
  const e = new ConfidentErrorDetector();
  for (let t = 0; t <= 1000; t += 200) e.observe(makeFrame(t, {}));
  assert.deepEqual(e.observe(shift(makeFrame(1200, {}), 25, 0, 0.09)).joints, []);
});

test("guard jump flags pass through as reason 'jump'", () => {
  const d = new ConfidentErrorDetector();
  const s = d.observe(makeFrame(0, {}), [15]);
  assert.deepEqual(s.joints, [15]);
  assert.deepEqual(s.reasons, ["jump"]);
});
