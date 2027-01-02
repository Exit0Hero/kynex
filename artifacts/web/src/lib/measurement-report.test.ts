/**
 * Sprint 3 Day 4 (criteria bench/results/2026-12-31-sprint3-day4/CRITERIA.md), O-2 and O-3: the report data block of
 * measured movements. Built from the real experimental tracker on synthetic poses. SIMULATED.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { ExerciseTracker, getExercise } from "@kynex/motion-experimental";
import { trialsFromEpisodes } from "../../../../lib/motion-experimental/src/assessment/measure.ts";
import { makeFrame } from "../../../../lib/motion-experimental/test/synthetic.ts";
import { savedMeasurement } from "./measurement-report.ts";

const DT = 1000 / 30;
function raises(peak: number, n: number, turn = 0) {
  const frames = [];
  let t = 0;
  for (; t < 2500; t += DT) frames.push(makeFrame(t, { turn }));
  for (let k = 0; k < n; k++) {
    for (const t0 = t; t < t0 + 2400; t += DT) frames.push(makeFrame(t, { turn, abdL: (peak * (1 - Math.cos((2 * Math.PI * (t - t0)) / 2400))) / 2 }));
    for (const t1 = t; t < t1 + 1000; t += DT) frames.push(makeFrame(t, { turn }));
  }
  return frames;
}
const run = (on: boolean, turn = 0) => {
  const tr = new ExerciseTracker(getExercise("shoulder-abduction")!, on ? { measurementEpisodes: true } : {});
  for (const f of raises(60, 4, turn)) tr.update(f);
  return tr.finish();
};

test("O-2: switch off gives no report block (nothing new saved)", () => {
  assert.equal(savedMeasurement([{ r: run(false), goT: 0 }], (t) => t, () => 1), null);
});

test("O-2: switch on gives a SIMULATED, not-validated block with orientation, visibility, confidence and reliability", () => {
  const b = savedMeasurement([{ r: run(true), goT: 0 }], (t) => t - 100, () => 1)!;
  assert.equal(b.tier, "SIMULATED");
  assert.equal(b.clinicallyValidated, false);
  const measured = b.episodes.filter((e) => e.status === "measured");
  assert.ok(measured.length >= 4);
  for (const e of measured) {
    assert.equal(e.visibility, "fully-seen");
    assert.equal(e.reliable, true);
    assert.ok(e.turnAtPeak !== null && Math.abs(e.turnAtPeak) <= 5);
    assert.ok(e.confidence !== null && e.confidence > 0.9);
    assert.ok(Math.abs(e.activeRange! - 60) < 1, `${e.activeRange}`);
    assert.equal(e.reachedCountingTarget, false);
    assert.ok(Number.isInteger(e.startMs) && e.startMs >= 0);
  }
});

test("O-2: movements before the counting start are left out, like reps", () => {
  const r = run(true);
  const all = savedMeasurement([{ r, goT: 0 }], (t) => t, () => 1)!.episodes.length;
  const late = savedMeasurement([{ r, goT: 9000 }], (t) => t, () => 1)!.episodes.length;
  assert.ok(late < all && late > 0, `${late} of ${all}`);
});

test("O-3: filmed outside the view limit, every episode is saved as unreliable with its reason and none becomes a trial", () => {
  const r = run(true, 45);
  const b = savedMeasurement([{ r, goT: 0 }], (t) => t, () => 1)!;
  const measured = b.episodes.filter((e) => e.status === "measured");
  assert.ok(measured.length >= 1);
  assert.ok(measured.every((e) => !e.reliable && e.exclusions.some((x) => /view limit/.test(x))));
  assert.equal(trialsFromEpisodes(r.measurement!.episodes).trials.length, 0);
});
