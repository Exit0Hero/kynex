import { test } from "node:test";
import assert from "node:assert/strict";
import { arbitrate } from "../src/models/fusion.ts";
import type { AnatomicalObservation, AnatomicalPoint } from "../src/models/anatomy.ts";

const pt = (id: string, x: number, o: Partial<AnatomicalPoint> = {}): AnatomicalPoint => ({ id, status: "observed", space: "image-normalized", x, y: 0.5, modelId: "m", set: "pose", confidenceKind: "mp-visibility", confidence: 0.9, correspondence: "native", ...o });
const ob = (modelId: string, layout: AnatomicalObservation["layout"], points: AnatomicalPoint[], o: Partial<AnatomicalObservation> = {}): AnatomicalObservation => ({ modelId, layout, frameId: 1, t: 100, imageWidth: 1000, imageHeight: 500, points: points.map((p) => ({ ...p, modelId })), unavailable: [], unmapped: [], ...o });
const P = (pts: AnatomicalPoint[]) => ({ obs: ob("mp-pose-full", "mediapipe-pose-33", pts), subjectId: "s1" });
const get = (r: ReturnType<typeof arbitrate>, id: string, space = "image-normalized") => r.points.find((p) => p.id === id && p.space === space)!;

test("agreement keeps the primary point and provenance; confidence kinds are never compared", () => {
  const r = arbitrate(P([pt("body.left_knee", 0.5)]), [{ obs: ob("movenet-thunder", "coco-17", [pt("body.left_knee", 0.505, { confidenceKind: "movenet-score", confidence: 0.1 })]), subjectId: "s1" }, { obs: ob("movenet-lightning", "coco-17", [pt("body.left_knee", 0.502)]), subjectId: "s1" }], 20);
  // COCO vs MediaPipe: native on both here, so same definition.
  const k = get(r, "body.left_knee");
  assert.equal(k.agreement, "compatible"); assert.equal(k.selected!.modelId, "mp-pose-full"); assert.equal(k.selected!.x, 0.5);
  assert.equal(k.support.length, 2);
});

test("disagreement beyond the tolerance: primary kept but uncertain; nothing averaged", () => {
  const r = arbitrate(P([pt("body.left_knee", 0.5)]), [{ obs: ob("mp-hand", "mediapipe-hand-21", [pt("body.left_knee", 0.6)]), subjectId: "s1" }], 20);
  const k = get(r, "body.left_knee");
  assert.equal(k.agreement, "conflicting"); assert.equal(k.selected!.status, "uncertain"); assert.equal(k.selected!.x, 0.5);
  assert.match(k.selected!.reason!, /mp-hand/);
});

test("approximate definitions neither confirm nor contradict", () => {
  const r = arbitrate(P([pt("body.left_knee", 0.5)]), [{ obs: ob("movenet-thunder", "coco-17", [pt("body.left_knee", 0.9, { correspondence: "approximate" })]), subjectId: "s1" }], 20);
  const k = get(r, "body.left_knee");
  assert.equal(k.agreement, "approximate"); assert.equal(k.selected!.status, "observed");
});

test("missing landmarks: primary-only, or unavailable without substitution", () => {
  const r = arbitrate(P([pt("body.left_knee", 0.5)]), [{ obs: ob("movenet-thunder", "coco-17", [pt("body.left_ankle", 0.4)]), subjectId: "s1" }], 20);
  assert.equal(get(r, "body.left_knee").agreement, "primary-only");
  const a = get(r, "body.left_ankle");
  assert.equal(a.agreement, "unavailable"); assert.equal(a.selected, null);
});

test("incompatible coordinates: 3D spaces not compared; different image size rejected", () => {
  const w = { space: "world-metric-hip-centred" as const };
  const r = arbitrate(P([pt("body.left_knee", 0.5, w)]), [{ obs: ob("movenet-thunder", "coco-17", [pt("body.left_knee", 3, w)]), subjectId: "s1" }, { obs: ob("mp-hand", "mediapipe-hand-21", [pt("body.left_knee", 0.5)], { imageWidth: 640 }), subjectId: "s1" }], 20);
  assert.equal(get(r, "body.left_knee", "world-metric-hip-centred").agreement, "primary-only");
  assert.deepEqual(r.rejected, [{ modelId: "mp-hand", reason: "incompatible-image" }]);
});

test("subject mismatch and stale timestamps are rejected; uncertain primary is never upgraded", () => {
  const r = arbitrate(P([pt("body.left_knee", 0.5, { status: "uncertain" })]), [
    { obs: ob("movenet-thunder", "coco-17", [pt("body.left_knee", 0.5)]), subjectId: "s2" },
    { obs: ob("movenet-lightning", "coco-17", [pt("body.left_knee", 0.5)], { frameId: 0, t: 67 }), subjectId: "s1" },
    { obs: ob("mp-hand", "mediapipe-hand-21", [pt("body.left_knee", 0.5)]), subjectId: "s1" }], 20);
  assert.deepEqual(r.rejected.map((x) => x.reason), ["different-subject", "stale"]);
  const k = get(r, "body.left_knee");
  assert.equal(k.agreement, "compatible"); assert.equal(k.selected!.status, "uncertain");
  assert.throws(() => arbitrate(P([]), [], 0), /explicitly/);
});
