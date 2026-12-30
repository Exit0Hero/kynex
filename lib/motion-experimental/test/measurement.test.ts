/**
 * Sprint 3 Day 1 (criteria bench/results/2026-12-30-sprint3-day1/CRITERIA.md): the measurement stream and movement
 * episodes. Design rules D-1 to D-5 as unit tests: movements below the counting threshold are measured, counting is
 * unchanged, no value is invented, stillness and identity doubt give no measured episode.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { ExerciseTracker, type SessionResult } from "../src/tracker.ts";
import { getExercise } from "../src/exercises/index.ts";
import { EpisodeFinder } from "../src/measurement/episodes.ts";
import type { PoseFrame } from "../src/types.ts";
import { makeFrame, type PoseParams } from "./synthetic.ts";

const FPS = 30;
/** Rest 3 s, then n movements (1 s out, 1 s back, 2 s rest) to `peak` of `key`. */
function session(key: keyof PoseParams, peak: number, n: number, extra: PoseParams = {}): PoseFrame[] {
  const frames: PoseFrame[] = [];
  const total = 3000 + n * 4000 + 1000;
  for (let i = 0; i * (1000 / FPS) < total; i++) {
    const t = i * (1000 / FPS);
    let v = 0;
    const u = t - 3000;
    if (u >= 0 && u < n * 4000) {
      const k = u % 4000;
      v = k < 2000 ? peak * Math.sin((Math.PI * k) / 2000) : 0;
    }
    frames.push(makeFrame(t, { ...extra, [key]: v } as PoseParams));
  }
  return frames;
}

function run(id: string, frames: (PoseFrame | null)[], opts: Record<string, unknown> = {}): SessionResult {
  const tr = new ExerciseTracker(getExercise(id)!, opts);
  for (const f of frames) (f ? tr.update(f) : tr.miss());
  return tr.finish();
}
const measured = (r: SessionResult) => r.measurement!.episodes.filter((e) => e.status === "measured");
const strip = (r: SessionResult) => JSON.stringify({ ...r, measurement: undefined });

test("D-1: with the switch off there is no measurement field and every output is identical to switch on minus the field", () => {
  for (const [id, key, peak] of [["squat", "kneeFlex", 90], ["shoulder-abduction", "abdL", 140], ["squat", "kneeFlex", 30]] as const) {
    const frames = session(key, peak, 3);
    const off = run(id, frames), on = run(id, frames, { measurementEpisodes: true });
    assert.equal(off.measurement, undefined);
    assert.ok(on.measurement);
    assert.equal(strip(on), JSON.stringify({ ...off, measurement: undefined }), `${id} ${peak}`);
  }
});

test("priority: a 30 deg squat (below the 47 deg counting edge and the 37 deg small-movement edge) is measured as 3 episodes, none counted", () => {
  const r = run("squat", session("kneeFlex", 30, 3), { measurementEpisodes: true });
  assert.equal(r.reps.length, 0, "not counted");
  const eps = measured(r);
  assert.equal(eps.length, 3);
  for (const e of eps) {
    assert.equal(e.reachedCountingTarget, false);
    assert.ok(Math.abs(e.activeRange! - 30) < 6, `active range ${e.activeRange}`);
    assert.deepEqual(e.links, []);
  }
});

test("priority: an arm raise to 50 deg (below the 72 deg edge) is measured; the counted 140 deg raise is linked to its rep", () => {
  const small = run("shoulder-abduction", session("abdL", 50, 3), { measurementEpisodes: true });
  assert.equal(small.reps.length, 0);
  assert.equal(measured(small).length, 3);
  for (const e of measured(small)) assert.equal(e.side, "left");
  const big = run("shoulder-abduction", session("abdL", 140, 3), { measurementEpisodes: true });
  assert.equal(big.reps.filter((x) => x.full).length, 3);
  const eps = measured(big).filter((e) => e.side === "left");
  assert.equal(eps.length, 3);
  for (const e of eps) { assert.equal(e.reachedCountingTarget, true); assert.ok(e.links.includes("counted")); }
});

test("D-3: a still person gives no measured episode and a movement under the reliable size gives none either", () => {
  assert.equal(measured(run("squat", session("kneeFlex", 0, 3), { measurementEpisodes: true })).length, 0);
  assert.equal(measured(run("squat", session("kneeFlex", 3, 3), { measurementEpisodes: true })).length, 0);
});

test("D-4: frames without a measurement carry no value (never 0, never carried forward)", () => {
  const f = new EpisodeFinder("left", { direction: 1, minMs: 400, countRest: 0, countTarget: 100, countFull: 0.85 });
  for (let t = 0; t < 2000; t += 33) f.push({ t, v: 10 + Math.sin(t) * 0.1, reason: null, confidence: 0.9 });
  for (let t = 2000; t < 3000; t += 33) f.push({ t, v: null, reason: "not-visible", confidence: 0.2 });
  assert.equal(f.snapshot().length, 0);
  const r = run("squat", session("kneeFlex", 30, 1), { measurementEpisodes: true });
  assert.equal(r.measurement!.frames, r.measurement!.measured + Object.values(r.measurement!.notMeasured).reduce((a, b) => a + (b ?? 0), 0));
});

test("D-3: identity doubt during a movement gives no values; a frame gap longer than 300 ms interrupts it", () => {
  const frames = session("kneeFlex", 30, 1);
  const doubted = frames.map((f) => (f.t > 3600 && f.t < 3800 ? { ...f, identityDoubt: true } : f));
  const r = run("squat", doubted, { measurementEpisodes: true });
  assert.equal(measured(r).length, 0);
  assert.ok(r.measurement!.episodes.some((e) => e.reason === "interrupted: identity doubt"));
  const lost = frames.map((f) => (f.t > 3500 && f.t < 4000 ? null : f));
  const r2 = run("squat", lost, { measurementEpisodes: true });
  assert.equal(measured(r2).length, 0);
});

test("D-2: episodes do not depend on counting state, and counting does not depend on episodes", () => {
  const frames = session("kneeFlex", 30, 3);
  const a = run("squat", frames, { measurementEpisodes: true });
  const b = run("squat", frames, { measurementEpisodes: true, range: "reduced" });
  assert.deepEqual(measured(a).map((e) => [e.startMs, e.peakMs, e.peakValue]), measured(b).map((e) => [e.startMs, e.peakMs, e.peakValue]));
});
