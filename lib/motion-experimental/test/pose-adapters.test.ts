import assert from "node:assert/strict";
import { test } from "node:test";
import { anatomicalFrameFromCoco17, COCO17 } from "../src/pose-adapters.ts";
const input = () => COCO17.map((_n, i) => ({ x: 100 + 5 * i, y: 200, score: 0.9 }));

test("COCO body adapter keeps 17 native points, no invented z, no extra finger/foot points", () => {
  const a = anatomicalFrameFromCoco17(0, 640, 480, "movenet", input());
  assert.equal(Object.values(a.points).filter(p => p.provenance === "model-estimated").length, 17);
  assert.equal(a.points.leftHip.image?.x, 155 / 640);
  assert.equal(a.points.leftHip.image?.z, null);
  assert.equal(a.points.hipCenter.image?.z, null);
  assert.equal(a.points.hipCenter.world, null);
  assert.equal(a.points.leftFootCenter.provenance, "unavailable");
  assert.equal(a.points.leftHip.visibility, null);
  assert.equal(a.points.leftHip.presence, null);
  assert.equal(a.points.leftHip.detectorScore, 0.9);
});
test("score is not relabelled as visibility; derived confidence cannot exceed weakest parent", () => {
  const points = input();
  points[11]!.score = 0.1;
  const a = anatomicalFrameFromCoco17(0, 640, 480, "rtmpose-body", points);
  assert.equal(a.points.hipCenter.detectorScore, 0.1);
  assert.equal(a.points.hipCenter.visibility, null);
  points[11]!.score = NaN;
  assert.equal(anatomicalFrameFromCoco17(0, 640, 480, "rtmpose-body", points).points.hipCenter.detectorScore, null);
});
test("invalid geometry and topology fail safely", () => {
  assert.throws(() => anatomicalFrameFromCoco17(0, 0, 480, "x", input()), RangeError);
  assert.throws(() => anatomicalFrameFromCoco17(0, 640, 480, "x", input().slice(1)), RangeError);
  const points = input();
  points[11]!.x = -30;
  assert.equal(anatomicalFrameFromCoco17(0, 640, 480, "x", points).points.hipCenter.provenance, "unavailable");
});
