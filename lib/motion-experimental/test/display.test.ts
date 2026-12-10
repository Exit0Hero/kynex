import assert from "node:assert/strict";
import { test } from "node:test";
import { DisplaySmoother, PoseSmoother } from "../src/index.ts";
import type { PoseFrame } from "../src/index.ts";

const frame = (t: number, y: number): PoseFrame => {
  const p = { x: 0.5, y, z: 0, visibility: 0.9 };
  return { t, aspect: 0.75, image: Array.from({ length: 33 }, () => ({ ...p })), world: Array.from({ length: 33 }, () => ({ ...p })) };
};

test("display skeleton follows a movement faster than the evaluation smoother", () => {
  const d = new DisplaySmoother(), s = new PoseSmoother();
  let dy = 0, sy = 0;
  // 30 fps; the body moves down 0.3 of the image height over 0.5 s.
  for (let i = 0; i <= 15; i++) {
    const f = frame(i * 33, 0.4 + (0.3 * i) / 15);
    dy = d.apply(f).image[23]!.y;
    sy = s.apply(f).image[23]!.y;
  }
  assert.ok(0.7 - dy < (0.7 - sy) / 2, `display lag ${0.7 - dy} vs evaluation lag ${0.7 - sy}`);
});

test("display smoothing leaves the input frame and world landmarks untouched", () => {
  const d = new DisplaySmoother();
  d.apply(frame(0, 0.5));
  const f = frame(33, 0.6);
  const out = d.apply(f);
  assert.equal(f.image[0]!.y, 0.6);
  assert.equal(out.world, f.world);
  assert.equal(out.t, 33);
});
