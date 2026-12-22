import assert from "node:assert/strict";
import { test } from "node:test";
import { scoreRecorded } from "../src/recorded-events.ts";
import type { SequenceLabels } from "../src/labels.ts";

const clip = { id: "a", exercise: "squat", split: "dev", placed: true, durationMs: 5000,
  predictions: [{ startMs: 500, endMs: 1500, full: true, side: null, peak: 90 }] };
const ref: SequenceLabels = { source: "human-annotator", stationary: [], exercise: "squat",
  reps: [{ kind: "full", startMs: 3000, peakMs: 3500, endMs: 4000, side: null }] };

test("equal totals at different times are a miss and a false positive", () => {
  const [r] = scoreRecorded([clip], { a: ref });
  assert.deepEqual([r!.tp, r!.fp, r!.fn], [0, 1, 1]);
});
test("negative attempts, refused recordings and class mistakes remain visible", () => {
  const [n] = scoreRecorded([clip], { a: { ...ref, reps: [] } });
  assert.ok(n!.negative && n!.fp === 1);
  const [r] = scoreRecorded([{ ...clip, placed: false, predictions: [] }], { a: ref });
  assert.ok(!r!.placed && r!.fn === 1);
  const [c] = scoreRecorded([clip], { a: { ...ref, reps: [
    { kind: "partial", startMs: 500, peakMs: 1000, endMs: 1500, side: null }] } });
  assert.ok(c!.tp === 1 && c!.wrongClass === 1);
});
test("missing clips, synthetic labels and invalid timestamps cannot silently pass", () => {
  assert.throws(() => scoreRecorded([clip], {}));
  assert.throws(() => scoreRecorded([clip], { a: { ...ref, source: "synthetic-generator" } }));
  assert.throws(() => scoreRecorded([{ ...clip, durationMs: 2000 }], { a: ref }));
});
