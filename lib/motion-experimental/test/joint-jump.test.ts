import assert from "node:assert/strict";
import { test } from "node:test";
import { HOLD_MS, JointJumpGuard } from "../src/joint-jump.ts";
import { makeFrame } from "./synthetic.ts";
import type { PoseFrame } from "../src/types.ts";

const shift = (f: PoseFrame, j: number, dx: number, dy: number): PoseFrame => {
  const image = [...f.image], world = [...f.world];
  image[j] = { ...image[j]!, x: image[j]!.x + dx, y: image[j]!.y + dy };
  world[j] = { ...world[j]!, x: world[j]!.x + dx * 2.4 };
  return { ...f, image, world };
};

test("an isolated confident jump of a knee is marked not observed; coordinates untouched; accepted again on return", () => {
  const g = new JointJumpGuard();
  for (let t = 0; t <= 300; t += 33) g.apply(makeFrame(t, { kneeFlex: 20 }));
  const bad = shift(makeFrame(333, { kneeFlex: 20 }), 25, 0.12, 0);
  const out = g.apply(bad);
  assert.deepEqual(out.jumped, [25]);
  assert.equal(out.frame.image[25]!.visibility, 0);
  assert.equal(out.frame.world[25]!.visibility, 0);
  assert.equal(out.frame.image[25]!.x, bad.image[25]!.x);
  assert.equal(out.frame.image[27]!.visibility, bad.image[27]!.visibility, "ankle not judged against a jumped knee");
  assert.deepEqual(g.apply(makeFrame(366, { kneeFlex: 20 })).jumped, []);
});

test("a sustained change is accepted after HOLD_MS (the guard cannot judge persistent offsets)", () => {
  const g = new JointJumpGuard();
  for (let t = 0; t <= 300; t += 33) g.apply(makeFrame(t, {}));
  let last: number[] = [];
  for (let t = 333; t <= 333 + HOLD_MS + 100; t += 33) last = g.apply(shift(makeFrame(t, {}), 15, 0.1, 0)).jumped;
  assert.deepEqual(last, []);
});

test("no false flags on smooth fast movement (arm raises and squats, 15 and 30 fps)", () => {
  for (const fps of [15, 30]) {
    const g = new JointJumpGuard();
    for (let t = 0; t < 8000; t += 1000 / fps) {
      const v = 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / 1400);
      assert.deepEqual(g.apply(makeFrame(t, { abdL: 150 * v, abdR: 150 * v, kneeFlex: 90 * v })).jumped, [], `fps ${fps} t ${t}`);
    }
  }
});

test("a time gap resets the history: no flag across it", () => {
  const g = new JointJumpGuard();
  for (let t = 0; t <= 300; t += 33) g.apply(makeFrame(t, {}));
  assert.deepEqual(g.apply(shift(makeFrame(700, {}), 15, 0.1, 0)).jumped, []);
});
