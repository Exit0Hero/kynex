import assert from "node:assert/strict";
import { test } from "node:test";
import { ElbowDepth } from "../src/elbow-depth.ts";
import { anatomical, hipSide } from "../src/exercises/anatomy.ts";
import { makeFrame } from "./synthetic.ts";

/** A frame whose left thigh points `raise` degrees out from the line of the hips and `fwd` degrees forward, with the whole pelvis tilted by `hike`. */
const leg = (raise: number, fwd: number, hike: number) => {
  const f = makeFrame(0, {}), r = Math.PI / 180, w = f.world.map((p) => ({ ...p })), c = Math.cos(hike * r), s = Math.sin(hike * r), x0 = (w[23]!.x - w[24]!.x) / 2, sx = Math.sign(x0), h = Math.abs(x0);
  const out = Math.sin(raise * r), rest = Math.cos(raise * r), down = rest * Math.cos(fwd * r), front = rest * Math.sin(fwd * r);
  w[23] = { ...w[23]!, x: sx * h * c, y: -h * s, z: 0 }; w[24] = { ...w[24]!, x: -sx * h * c, y: h * s, z: 0 };
  w[25] = { ...w[25]!, x: w[23]!.x + 0.4 * sx * (out * c + down * s), y: w[23]!.y + 0.4 * (down * c - out * s), z: -0.4 * front };
  return { ...f, world: w };
};

test("side leg raise angle: the thigh against the line of the hips, whatever the pelvis tilt", () => {
  for (const raise of [0, 20, 40]) for (const hike of [-15, 0, 15]) assert.ok(Math.abs(hipSide(leg(raise, 0, hike), "left")! - raise) < 0.5, `raise ${raise} hike ${hike}: ${hipSide(leg(raise, 0, hike), "left")}`);
});

test("side leg raise angle stays steady when the knee also comes forward, up to a level thigh", () => {
  for (const fwd of [0, 45, 88, 100]) assert.ok(Math.abs(hipSide(leg(10, fwd, 0), "left")! - 10) < 0.5, `forward ${fwd}`);
  assert.equal(anatomical("hip-abduction", leg(10, 88, 0), "left"), hipSide(leg(10, 88, 0), "left"));
});

test("elbow depth (off for everyone) leaves a frame alone until it has learned the person's own lengths", () => {
  const f = makeFrame(0, {});
  assert.equal(new ElbowDepth().apply(f), f);
});
