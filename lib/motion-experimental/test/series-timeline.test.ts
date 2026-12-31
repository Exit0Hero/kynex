/**
 * Sprint 3 Day 6 (criteria bench/results/2026-12-31-sprint3-day6/CRITERIA.md), row S3-10: the measurement series and
 * the session timeline. UNIT, on synthetic poses (test/synthetic.ts).
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { BaselineSession, type PrescribedLimits } from "../src/assessment/index.ts";
import { getExercise } from "../src/exercises/index.ts";
import type { MeasureSample } from "../src/measurement/episodes.ts";
import {
  decodeSeries, encodeSeries, NOT_MEASURED, SERIES_FLAG, SERIES_HEADER_BYTES, SeriesRecorder, type SeriesChannel, type SeriesFrame,
} from "../src/measurement/series.ts";
import { TIMELINE_KINDS, TimelineRecorder, type TimelineEvent } from "../src/measurement/timeline.ts";
import type { Side } from "../src/landmarks.ts";
import { ExerciseTracker } from "../src/tracker.ts";
import type { PoseFrame } from "../src/types.ts";
import { makeFrame, run } from "./synthetic.ts";

const abduction = getExercise("shoulder-abduction")!;
const squat = getExercise("squat")!;
const DT = 1000 / 30;
const CH: SeriesChannel[] = [{ name: "shoulder-abduction", side: "left", unit: "deg" }, { name: "shoulder-abduction", side: "right", unit: "deg" }];
const fr = (t: number, a: number | null, b: number | null, flags = [0, 0]): SeriesFrame => ({ t, values: [a, b], confidence: [0.9, 0.5], flags });

test("S3-10a edge values round-trip exactly to 0.1; out-of-range values are refused, never clipped", () => {
  const vals = [-3276.7, -0.05, 0, 0.04, 12.34, 3276.7, 179.95, -45.25];
  const frames = vals.map((v, i) => fr(i * 33, v, -v));
  const back = decodeSeries(encodeSeries(CH, frames));
  back.forEach((f, i) => {
    assert.equal(f.t, frames[i]!.t);
    for (let c = 0; c < 2; c++) assert.ok(Math.abs(f.values[c]! - frames[i]!.values[c]!) <= 0.05 + 1e-9, `${frames[i]!.values[c]} -> ${f.values[c]}`);
  });
  for (const bad of [3276.8, -3276.8, 5000, Number.NaN, Number.POSITIVE_INFINITY]) assert.throws(() => encodeSeries(CH, [fr(0, bad, 0)]), RangeError, String(bad));
  assert.throws(() => encodeSeries(CH, [fr(10, 1, 1), fr(5, 1, 1)]), /backwards/);
  assert.throws(() => encodeSeries(CH, [fr(-1, 1, 1)]), RangeError);
});

test("S3-10b missing is not zero: null -> marker -> null; a real 0 stays 0; null positions survive", () => {
  const enc = encodeSeries(CH, [fr(0, null, 0), fr(33, 0, null), fr(66, null, null)]);
  const dv = new DataView(enc.data.buffer);
  assert.equal(dv.getInt16(SERIES_HEADER_BYTES + 4, true), NOT_MEASURED);
  assert.equal(dv.getInt16(SERIES_HEADER_BYTES + 8, true), 0);
  const back = decodeSeries(enc);
  assert.deepEqual(back.map((f) => f.values), [[null, 0], [0, null], [null, null]]);
});

test("S3-10e the interpolated flag is refused on encoding and on decoding", () => {
  assert.throws(() => encodeSeries(CH, [fr(0, 1, 1, [SERIES_FLAG.interpolated, 0])]), /interpolated/);
  const enc = encodeSeries(CH, [fr(0, 1, 1, [SERIES_FLAG.identityDoubt | SERIES_FLAG.lowVisibility, SERIES_FLAG.occluded])]);
  assert.deepEqual(decodeSeries(enc)[0]!.flags, [9, 2]);
  enc.data[SERIES_HEADER_BYTES + 4 + 3] = SERIES_FLAG.interpolated;
  assert.throws(() => decodeSeries(enc), /interpolated/);
});

test("S3-10a/b a synthetic session's measurement stream round-trips (values to 0.1, times to 1 ms, the same not-measured frames)", () => {
  for (const hide of [false, true]) {
    const samples: { side: Side; s: MeasureSample }[] = [];
    const rec = new SeriesRecorder(CH, 0);
    const tr = new ExerciseTracker(abduction, { measurementEpisodes: true, onMeasureSample: (side, s) => { samples.push({ side, s: { ...s } }); rec.push(side, s); } });
    const arm = (t: number) => (t % 4000 < 2000 && t > 2000 ? 140 * Math.sin((Math.PI * (t % 4000)) / 2000) : 0);
    for (const f0 of run(20_000, (t) => ({ abdL: arm(t), abdR: arm(t + 2000) }))) {
      const f: PoseFrame = hide && f0.t > 9000 && f0.t < 11_000 ? { ...f0, image: f0.image.map((p) => ({ ...p, visibility: 0 })) } : f0;
      tr.update(f);
    }
    const back = decodeSeries(rec.encode());
    assert.ok(samples.length > 1000);
    let nulls = 0;
    for (const { side, s } of samples) {
      const c = side === "left" ? 0 : 1;
      const f = back.find((x) => x.t === Math.round(s.t))!;
      assert.ok(f, `frame at ${s.t}`);
      if (s.v === null || s.reason) { assert.equal(f.values[c], null); nulls++; }
      else assert.ok(Math.abs(f.values[c]! - s.v) <= 0.05 + 1e-9, `${s.v} -> ${f.values[c]}`);
      assert.ok(Math.abs(f.t - s.t) <= 0.5);
    }
    if (hide) assert.ok(nulls > 0, "the hidden frames are stored as not measured");
    if (hide) assert.ok(back.some((f) => f.flags.some((x) => x & SERIES_FLAG.occluded) || f.flags.some((x) => x & SERIES_FLAG.lowVisibility)));
    assert.ok(back.every((f) => f.flags.every((x) => (x & SERIES_FLAG.interpolated) === 0)));
  }
});

test("S3-10d size: one minute at 30 fps with 2 channels is at most 30 KB", () => {
  const frames: SeriesFrame[] = [];
  for (let k = 0; k < 30 * 60; k++) frames.push(fr(Math.round(k * DT), 90 + Math.sin(k / 10) * 40, k % 7 === 0 ? null : 30));
  const enc = encodeSeries(CH, frames);
  assert.ok(enc.data.byteLength <= 30 * 1024, `${enc.data.byteLength} bytes`);
  assert.equal(enc.data.byteLength, SERIES_HEADER_BYTES + 1800 * 12);
});

const limits: PrescribedLimits = { versionId: "lim-v1", metric: "t", unit: "deg", side: "both", workingMin: null, workingMax: null, safetyMax: 120 };

/** Baseline-controller session: setup, calibration, ready, transition, pain, reps and phases, safety, rest, end. */
async function controllerTimeline(): Promise<TimelineEvent[]> {
  const s = new BaselineSession(abduction, { limits, engineVersion: "t" });
  let t = 0;
  s.cameraQuality(t, { ok: true });
  const feed = (p: Parameters<typeof makeFrame>[1]) => { s.frame(makeFrame(t, p)); t += DT; };
  while (s.step === "neutral") feed({});
  s.painBefore(t, 2);
  for (const e = t + 1500; t < e;) feed({});
  for (let k = 0; k < 4; k++) {
    const st = t;
    while (t < st + 2000) { const v = 150 * (0.5 - 0.5 * Math.cos((2 * Math.PI * (t - st)) / 2000)); feed(k % 2 ? { abdR: v } : { abdL: v }); }
    for (const e = t + 1500; t < e;) feed({});
  }
  s.finishMovements(t);
  s.painAfter(t, 2);
  await s.makeBaseline("2026-12-31T00:00:00Z");
  return s.timeline();
}

/** Tracker with placement, a hidden stretch, a doubted frame and a re-acquisition, recorded directly. */
function trackerTimeline(): TimelineEvent[] {
  const tr = new ExerciseTracker(squat, { placement: true });
  const tl = new TimelineRecorder(0);
  const knee = (t: number) => (t > 4000 && t % 3000 < 1800 ? 85 * Math.sin((Math.PI * (t % 3000)) / 1800) : 0);
  let reacq = false;
  let last = 0;
  for (const f0 of run(24_000, (t) => ({ kneeFlex: knee(t) }))) {
    let f: PoseFrame = f0;
    if (f.t > 12_000 && f.t < 13_500) f = { ...f, image: f.image.map((p) => ({ ...p, visibility: 0 })), world: f.world.map((p) => ({ ...p, visibility: 0 })) };
    if (f.t > 15_000 && f.t < 15_200) f = { ...f, identityDoubt: true };
    if (!reacq && f.t > 17_000) { reacq = true; f = { ...f, reacquired: true }; }
    const ev = tr.update(f);
    tl.frame(f, tr.snapshot(), ev);
    last = f.t;
  }
  return tl.finish(last);
}

test("S3-10c every timeline kind is produced in synthetic sessions, in time order on the exercise clock", async () => {
  const a = await controllerTimeline(), b = trackerTimeline();
  for (const tl of [a, b]) {
    for (let i = 1; i < tl.length; i++) assert.ok(tl[i]!.t >= tl[i - 1]!.t, `order at ${i}`);
    assert.equal(tl[0]!.kind, "exercise-start");
    assert.equal(tl[0]!.t, 0);
    assert.equal(tl.at(-1)!.kind, "exercise-end");
    assert.ok(tl.every((e) => Number.isInteger(e.t) && e.t >= 0));
  }
  const seen = new Set([...a, ...b].map((e) => e.kind));
  const missing = TIMELINE_KINDS.filter((k) => !seen.has(k));
  assert.deepEqual(missing, [], `missing kinds: ${missing.join(", ")}`);
  assert.equal(TIMELINE_KINDS.length, 19);
  // Each rep's phases sit between its start and end.
  for (const tl of [a, b]) for (const s of tl.filter((e) => e.kind === "rep-start")) {
    const own = tl.filter((e) => e.ref === s.ref);
    const end = own.find((e) => e.kind === "rep-end")!;
    for (const p of own.filter((e) => e.kind.startsWith("phase-"))) assert.ok(p.t >= s.t && p.t <= end.t, `${p.kind} of ${s.ref}`);
  }
});
