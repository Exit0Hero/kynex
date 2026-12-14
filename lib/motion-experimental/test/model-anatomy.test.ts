import { test } from "node:test";
import assert from "node:assert/strict";
import { coverageOf, cropSetToFrame, disagreements, toAnatomical, type AnatomicalObservation } from "../src/models/anatomy.ts";
import { SCHEMA_BY_ID, POSE_NAMES, HAND_NAMES } from "../src/extended/schema.ts";
import type { LandmarkSet, ModelObservation } from "../src/models/registry.ts";

const obs = (modelId: string, sets: LandmarkSet[], frameId = 0, W = 200, H = 100): ModelObservation => ({ modelId, frameId, t: 0, imageWidth: W, imageHeight: H, latencyMs: 1, sets });
const poseSet = (space: LandmarkSet["space"] = "image-normalized", vis = (_i: number) => 0.9): LandmarkSet => ({ label: space === "image-normalized" ? "pose" : "pose-world", space, confidenceKind: "mp-visibility",
  landmarks: POSE_NAMES.map((name, i) => ({ name, index: i, x: i / 100, y: i / 200, z: 0, confidence: vis(i) })) });
const COCO = ["nose", "left_eye", "right_eye", "left_ear", "right_ear", "left_shoulder", "right_shoulder", "left_elbow", "right_elbow", "left_wrist", "right_wrist", "left_hip", "right_hip", "left_knee", "right_knee", "left_ankle", "right_ankle"];
const find = (a: AnatomicalObservation, id: string, space = "image-normalized") => a.points.find((p) => p.id === id && p.space === space);

test("every mapped identifier exists in the Phase 6 schema", () => {
  for (const l of ["mediapipe-pose-33", "coco-17", "coco-wholebody-133", "mediapipe-hand-21", "mediapipe-face-478"] as const)
    for (const id of coverageOf(l)) assert.ok(SCHEMA_BY_ID.has(id), `${l}: ${id}`);
  assert.equal(coverageOf("mediapipe-pose-33").length, 33);
  assert.equal(coverageOf("coco-17").length, 17);
});

test("MediaPipe pose: native points keep model, index, confidence; low visibility is uncertain, not dropped", () => {
  const a = toAnatomical(obs("mp-pose-full", [poseSet("image-normalized", (i) => (i === 25 ? 0.3 : 0.9))]));
  const knee = find(a, "body.left_knee")!;
  assert.deepEqual([knee.status, knee.nativeIndex, knee.nativeName, knee.correspondence, knee.confidenceKind], ["uncertain", 25, "left_knee", "native", "mp-visibility"]);
  assert.match(knee.reason!, /visibility 0.30/);
  assert.equal(find(a, "body.right_knee")!.status, "observed");
  // BlazePose finger points only approximate the hand-model knuckles they share identifiers with.
  assert.equal(find(a, "hand.left_pinky_mcp")!.correspondence, "approximate");
  assert.equal(a.unavailable.length, 0);
});

test("derived points use only observed inputs of one model in one space; spaces never mix", () => {
  const a = toAnatomical(obs("mp-pose-full", [poseSet("image-normalized", (i) => (i === 25 ? 0.3 : 0.9)), poseSet("world-metric-hip-centred")]));
  const img = find(a, "pelvis.mid_hip")!, world = find(a, "pelvis.mid_hip", "world-metric-hip-centred")!;
  assert.equal(img.status, "derived");
  assert.equal(img.x, (23 / 100 + 24 / 100) / 2);
  assert.ok(world && world.space === "world-metric-hip-centred");
  assert.equal(find(a, "thigh.left_mid"), undefined, "left knee uncertain in image space: no thigh midpoint there");
  assert.ok(find(a, "thigh.left_mid", "world-metric-hip-centred"), "world knee is observed: midpoint exists in world space only");
  assert.ok(!a.points.some((p) => p.id.includes("_est")), "estimated identifiers are never produced");
});

test("MoveNet COCO-17: different definition, so every mapping is approximate; absent points are unavailable, not filled", () => {
  const set: LandmarkSet = { label: "pose", space: "image-normalized", confidenceKind: "movenet-score", landmarks: COCO.slice(0, 15).map((name, i) => ({ name, index: i, x: 0.5, y: 0.5, confidence: 0.6 })) };
  const a = toAnatomical(obs("movenet-lightning", [set]));
  assert.ok(a.points.filter((p) => p.status !== "derived").every((p) => p.correspondence === "approximate"));
  assert.equal(find(a, "body.left_knee")!.nativeIndex, 13);
  assert.deepEqual(a.unavailable.sort(), ["body.left_ankle", "body.right_ankle"]);
  assert.equal(find(a, "body.left_ankle"), undefined);
  assert.equal(find(a, "body.left_heel"), undefined, "MoveNet has no heel: never produced");
});

test("hand: side from the model's handedness; wrist shares the body identifier; duplicate handedness is uncertain", () => {
  const hand = (label: string, h: "Left" | "Right"): LandmarkSet => ({ label, space: "image-normalized", confidenceKind: "none", instanceScore: 0.9, handedness: h, landmarks: HAND_NAMES.map((name, i) => ({ name, index: i, x: 0.1, y: 0.1, z: 0 })) });
  const a = toAnatomical(obs("mp-hand", [hand("hand-0", "Left")]));
  assert.equal(find(a, "body.left_wrist")!.nativeName, "wrist");
  assert.ok(find(a, "hand.left_index_tip"));
  assert.equal(find(a, "hand.right_index_tip"), undefined);
  const b = toAnatomical(obs("mp-hand", [hand("hand-0", "Left"), hand("hand-1", "Left")]));
  assert.ok(b.points.filter((p) => p.status !== "derived").every((p) => p.status === "uncertain"));
  const c = toAnatomical(obs("mp-hand", [{ ...hand("hand-0", "Left"), handedness: undefined }]));
  assert.equal(c.points.length, 0);
  assert.equal(c.unmapped.length, 21, "no handedness: kept as native, not assigned a side");
});

test("face: mesh index mapped through the schema, the rest kept unmapped", () => {
  const lm = Array.from({ length: 478 }, (_, i) => ({ name: `face_${i}`, index: i, x: 0.5, y: 0.4, z: 0 }));
  const a = toAnatomical(obs("mp-face", [{ label: "face", space: "image-normalized", confidenceKind: "none", landmarks: lm }]));
  assert.equal(find(a, "face.nose")!.nativeIndex, 1);
  assert.equal(a.points.filter((p) => p.status !== "derived").length + a.unmapped.length, 478);
});

test("RTMW3D whole-body: heel and big toe approximate, small toe and 68-point face unmapped, all uncertain without a validated floor", () => {
  const lm = Array.from({ length: 133 }, (_, i) => ({ name: `wb_${i}`, index: i, x: 0.5, y: 0.5, confidence: 0.99 }));
  const a = toAnatomical(obs("rtmw3d-x", [{ label: "wholebody", space: "image-normalized", confidenceKind: "none", landmarks: lm }]));
  const heel = find(a, "body.left_heel")!;
  assert.deepEqual([heel.nativeIndex, heel.correspondence, heel.status], [19, "approximate", "uncertain"]);
  assert.equal(find(a, "body.right_foot_index")!.nativeIndex, 20);
  assert.ok(a.unmapped.some((u) => u.index === 18) && a.unmapped.some((u) => u.index === 23));
  assert.equal(find(a, "hand.right_index_tip")!.nativeIndex, 112 + 8);
  assert.ok(!a.points.some((p) => p.status === "observed" || p.status === "derived"));
});

test("crop-to-frame transform for regional models; world coordinates untouched", () => {
  const set: LandmarkSet = { label: "hand-0", space: "image-normalized", confidenceKind: "none", landmarks: [{ name: "wrist", index: 0, x: 0.5, y: 0.5, z: 0.1 }, { name: "a", index: 1, x: 0, y: 1 }] };
  const f = cropSetToFrame(set, { x: 100, y: 50, width: 200, height: 200 }, 400, 300);
  assert.deepEqual([f.landmarks[0]!.x, f.landmarks[0]!.y, f.landmarks[0]!.z], [0.5, 0.5, 0.05]);
  assert.deepEqual([f.landmarks[1]!.x, f.landmarks[1]!.y], [0.25, 250 / 300]);
  const w: LandmarkSet = { ...set, label: "hand-0-world", space: "world-metric-hand-centred" };
  assert.equal(cropSetToFrame(w, { x: 100, y: 50, width: 200, height: 200 }, 400, 300), w);
});

test("disagreement: aspect-correct pixels, per pair, uncertain excluded, approximate flagged, nothing averaged", () => {
  const p = toAnatomical(obs("mp-pose-full", [poseSet()]));
  const m = toAnatomical(obs("movenet-lightning", [{ label: "pose", space: "image-normalized", confidenceKind: "movenet-score",
    landmarks: [{ name: "left_knee", index: 13, x: 25 / 100 + 0.1, y: 25 / 200, confidence: 0.7 }] }]));
  const d = disagreements([p, m]);
  const knee = d.find((x) => x.id === "body.left_knee")!;
  assert.ok(Math.abs(knee.distancePx - 20) < 1e-9, "0.1 of a 200 px wide frame");
  assert.equal(knee.definitionDiffers, true);
  assert.equal(d.length, 1);
  const pu = toAnatomical(obs("mp-pose-full", [poseSet("image-normalized", () => 0.2)]));
  assert.equal(disagreements([pu, m]).length, 0, "uncertain points are not compared");
  const t = toAnatomical(obs("movenet-thunder", [{ label: "pose", space: "image-normalized", confidenceKind: "movenet-score", landmarks: [{ name: "left_knee", index: 13, x: 0.3, y: 0.2, confidence: 0.7 }] }]));
  assert.equal(disagreements([m, t])[0]!.definitionDiffers, false, "same COCO layout: same definition");
  assert.throws(() => disagreements([p, toAnatomical(obs("movenet-lightning", [], 0, 100, 100))]), /different image sizes/);
});

test("empty observation: nothing fabricated", () => {
  const a = toAnatomical(obs("mp-pose-full", []));
  assert.equal(a.points.length, 0);
  assert.equal(a.unavailable.length, 33);
});
