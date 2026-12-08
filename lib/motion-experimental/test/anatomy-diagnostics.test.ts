import assert from "node:assert/strict";
import { test } from "node:test";
import { buildAnatomicalFrame } from "../src/anatomy.ts";
import { diagnosticMarks } from "../src/anatomy-diagnostics.ts";

const left = { image: { x: 0.25, y: 0.5, visibility: 0.9, presence: 0.8 } };
const right = { image: { x: 0.75, y: 0.5, visibility: 0.8, presence: 0.9 } };
const frame = () => buildAnatomicalFrame(0, 4 / 3, "test", { leftHip: left, rightHip: right });

test("contain mapping mirrors x, preserves y and shows derived points separately", () => {
  const a = diagnosticMarks(frame(), 400, 400, 400, 200, false);
  const b = diagnosticMarks(frame(), 400, 400, 400, 200, true);
  assert.deepEqual(a.find(p => p.name === "leftHip"), { name: "leftHip", x: 100, y: 200, state: "model" });
  assert.equal(b.find(p => p.name === "leftHip")?.x, 300);
  assert.equal(a.find(p => p.name === "hipCenter")?.state, "derived");
  assert.equal(a.length, 3);
});
test("portrait video gets horizontal letterboxing", () => {
  assert.equal(diagnosticMarks(frame(), 400, 200, 200, 400, false).find(p => p.name === "leftHip")?.x, 175);
});
test("low, missing and native model scores are not treated as high-confidence visibility", () => {
  const a = buildAnatomicalFrame(0, 1, "test", { leftHip: { image: { ...left.image, presence: 0.1 } }, rightHip: { image: { x: 0.75, y: 0.5 } }, nose: { image: { x: 0.5, y: 0.1 }, detectorScore: 0.9 }, leftAnkle: { image: { x: -0.1, y: 0.9 } } });
  const marks = diagnosticMarks(a, 400, 400, 400, 400, false);
  assert.equal(marks.find(p => p.name === "leftHip")?.state, "low-score");
  assert.equal(marks.find(p => p.name === "rightHip")?.state, "unknown-score");
  assert.equal(marks.find(p => p.name === "hipCenter")?.state, "unknown-score");
  assert.equal(marks.find(p => p.name === "nose")?.state, "model");
  assert.ok(!marks.some(p => p.name === "leftAnkle"));
  assert.deepEqual(diagnosticMarks(a, 0, 400, 400, 400, false), []);
});
