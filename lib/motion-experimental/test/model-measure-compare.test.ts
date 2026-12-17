import { test } from "node:test";
import assert from "node:assert/strict";
import { angleAt, compareMeasurements } from "../src/models/measure-compare.ts";
import type { AnatomicalObservation, AnatomicalPoint } from "../src/models/anatomy.ts";
import type { AssociationResult } from "../src/models/association.ts";

const SAME: AssociationResult = { decision: "same", reason: "", anchorIds: [], matched: 4, compared: 4 };
const P = (id: string, x: number, y: number, o: Partial<AnatomicalPoint> = {}): AnatomicalPoint => ({ id, status: "observed", space: "image-normalized", x, y, modelId: "m", set: "pose", confidenceKind: "none", correspondence: "native", ...o });
const ob = (modelId: string, layout: AnatomicalObservation["layout"], points: AnatomicalPoint[], o: Partial<AnatomicalObservation> = {}): AnatomicalObservation => ({ modelId, layout, frameId: 1, t: 10, imageWidth: 2000, imageHeight: 1000, points, unavailable: [], unmapped: [], ...o });
// 2:1 image. Hip (0.5,0.2), knee (0.5,0.5), ankle (0.65,0.5): in PIXELS hip-knee is vertical (300 px), knee-ankle horizontal (300 px) => 90 deg flexion.
const leg = (dx = 0, o: Partial<AnatomicalPoint> = {}) => [P("body.left_hip", 0.5, 0.2, o), P("body.left_knee", 0.5, 0.5, o), P("body.left_ankle", 0.65, 0.5 + dx, o)];
const torso = (o: Partial<AnatomicalPoint> = {}) => [P("body.left_shoulder", 0.45, 0.1, o), P("body.right_shoulder", 0.55, 0.1, o), P("body.left_hip", 0.45, 0.4, o), P("body.right_hip", 0.55, 0.4, o)];
const knee = (r: ReturnType<typeof compareMeasurements>) => r.find((m) => m.measure === "knee-flexion" && m.side === "left")!;

test("angle helper and aspect correction", () => {
  assert.equal(angleAt({ x: 0, y: 1 }, { x: 0, y: 0 }, { x: 1, y: 0 }), 90);
  assert.equal(angleAt({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 }), null);
  const r = compareMeasurements(ob("mp-pose-full", "mediapipe-pose-33", leg()), ob("movenet-lightning", "coco-17", leg(0, { correspondence: "approximate" })), SAME, "side");
  assert.ok(Math.abs(knee(r).primaryDeg! - 90) < 1e-9, "90 deg in pixels, not in normalised units");
});

test("side view knee flexion: disagreement recorded, approximate definitions listed, primary not replaced", () => {
  const r = compareMeasurements(ob("mp-pose-full", "mediapipe-pose-33", leg()), ob("movenet-lightning", "coco-17", leg(0.1, { correspondence: "approximate" })), SAME, "side");
  const k = knee(r);
  assert.equal(k.status, "compared"); assert.equal(k.primaryDeg, 90);
  assert.ok(Math.abs(k.differenceDeg!) > 5);
  assert.deepEqual(k.approximate, ["body.left_hip", "body.left_knee", "body.left_ankle"]);
  assert.equal(k.usesAssociationAnchors, true);
});

test("skips: association not same, unknown or unsuitable view, uncertain points, other frame, 3D-only points", () => {
  const p = ob("mp-pose-full", "mediapipe-pose-33", leg()), s = ob("movenet-lightning", "coco-17", leg());
  assert.match(knee(compareMeasurements(p, s, { ...SAME, decision: "ambiguous" }, "side")).reason!, /ambiguous/);
  assert.match(knee(compareMeasurements(p, s, undefined, "side")).reason!, /absent/);
  assert.match(knee(compareMeasurements(p, s, SAME, "unknown")).reason!, /unknown/);
  assert.match(knee(compareMeasurements(p, s, SAME, "front")).reason!, /side view/);
  assert.match(knee(compareMeasurements(ob("mp-pose-full", "mediapipe-pose-33", leg(0, { status: "uncertain" })), s, SAME, "side")).reason!, /primary point uncertain/);
  assert.match(knee(compareMeasurements(p, ob("movenet-lightning", "coco-17", leg(), { frameId: 2 }), SAME, "side")).reason!, /different frames/);
  const world = ob("movenet-lightning", "coco-17", leg(0, { space: "world-metric-hip-centred" }));
  assert.match(knee(compareMeasurements(p, world, SAME, "side")).reason!, /secondary point/, "3D points are never used as 2D");
});

test("shoulder inclination needs a front view; torso inclination names its plane", () => {
  const p = ob("mp-pose-full", "mediapipe-pose-33", torso()), s = ob("movenet-lightning", "coco-17", torso());
  const front = compareMeasurements(p, s, SAME, "front");
  const sh = front.find((m) => m.measure === "shoulder-inclination")!;
  assert.equal(sh.status, "compared"); assert.equal(sh.differenceDeg, 0);
  const tf = front.find((m) => m.measure === "torso-inclination")!;
  assert.equal(tf.plane, "frontal"); assert.equal(tf.primaryDeg, 0);
  const side = compareMeasurements(p, s, SAME, "side");
  assert.equal(side.find((m) => m.measure === "shoulder-inclination")!.status, "skipped");
  assert.equal(side.find((m) => m.measure === "torso-inclination")!.plane, "sagittal");
});
