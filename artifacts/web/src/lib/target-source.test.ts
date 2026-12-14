/** R5/R8/R11 display of the recorded target. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { targetSourceText } from "./target-source.ts";

test("R8: old results say the source is unknown", () => {
  assert.match(targetSourceText({ goal: 5, unit: "cm" }), /source unknown/);
});
test("R11/R2: engine, built-in source and tolerance are shown; never called clinician-set", () => {
  const s = targetSourceText({ goal: 3.5, unit: "cm", engine: "experimental", rangeLevel: "standard", rangeApplied: true, tolerance: 0.85, source: "engine-built-in" });
  assert.equal(s, "Target 3.5 cm: experimental engine's built-in value; counted as reached from 85 % of the movement. Not a clinician-set target.");
});
test("R5: a range level the engine did not apply is stated", () => {
  assert.match(targetSourceText({ goal: 5, unit: "cm", engine: "original", rangeLevel: "reduced", rangeApplied: false, tolerance: 0.85, source: "engine-built-in" }), /reduced range set but not applied/);
  assert.match(targetSourceText({ goal: 66, unit: "deg", engine: "experimental", rangeLevel: "reduced", rangeApplied: true, tolerance: 0.85, source: "engine-built-in" }), /reduced range applied/);
});
test("R6: a missing target states why", () => {
  assert.match(targetSourceText({ goal: null, unit: "", engine: "experimental", source: "engine-built-in", goalReason: "no target" }), /No movement target \(no target\)/);
});

import { chartTargetLabel } from "./target-source.ts";
test("R11: the progress chart names the source and engine, never just 'Target N'", () => {
  assert.equal(chartTargetLabel(3.5, "cm", { source: "engine-built-in", engine: "experimental", rangeLevel: "standard", rangeApplied: true, varies: false }), "Target 3.5 cm (experimental engine built-in)");
  assert.equal(chartTargetLabel(5, "cm", { source: null, engine: null, rangeLevel: null, rangeApplied: null, varies: false }), "Target 5 cm (source unknown)");
  assert.equal(chartTargetLabel(90, "deg", { source: "engine-built-in", engine: "original", rangeLevel: "reduced", rangeApplied: false, varies: true }), "Target 90° (original engine built-in, reduced range not applied; latest session, varied)");
});
