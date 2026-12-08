import assert from "node:assert/strict";
import { test } from "node:test";
import { buildAnatomicalFrame } from "../src/anatomy.ts";
import { scoreLabelledPose, scoreRepEvents, type LabelFrame, type RepLabel } from "../src/validation-score.ts";
const label: LabelFrame = { id: "f1", aspect: 2, bodyHeight: 0.5, points: { leftHip: { x: 0.25, y: 0.5 }, rightHip: { x: 0.75, y: 0.5 } } };
const pose = () => buildAnatomicalFrame(1, 2, "fixture", { leftHip: { image: { x: 0.275, y: 0.5 } } });
const event = (endMs: number, kind: RepLabel["kind"] = "full", side: RepLabel["side"] = "bilateral"): RepLabel => ({ endMs, kind, side });

test("pose error is aspect-corrected and normalized using independent reference; missing joints lower PCK", () => {
  const r = scoreLabelledPose([label], [{ id: "f1", frame: pose() }], 0.11);
  assert.equal(r.eligible, 2);
  assert.equal(r.available, 1);
  assert.equal(r.coverage, 0.5);
  assert.equal(r.pck, 0.5);
  assert.ok(Math.abs(r.medianError! - 0.1) < 1e-12);
});
test("missing exact frame is not replaced by a nearby or unlabelled frame", () => {
  const r = scoreLabelledPose([label], [{ id: "f2", frame: pose() }], 0.11);
  assert.equal(r.coverage, 0); assert.equal(r.pck, 0); assert.equal(r.medianError, null);
  assert.equal(scoreLabelledPose([], [], 0.1).pck, null);
});
test("duplicate IDs and mismatched geometry are rejected", () => {
  assert.throws(() => scoreLabelledPose([label, label], [], 0.1), RangeError);
  assert.throws(() => scoreLabelledPose([label], [{ id: "f1", frame: { ...pose(), aspect: 1 } }], 0.1), RangeError);
});
test("rep events match one-to-one; duplicates, wrong side, wrong completion count as errors", () => {
  const r = scoreRepEvents([event(1000), event(2000), event(3000, "partial", "left")], [event(980), event(1050), event(2100), event(3000, "full", "left"), event(3000, "partial", "right")], 120);
  assert.deepEqual([r.tp, r.fp, r.fn], [2, 3, 1]);
  assert.equal(r.precision, 0.4); assert.equal(r.recall, 2 / 3);
  assert.equal(r.medianTimingErrorMs, 60);
});
test("zero denominator is unknown and out-of-window rep is not matched", () => {
  assert.equal(scoreRepEvents([], [], 50).f1, null);
  const r = scoreRepEvents([event(1000)], [event(1100)], 50);
  assert.deepEqual([r.tp, r.fp, r.fn], [0, 1, 1]);
  assert.equal(r.f1, 0);
});
