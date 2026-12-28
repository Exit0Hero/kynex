/**
 * Assessment coverage (28 Dec 2026, criteria bench/results/2026-12-28-assessment-coverage/CRITERIA.md, rule C3):
 * SessionResult.coverage gives each frame-to-frame interval to the tracker status after the earlier frame, the part of
 * an interval beyond 200 ms to `untracked`, and counts tracking gaps and re-acquisitions. SIMULATED (test/synthetic.ts).
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { getExercise } from "../src/exercises/index.ts";
import { ExerciseTracker, type SessionResult, type TrackerOptions } from "../src/tracker.ts";
import type { PoseFrame } from "../src/types.ts";
import { run } from "./synthetic.ts";

const tri = (t: number, a: number) => (t >= a && t < a + 2000 ? 20 + 140 * (1 - Math.abs(t - a - 1000) / 1000) : 20);
const arm = (t: number) => Math.max(tri(t, 3000), tri(t, 9000), tri(t, 12500));

function go(edit: (f: PoseFrame) => PoseFrame | null, o: TrackerOptions = {}, turn = (_t: number) => 0): SessionResult {
  const tr = new ExerciseTracker(getExercise("shoulder-abduction")!, o);
  for (const f0 of run(15000, (t) => ({ abdL: arm(t), abdR: 20, turn: turn(t) }))) {
    const f = edit(f0);
    if (f) tr.update(f);
  }
  return tr.finish();
}
const total = (r: SessionResult) => Object.values(r.coverage!.ms).reduce((a, b) => a + b, 0);
const span = (r: SessionResult) => Math.round(r.endedAt) - Math.round(r.startedAt);

test("C3 buckets add up to the session span; ready and active time recorded; nothing lost", () => {
  const r = go((f) => f);
  assert.equal(total(r), span(r));
  assert.ok(r.coverage!.ms.active > 2000, `active ${r.coverage!.ms.active}`);
  assert.ok(r.coverage!.ms.ready > 2000, `ready ${r.coverage!.ms.ready}`);
  assert.equal(r.coverage!.ms.untracked, 0);
  assert.equal(r.coverage!.trackingGaps, 0);
  assert.equal(r.coverage!.reacquisitions, 0);
  assert.ok(r.coverage!.assessableShare > 0.9);
  assert.equal(r.reps.filter((x) => x.full).length, 3, "control: counting unchanged");
});

test("C3 placement time is recorded as placing", () => {
  const r = go((f) => f, { placement: true });
  assert.equal(total(r), span(r));
  assert.ok(r.coverage!.ms.placing > 0, `placing ${r.coverage!.ms.placing}`);
});

test("C3 hidden landmarks are recorded as not-visible", () => {
  const hide = (f: PoseFrame) => (f.t >= 5000 && f.t < 7500 ? { ...f, image: f.image.map((p) => ({ ...p, visibility: 0 })) } : f);
  const r = go(hide);
  assert.equal(total(r), span(r));
  assert.ok(r.coverage!.ms["not-visible"] > 1500, `not-visible ${r.coverage!.ms["not-visible"]}`);
  assert.ok(r.coverage!.assessableShare < 0.95);
});

test("C3 a turned body is recorded as wrong-view", () => {
  const r = go((f) => f, {}, (t) => (t >= 5000 && t < 8000 ? 80 : 0));
  assert.equal(total(r), span(r));
  assert.ok(r.coverage!.ms["wrong-view"] > 1500, `wrong-view ${r.coverage!.ms["wrong-view"]}`);
});

test("C3 a 2 s gap with no frames is untracked time and one tracking gap", () => {
  const r = go((f) => (f.t > 6000 && f.t < 8000 ? null : f));
  assert.equal(total(r), span(r));
  assert.equal(r.coverage!.trackingGaps, 1);
  assert.ok(r.coverage!.ms.untracked >= 1800 && r.coverage!.ms.untracked <= 1900, `untracked ${r.coverage!.ms.untracked}`);
});

test("C3 a re-acquired frame is counted", () => {
  let done = false;
  const r = go((f) => (!done && f.t >= 8000 ? ((done = true), { ...f, reacquired: true }) : f), { placement: true });
  assert.equal(total(r), span(r));
  assert.equal(r.coverage!.reacquisitions, 1);
});
