import assert from "node:assert/strict";
import { test } from "node:test";
import { anatomicalFrameFromMediaPipe, buildAnatomicalFrame } from "../src/anatomy.ts";
import { LM } from "../src/landmarks.ts";
import type { Point3, PoseFrame } from "../src/types.ts";

const p = (x = 0.5, visibility = 0.9): Point3 => ({ x, y: 0.5, z: 0, visibility, presence: 0.8 });
const frame = (): PoseFrame => ({ t: 100, aspect: 4 / 3, image: Array.from({ length: 33 }, () => p()), world: Array.from({ length: 33 }, () => p(0)) });

test("33 model points and 20 clearly derived references; input untouched", () => {
  const f = frame(), before = JSON.stringify(f);
  const r = anatomicalFrameFromMediaPipe(f);
  assert.equal(Object.keys(r.points).length, 53);
  assert.equal(Object.values(r.points).filter(x => x.provenance === "model-estimated").length, 33);
  assert.equal(Object.values(r.points).filter(x => x.provenance === "derived").length, 20);
  assert.equal(r.clinicallyValidated, false);
  assert.equal(r.t, f.t);
  assert.equal(r.aspect, f.aspect);
  assert.equal(JSON.stringify(f), before);
});
test("midpoint coordinates and weakest source scores propagate", () => {
  const f = frame();
  f.image[LM.leftHip] = p(0.25, 0.2);
  f.image[LM.rightHip] = { ...p(0.75), presence: 0.3 };
  f.world[LM.leftHip] = p(-0.2);
  f.world[LM.rightHip] = p(0.4);
  const a = anatomicalFrameFromMediaPipe(f).points.hipCenter;
  assert.equal(a.image?.x, 0.5);
  assert.equal(a.world?.x, 0.1);
  assert.equal(a.visibility, 0.2);
  assert.equal(a.presence, 0.3);
  assert.deepEqual(a.sources, ["leftHip", "rightHip"]);
});
test("missing scores remain unknown rather than becoming perfect confidence", () => {
  const f = frame();
  f.image[LM.leftHip] = { x: 0.2, y: 0.3, z: 0 };
  const a = anatomicalFrameFromMediaPipe(f).points.hipCenter;
  assert.equal(a.visibility, null);
  assert.equal(a.presence, null);
});
test("cropped or nonfinite inputs cannot fabricate derived geometry", () => {
  const f = frame();
  f.image[LM.leftAnkle] = p(1.2);
  f.image[LM.leftKnee] = p(NaN);
  const a = anatomicalFrameFromMediaPipe(f).points;
  assert.equal(a.leftAnkle.inFrame, false);
  assert.equal(a.leftKnee.image, null);
  assert.equal(a.ankleCenter.provenance, "unavailable");
  assert.equal(a.leftShankCenter.world, null);
});
test("2D-only adapter never fabricates world depth or unsupported landmarks", () => {
  const a = buildAnatomicalFrame(1, 1, "2d-model", { leftHip: { image: p(0.25) }, rightHip: { image: p(0.75) } });
  assert.equal(a.points.hipCenter.image?.x, 0.5);
  assert.equal(a.points.hipCenter.world, null);
  assert.equal(a.points.leftKnee.provenance, "unavailable");
  assert.equal(a.points.trunkCenter.provenance, "unavailable");
});
test("invalid scores are not promoted; output is independent of source objects", () => {
  const f = frame();
  f.image[LM.nose] = { ...p(), visibility: 2, presence: NaN };
  const a = anatomicalFrameFromMediaPipe(f).points.nose;
  assert.equal(a.visibility, null);
  assert.equal(a.presence, null);
  f.image[LM.nose]!.x = 0;
  assert.equal(a.image?.x, 0.5);
});
