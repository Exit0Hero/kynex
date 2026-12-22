import assert from "node:assert/strict";
import { test } from "node:test";
import { generate, PERTURBATIONS } from "../src/synthetic.ts";
import { runPipeline } from "../src/pipeline.ts";
import { aggregate, estimateLag, matchReps, scoreSequence } from "../src/score.ts";
import { bootstrapCI, quantile, wilson } from "../src/stats.ts";
import { summariseDiag } from "../src/diag.ts";

test("generator is deterministic per seed and labels follow the exercise thresholds", () => {
  const a = generate({ exercise: "squat", fps: 30, speed: "normal", seed: 5, perturb: PERTURBATIONS.combined });
  const b = generate({ exercise: "squat", fps: 30, speed: "normal", seed: 5, perturb: PERTURBATIONS.combined });
  assert.deepEqual(a.frames.map((f) => f.t), b.frames.map((f) => f.t));
  assert.equal(a.frames[50]!.world[25]!.z, b.frames[50]!.world[25]!.z);
  for (const l of a.labels.reps) {
    const p = (168 - l.peakValue!) / 68;
    assert.equal(l.kind, p >= 0.85 ? "full" : p >= 0.5 ? "partial" : "none");
  }
});

test("frame times stay strictly increasing under jitter and drops", () => {
  const s = generate({ exercise: "squat", fps: 60, speed: "fast", seed: 3, perturb: PERTURBATIONS.irregular });
  for (let i = 1; i < s.frames.length; i++) assert.ok(s.frames[i]!.t > s.frames[i - 1]!.t);
});

test("clean slow squats: every counted label found, no false positives, exact classes (control)", () => {
  const scores = [1, 2, 3].map((seed) => {
    const s = generate({ exercise: "squat", fps: 30, speed: "slow", seed });
    return scoreSequence(runPipeline("squat", s.frames, { filter: null }), s.labels);
  });
  const a = aggregate(scores);
  assert.equal(a.precision, 1);
  assert.equal(a.recall, 1);
  assert.equal(a.fullAcc, 1);
  assert.equal(a.partialAcc, 1);
  assert.ok(a.peakAbsP95 < 1.5, `peak error ${a.peakAbsP95}`);
});

test("matching: a prediction on a 'none' label is a false positive; one prediction matches one label", () => {
  const labels = [
    { kind: "full" as const, startMs: 0, peakMs: 1000, endMs: 2000, side: null },
    { kind: "none" as const, startMs: 3000, peakMs: 4000, endMs: 5000, side: null },
  ];
  const pred = [{ startMs: 100, endMs: 1900, full: true, side: null, peak: 90 }, { startMs: 3200, endMs: 4800, full: false, side: null, peak: 150 }];
  const m = matchReps(pred, labels);
  assert.equal(m.pairs.length, 2);
  assert.equal(m.pairs[1]![1].kind, "none");
});

test("lag estimator recovers a known delay", () => {
  const truth = Array.from({ length: 300 }, (_, i) => ({ t: i * 10, v: 100 + 40 * Math.sin(i / 20) }));
  const delayed = truth.map((p) => ({ t: p.t, v: 100 + 40 * Math.sin((p.t - 80) / 200) }));
  assert.equal(estimateLag(delayed, truth), 80);
});

test("statistics helpers", () => {
  assert.equal(quantile([1, 2, 3, 4], 0.5), 2.5);
  const [lo, hi] = wilson(98, 100);
  assert.ok(lo > 0.92 && hi < 1);
  const [a, b] = bootstrapCI([1, 2, 3, 4, 5]);
  assert.ok(a >= 1 && b <= 5 && a < b);
});

test("diag summary: interruptions, capture-to-render only where capture times exist", () => {
  const frames = Array.from({ length: 40 }, (_, i) => ({ start: i * 33 + (i >= 20 ? 1000 : 0), drawn: i * 33 + 30 + (i >= 20 ? 1000 : 0), inferMs: 25, capture: i % 2 ? i * 33 - 20 : null, captureSource: i % 2 ? "captureTime" : null, pose: true }));
  const s = summariseDiag({ engine: "experimental", ua: "x", videoSize: [640, 480], frames, events: [{ t: 0, kind: "delegate", value: "GPU" }] });
  assert.equal(s.interruptions.count, 1);
  assert.equal(s.captureToRenderMs!.n, 20);
  assert.equal(s.backend, "GPU");
  assert.equal(s.resolution, "640x480");
});

test("receive timestamps and impossible samples cannot lower capture latency", () => {
  const base = { start: 100, drawn: 120, inferMs: 15, capture: 95, captureSource: "captureTime", pose: true };
  const frames = [{ ...base, captureSource: "receiveTime" }, { ...base, capture: 101 }, { ...base, capture: NaN }];
  const run = { engine: "experimental", ua: "test", videoSize: null, frames, events: [] };
  assert.equal(summariseDiag(run).captureToRenderMs, null);
  frames.push({ ...base, capture: 35 });
  assert.deepEqual(summariseDiag(run).captureToRenderMs, { median: 85, p95: 85, n: 1, source: "captureTime" });
});
