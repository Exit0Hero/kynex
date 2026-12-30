import test from "node:test";
import assert from "node:assert/strict";
import { IdentityAnchor, anchorLimit, DEFAULT_LIMIT, MIN_LIMIT, RESUME_MS } from "../src/identity-anchor.ts";
import type { PoseFrame } from "../src/types.ts";

// Torso: shoulders at y=0.3, hips at y=0.5 (torso length 0.2), centred at x (aspect 1).
function frame(t: number, x: number): PoseFrame {
  const image = Array.from({ length: 33 }, () => ({ x, y: 0.4, z: 0, visibility: 1 }));
  image[11] = { x: x - 0.05, y: 0.3, z: 0, visibility: 1 }; image[12] = { x: x + 0.05, y: 0.3, z: 0, visibility: 1 };
  image[23] = { x: x - 0.04, y: 0.5, z: 0, visibility: 1 }; image[24] = { x: x + 0.04, y: 0.5, z: 0, visibility: 1 };
  return { t, image, world: image, aspect: 1 } as PoseFrame;
}

test("limits: per exercise with a floor, default for unknown exercises", () => {
  assert.equal(anchorLimit("squat"), 1.66);
  assert.equal(anchorLimit("neck-side-bend"), MIN_LIMIT);
  assert.equal(anchorLimit("not-an-exercise"), DEFAULT_LIMIT);
});

test("a patient who stays in place is never held", () => {
  const a = new IdentityAnchor("squat");
  for (let t = 0; t < 10_000; t += 33) assert.equal(a.update(frame(t, 0.5 + 0.01 * Math.sin(t / 300))).hold, false);
  assert.equal(a.stats.suspensions, 0);
});

test("moving beyond the limit suspends; coming back for RESUME_MS resumes", () => {
  const a = new IdentityAnchor("squat"); // limit 1.66 torso lengths = 0.332 picture widths
  let t = 0;
  for (; t <= 1100; t += 33) a.update(frame(t, 0.5));
  for (let x = 0.5; x < 0.9; x += 0.01, t += 33) a.update(frame(t, x));
  assert.equal(a.isSuspended, true);
  assert.equal(a.update(frame((t += 33), 0.5)).hold, true, "still held right after returning");
  const back = t;
  while (t - back < RESUME_MS + 66) { t += 33; a.update(frame(t, 0.5)); }
  assert.equal(a.isSuspended, false);
  assert.equal(a.stats.suspensions, 1);
});

test("a gap restarts the start position (the app re-places the patient after a gap)", () => {
  const a = new IdentityAnchor("squat");
  for (let t = 0; t <= 1100; t += 33) a.update(frame(t, 0.2));
  const d = a.update(frame(3000, 0.8));
  assert.equal(d.hold, false); assert.equal(d.distance, null, "warming up again");
});

test("attempt 2: sideways limits, and vertical movement never suspends", () => {
  assert.equal(anchorLimit("squat", "sideways"), MIN_LIMIT);
  assert.equal(anchorLimit("forward-lunge", "sideways"), 1.99);
  const a = new IdentityAnchor("squat", { axis: "sideways" });
  let t = 0;
  for (; t <= 1100; t += 33) a.update(frame(t, 0.5));
  // A deep vertical movement: shift every landmark down by 0.4 (2 torso lengths) without moving sideways.
  for (let k = 0; k < 60; k++, t += 33) {
    const f = frame(t, 0.5); for (const p of f.image) p.y += 0.4 * Math.sin((k / 60) * Math.PI);
    assert.equal(a.update(f).hold, false);
  }
  for (let x = 0.5; x < 0.8; x += 0.01, t += 33) a.update(frame(t, x));
  assert.equal(a.isSuspended, true, "0.3 picture widths sideways = 1.5 torso lengths > 0.75");
});
