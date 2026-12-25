import assert from "node:assert/strict";
import { test } from "node:test";
import { BodyScaleDisplaySmoother } from "../src/filters.ts";
import type { PoseFrame } from "../src/types.ts";

// A standing body ~0.6 of the frame tall; joint 15 (wrist) is the probe.
function frame(t: number, wristX: number, wristY = 0.5, vis = 0.9, extra: Partial<PoseFrame> = {}): PoseFrame {
  const image = Array.from({ length: 33 }, (_, i) => ({ x: 0.4 + (i % 5) * 0.05, y: 0.2 + (i / 33) * 0.6, z: 0, visibility: 0.9, presence: 0.9 }));
  image[15] = { x: wristX, y: wristY, z: 0, visibility: vis, presence: 0.9 };
  return { t, aspect: 0.75, image, world: image.map((p) => ({ ...p })), ...extra } as PoseFrame;
}

// How much jitter it removes is judged on recordings (bench/camera/jitter-pair.ts), not here.
test("body-scale smoother: a real move is followed (within 2 % of the frame after 0.5 s)", () => {
  const s = new BodyScaleDisplaySmoother();
  for (let k = 0; k < 20; k++) s.apply(frame(k * 66, 0.4));
  let x = 0;
  for (let k = 20; k < 40; k++) { const target = Math.min(0.7, 0.4 + (k - 19) * 0.03); x = s.apply(frame(k * 66, target)).image[15]!.x; }
  assert.ok(Math.abs(x - 0.7) < 0.02, String(x));
});

test("body-scale smoother: a hidden joint is not drawn and does not pull the next visible position", () => {
  const s = new BodyScaleDisplaySmoother();
  for (let k = 0; k < 10; k++) s.apply(frame(k * 66, 0.4));
  assert.equal(s.apply(frame(700, 0.4, 0.5, 0.1)).image[15]!.visibility, 0);
  assert.equal(s.apply(frame(766, 0.6)).image[15]!.x, 0.6);
});

test("body-scale smoother: re-acquisition resets the filter", () => {
  const s = new BodyScaleDisplaySmoother();
  for (let k = 0; k < 10; k++) s.apply(frame(k * 66, 0.4));
  assert.equal(s.apply(frame(700, 0.6, 0.5, 0.9, { reacquired: true } as Partial<PoseFrame>)).image[15]!.x, 0.6);
});
