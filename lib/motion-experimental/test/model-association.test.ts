import { test } from "node:test";
import assert from "node:assert/strict";
import { associate, normRoi } from "../src/models/association.ts";
import { decodeMoveNetRoi } from "../src/secondary/adapters.ts";
import { POSE_NAMES } from "../src/extended/schema.ts";
import type { ModelObservation } from "../src/models/registry.ts";

// Primary: shoulders at y=0.3 (left x=0.55, right x=0.45), hips at y=0.6 (left 0.54, right 0.46): torso 0.3 (square image).
const MP: Record<number, [number, number]> = { 11: [0.55, 0.3], 12: [0.45, 0.3], 23: [0.54, 0.6], 24: [0.46, 0.6] };
const COCO_OF: Record<number, number> = { 11: 5, 12: 6, 23: 11, 24: 12 };
const prim = (over: Partial<Record<number, number>> = {}): ModelObservation => ({ modelId: "mp-pose-full", frameId: 3, t: 99, imageWidth: 1000, imageHeight: 1000, latencyMs: 1,
  sets: [{ label: "pose", space: "image-normalized", confidenceKind: "mp-visibility", landmarks: POSE_NAMES.map((name, i) => ({ name, index: i, x: MP[i]?.[0] ?? 0.5, y: MP[i]?.[1] ?? 0.5, confidence: over[i] ?? 0.9 })) }] });
const sec = (shift: Record<number, [number, number]> = {}, o: Partial<ModelObservation> = {}, drop: number[] = []): ModelObservation => ({ modelId: "movenet-lightning", frameId: 3, t: 99, imageWidth: 1000, imageHeight: 1000, latencyMs: 1,
  sets: [{ label: "pose", space: "image-normalized", confidenceKind: "movenet-score", landmarks: [11, 12, 23, 24].filter((i) => !drop.includes(i)).map((i) => ({ name: String(i), index: COCO_OF[i]!, x: MP[i]![0] + (shift[i]?.[0] ?? 0.01), y: MP[i]![1] + (shift[i]?.[1] ?? 0), confidence: 0.8 })) }], ...o });
const ROI = { x: 0.2, y: 0.1, width: 0.6, height: 0.8 };

test("same person on the patient crop", () => {
  const r = associate(prim(), sec(), ROI);
  assert.equal(r.decision, "same"); assert.equal(r.matched, 4);
  assert.deepEqual(r.anchorIds, ["body.left_shoulder", "body.right_shoulder", "body.left_hip", "body.right_hip"]);
});

test("different person: torso anchors far away (still inside the crop)", () => {
  const far: Record<number, [number, number]> = { 11: [0.2, 0.1], 12: [0.2, 0.1], 23: [0.2, 0.15], 24: [0.2, 0.15] };
  assert.equal(associate(prim(), sec(far), ROI).decision, "different");
});

test("overlapping people: partial anchor agreement is ambiguous, never same", () => {
  assert.equal(associate(prim(), sec({ 11: [0.2, 0], 23: [0.2, 0] }), ROI).decision, "ambiguous");
  // Mirrored shoulders (left/right swapped) are ambiguous too.
  assert.equal(associate(prim(), sec({ 11: [-0.1, 0], 12: [0.1, 0] }), ROI).decision, "ambiguous");
});

test("insufficient visibility: too few shared anchors or primary torso unseen", () => {
  assert.equal(associate(prim(), sec({}, {}, [11, 12]), ROI).decision, "insufficient");
  assert.equal(associate(prim({ 23: 0.2 }), sec(), ROI).decision, "insufficient");
});

test("incorrect crop: none given, or anchors outside the analysed region", () => {
  assert.equal(associate(prim(), sec(), null).decision, "insufficient");
  assert.equal(associate(prim(), sec(), { x: 0.6, y: 0.1, width: 0.3, height: 0.8 }).decision, "different");
});

test("stale frame", () => {
  assert.equal(associate(prim(), sec({}, { frameId: 2, t: 66 }), ROI).decision, "stale");
});

test("coordinate transformation: pixel crop to normalised and MoveNet output back to the source image", () => {
  const n = normRoi({ x: 200, y: 100, width: 400, height: 400 }, 1000, 500);
  assert.deepEqual(n, { x: 0.2, y: 0.2, width: 0.4, height: 0.8 });
  // A keypoint at the centre of the (square) MoveNet input maps to the centre of the crop in the source image.
  const v = new Float32Array(17 * 3); v[0] = 0.5; v[1] = 0.5; v[2] = 0.9;
  const p = decodeMoveNetRoi(v, 192, 1000, 500, n)[0]!;
  assert.ok(Math.abs(p.x - 0.4) < 1e-6 && Math.abs(p.y - 0.6) < 1e-6, `${p.x},${p.y}`);
});
