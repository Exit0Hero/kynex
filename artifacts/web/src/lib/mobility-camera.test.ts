import assert from "node:assert/strict";
import { test } from "node:test";
import type { PoseFrame } from "@kynex/motion";
import { anchorFor } from "./mobility-camera.ts";
import { SubjectContinuity } from "./subject-continuity.ts";

/** A phone held at chest height: head and shoulders in view, hips below the picture. */
function chestUp(t: number): PoseFrame {
  const image = Array.from({ length: 33 }, () => ({ x: 0.5, y: 1.4, z: 0, visibility: 0.02 }));
  image[0] = { x: 0.5, y: 0.35, z: 0, visibility: 0.99 };
  image[7] = { x: 0.6, y: 0.35, z: 0, visibility: 0.99 };
  image[8] = { x: 0.4, y: 0.35, z: 0, visibility: 0.99 };
  image[11] = { x: 0.78, y: 0.62, z: 0, visibility: 0.99 };
  image[12] = { x: 0.22, y: 0.62, z: 0, visibility: 0.99 };
  return { t, image, world: image, aspect: 0.75 };
}
const kept = (anchor: "torso" | "head-shoulders") => {
  const s = new SubjectContinuity({ multiple: "continuity", anchor });
  return Array.from({ length: 30 }, (_, i) => s.select([chestUp(i * 33)])).filter(Boolean).length;
};

test("neck with the phone in the hand: the person is tracked although no hip is in view", () => {
  assert.equal(kept("torso"), 0, "the fault: the usual lock drops every frame");
  assert.ok(kept(anchorFor("neck")) >= 25);
});
test("the other movements keep the whole-body lock", () => {
  for (const j of ["shoulder", "hip", "ankle"] as const) assert.equal(anchorFor(j), "torso");
});
