import { test } from "node:test";
import assert from "node:assert/strict";
import { scoreSelection, type SourceFrame } from "../src/subject-score.ts";

const both: SourceFrame = { patient: [0.3, 0.5], others: [[0.7, 0.5]] };
test("a visible patient is an opportunity, a delivered bystander is never a success", () => {
  assert.deepEqual(scoreSelection(both, [0.7, 0.5], 1), { visible: true, who: "other" });
  assert.deepEqual(scoreSelection(both, null, 1), { visible: true, who: "-" });
  assert.equal(scoreSelection(both, [0.3, 0.5], 1).who, "patient");
});
test("a missing source pose and an occluded centre are distinct from a masked patient", () => {
  const missing = { ...both, patient: null };
  assert.deepEqual(scoreSelection(missing, [0.7, 0.5], 1), { visible: false, who: "unknown" });
  assert.equal(scoreSelection({ ...missing, absent: true }, [0.7, 0.5], 1).who, "absent");
  assert.deepEqual(scoreSelection({ ...both, covered: true }, [0.3, 0.5], 1), { visible: false, who: "unknown" });
});
test("pixel distances account for aspect and tied centres are unscored", () => {
  const tr: SourceFrame = { patient: [0.25, 0.5], others: [[0.5, 0.125]] };
  assert.equal(scoreSelection(tr, [0.5, 0.5], 2).who, "other");
  assert.equal(scoreSelection(tr, [0.5, 0.5], 1.5).who, "unknown");
});
