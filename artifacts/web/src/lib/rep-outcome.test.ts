/** R3 clarified (12 Dec 2026): four outcomes, reasons only from recorded facts. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { outcomeSummary, outcomeText, repOutcome } from "./rep-outcome.ts";

const glute = { holdMs: 1500, formBlocksCount: false };
test("counted = the engine's full flag, whatever else", () => assert.equal(repOutcome({ full: true, reached: true, heldMs: 0, faults: ["x"] }, glute).outcome, "counted"));
test("glute bridge at full height held 0.6 s: reached, not counted, hold too short", () =>
  assert.deepEqual(repOutcome({ full: false, reached: true, heldMs: 600, faults: [] }, glute), { outcome: "reached-not-counted", reasons: ["hold-too-short"] }));
test("original engine form fault at the target: reached, not counted, form", () =>
  assert.deepEqual(repOutcome({ full: false, reached: true, heldMs: 0, faults: ["knee-valgus"] }, { holdMs: 0, formBlocksCount: true }), { outcome: "reached-not-counted", reasons: ["form"] }));
test("experimental engine: a fault is not offered as the reason (faults do not stop counting there)", () =>
  assert.deepEqual(repOutcome({ full: false, reached: true, heldMs: 2000, faults: ["x"] }, glute).reasons, ["not-recorded"]));
test("below the tolerance: target not reached", () => assert.equal(repOutcome({ full: false, reached: false, heldMs: 2000, faults: [] }, glute).outcome, "not-reached"));
test("old records without the engine comparison are unverified, not guessed", () => assert.equal(repOutcome({ full: false, heldMs: 0, faults: [] }, {}).outcome, "unverified"));
test("summary and text, with unconfirmed movements as unverified", () => {
  const s = outcomeSummary([{ full: true, reached: true, heldMs: 2000, faults: [] }, { full: false, reached: true, heldMs: 500, faults: [] }, { full: false, reached: false, heldMs: 0, faults: [] }], glute, 2);
  assert.equal(outcomeText(s), "1 counted · 1 reached the target but not counted (hold too short 1) · 1 target not reached · 2 unverified");
});
