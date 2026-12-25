import assert from "node:assert/strict";
import { test } from "node:test";
import { LM, idx } from "../../lib/motion-experimental/src/landmarks.ts";
import type { Point3, PoseFrame } from "../../lib/motion-experimental/src/types.ts";
import { observeLungeGeometry, standingLungeReference } from "../src/lunge-geometry.ts";
import { measureLungeRecording } from "../src/lunge-recording.ts";

const point = (x: number, y: number): Point3 => ({ x, y, z: 0, visibility: 1, presence: 1 });
function pose(active = false, aspect = 2): PoseFrame {
  const image = Array.from({ length: 33 }, () => point(0.5, 0.4));
  for (const s of ["left", "right"] as const) {
    const x = s === "left" ? 0.6 : 0.4;
    image[idx(s, "Hip")] = point(0.5, active ? 0.52 : 0.3);
    image[idx(s, "Knee")] = point(active ? x : 0.5, active && s === "right" ? 0.7 : 0.5);
    image[idx(s, "Ankle")] = point(active ? x : 0.5, 0.7);
    image[idx(s, "FootIndex")] = point(x + 0.02, 0.8);
  }
  return { t: active ? 100 : 0, aspect, image, world: image.map(p => ({ ...p })) };
}
function close(actual: number | null, expected: number) {
  assert.notEqual(actual, null); assert.ok(Math.abs(actual! - expected) < 1e-10, `${actual} != ${expected}`);
}
const normal = () => standingLungeReference(pose())!;

test("known geometry uses standing projected leg length, correct rear knee, aspect and sign", () => {
  close(normal().projectedLegLength, 0.4);
  const result = observeLungeGeometry(pose(true), normal(), "image-right");
  close(result.ankleSeparationLegLengths, 1);
  assert.equal(result.lead, "left"); assert.equal(result.rear, "right");
  close(result.rearKneeAboveToeLegLengths, 0.25);
  const other = observeLungeGeometry(pose(true), normal(), "image-left");
  assert.equal(other.rear, "left"); close(other.rearKneeAboveToeLegLengths, 0.75);
  assert.deepEqual(result.unavailable, []);
});

test("mirroring, complete label swaps and uniform image scaling preserve geometric values", () => {
  const ref = pose(), active = pose(true);
  const mirror = (f: PoseFrame) => ({ ...f, image: f.image.map(p => ({ ...p, x: 1 - p.x })) });
  const m = observeLungeGeometry(mirror(active), standingLungeReference(mirror(ref)), "image-left");
  close(m.ankleSeparationLegLengths, 1); close(m.rearKneeAboveToeLegLengths, 0.25); assert.equal(m.lead, "left");
  const swap = (f: PoseFrame) => {
    const image = f.image.slice();
    for (const j of ["Hip", "Knee", "Ankle", "FootIndex"] as const) {
      const l = idx("left", j), r = idx("right", j);
      [image[l], image[r]] = [image[r]!, image[l]!];
    }
    return { ...f, image };
  };
  const exchanged = observeLungeGeometry(swap(active), standingLungeReference(swap(ref)), "image-right");
  assert.equal(exchanged.lead, "right"); assert.equal(exchanged.rear, "left");
  close(exchanged.ankleSeparationLegLengths, 1); close(exchanged.rearKneeAboveToeLegLengths, 0.25);
  const scale = (f: PoseFrame) => ({ ...f, image: f.image.map(p => ({ ...p, x: 0.2 + 0.5 * p.x, y: 0.2 + 0.5 * p.y })) });
  const scaled = observeLungeGeometry(scale(active), standingLungeReference(scale(ref)), "image-right");
  close(scaled.ankleSeparationLegLengths, 1); close(scaled.rearKneeAboveToeLegLengths, 0.25);
});

test("feet together remains an observed spacing but never guesses the rear knee", () => {
  const a = pose(true); a.image[LM.leftAnkle] = point(0.4, 0.7);
  const o = observeLungeGeometry(a, normal(), "image-right");
  close(o.ankleSeparationLegLengths, 0); assert.equal(o.lead, null); assert.equal(o.rearKneeAboveToeLegLengths, null);
  assert.deepEqual(o.unavailable, ["lead-direction-unresolved"]);
});

test("rear knee or toe unavailable does not invent a clearance; spacing is independent", () => {
  for (const change of [
    (f: PoseFrame) => { f.image[LM.rightKnee]!.visibility = 0.4; },
    (f: PoseFrame) => { f.image[LM.rightFootIndex]!.presence = 0.2; },
    (f: PoseFrame) => { f.image[LM.rightKnee]!.x = -0.01; },
    (f: PoseFrame) => { f.image[LM.rightFootIndex]!.y = NaN; },
    (f: PoseFrame) => { f.suspect = [LM.rightKnee]; },
    (f: PoseFrame) => { f.unsmoothed = { image: f.image.map(p => ({ ...p })), world: f.world }; f.unsmoothed.image[LM.rightKnee]!.visibility = 0; },
  ]) {
    const f = pose(true); change(f);
    const r = observeLungeGeometry(f, normal(), "image-right");
    close(r.ankleSeparationLegLengths, 1);
    assert.equal(r.rearKneeAboveToeLegLengths, null); assert.deepEqual(r.unavailable, ["rear-knee-or-toe-not-observed"]);
  }
});

test("missing ankle, reacquired frame, poor reference and changed aspect fail closed", () => {
  for (const change of [
    (f: PoseFrame) => { f.image[LM.leftAnkle]!.visibility = undefined; },
    (f: PoseFrame) => { f.image[LM.rightAnkle]!.y = 1.03; },
    (f: PoseFrame) => { f.reacquired = true; },
  ]) {
    const f = pose(true); change(f);
    const r = observeLungeGeometry(f, normal(), "image-right");
    assert.equal(r.ankleSeparationLegLengths, null); assert.equal(r.rearKneeAboveToeLegLengths, null);
  }
  const ref = pose(); ref.image[LM.leftHip]!.visibility = 0;
  assert.equal(standingLungeReference(ref), null);
  assert.equal(observeLungeGeometry(pose(true, 1), normal(), "image-right").ankleSeparationLegLengths, null);
  assert.equal(observeLungeGeometry(pose(true), null, "image-right").ankleSeparationLegLengths, null);
});

function pack(f: PoseFrame) {
  return [f.t, f.aspect, ...f.image.flatMap(p => [p.x, p.y, p.z, p.visibility!, p.presence ?? -1]),
    ...f.world.flatMap(p => [p.x, p.y, p.z, p.visibility!])];
}
const annotations = { fixedUprightSideOnCamera: true, standingFrame: 0,
  samples: [{ frame: 1, facing: "image-right" }, { frame: 2, facing: "image-right" }, { frame: 3, facing: "image-right" }] };
const recording = () => {
  const a = pose(true), b = pose(true); b.t = 300;
  return { format: "kynex-diag-pf/1", frames: [pack(pose()), pack(a), [200], pack(b)], extra: { 3: [pack(b)] } };
};

test("existing packed format: sample timestamps, no pose, ambiguous person, and null reference", () => {
  const r = measureLungeRecording(recording(), annotations);
  assert.ok(r.referenceAvailable); assert.deepEqual(r.observations.map(o => o.tMs), [100, 200, 300]);
  close(r.observations[0]!.ankleSeparationLegLengths, 1);
  assert.deepEqual(r.observations[1]!.unavailable, ["no-pose"]);
  assert.deepEqual(r.observations[2]!.unavailable, ["multiple-people"]);
  const noReference = recording(); noReference.frames[0] = [0];
  const n = measureLungeRecording(noReference, annotations);
  assert.equal(n.referenceAvailable, false); assert.equal(n.observations[0]!.ankleSeparationLegLengths, null);
});

test("malformed inputs or an unconfirmed camera view are rejected", () => {
  for (const a of [
    { ...annotations, fixedUprightSideOnCamera: false },
    { ...annotations, standingFrame: -1 },
    { ...annotations, samples: [{ frame: 1, facing: "front" }] },
    { ...annotations, samples: [{ frame: 1, facing: "image-left" }, { frame: 1, facing: "image-right" }] },
    { ...annotations, samples: [{ frame: 0, facing: "image-left" }] },
  ]) assert.throws(() => measureLungeRecording(recording(), a));
  const malformed = recording(); malformed.frames[1] = [100, 2, 0];
  assert.throws(() => measureLungeRecording(malformed, annotations));
  const time = recording(); time.frames[2] = [100];
  assert.throws(() => measureLungeRecording(time, annotations));
});
