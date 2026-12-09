/**
 * Effect of the frame clock on timing consumers (SIMULATED). The camera captures at a steady 30 fps; the main thread
 * analyses each frame 15-70 ms later (the phone profile shows uneven update gaps, p95 47 ms). Stamping by inference start
 * (old) puts that processing jitter into every time the engine records; stamping by capture time (new) does not.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { ExerciseTracker, getExercise, PoseSmoother } from "@kynex/motion-experimental";
import { makeFrame } from "../../../../lib/motion-experimental/test/synthetic.ts";
import { FrameClock } from "./frame-clock.ts";

function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function run(useCapture: boolean, seed: number) {
  const def = getExercise("squat")!;
  const tr = new ExerciseTracker(def);
  const sm = new PoseSmoother();
  const clock = new FrameClock(useCapture);
  const r = rng(seed);
  const reps: { start: number; end: number }[] = [];
  const truth: { start: number; end: number }[] = [];
  // 6 squats of 2.6 s, 1 s apart, after 1.5 s standing.
  const plan = Array.from({ length: 6 }, (_, i) => 1500 + i * 3600);
  for (let k = 0; k * 33.333 < 1500 + 6 * 3600; k++) {
    const capture = 1000 + k * 33.333;
    const tt = capture - 1000;
    const q = plan.find((s) => tt >= s && tt <= s + 2600);
    const flex = q === undefined ? 0 : 90 * (0.5 - 0.5 * Math.cos((2 * Math.PI * (tt - q)) / 2600));
    const inferenceStart = capture + 15 + 55 * r();
    const st = clock.stamp({ captureTime: capture }, inferenceStart);
    const f = makeFrame(st.t, { kneeFlex: flex });
    for (const e of tr.update(sm.apply(f))) if (e.type === "rep" || e.type === "partial") reps.push({ start: e.rep.startMs, end: e.rep.endMs });
  }
  // Reference: the same pipeline on exact capture times with no processing delay.
  const ref = new ExerciseTracker(def), sm2 = new PoseSmoother();
  for (let k = 0; k * 33.333 < 1500 + 6 * 3600; k++) {
    const capture = 1000 + k * 33.333, tt = capture - 1000;
    const q = plan.find((s) => tt >= s && tt <= s + 2600);
    const flex = q === undefined ? 0 : 90 * (0.5 - 0.5 * Math.cos((2 * Math.PI * (tt - q)) / 2600));
    for (const e of ref.update(sm2.apply(makeFrame(capture, { kneeFlex: flex })))) if (e.type === "rep" || e.type === "partial") truth.push({ start: e.rep.startMs, end: e.rep.endMs });
  }
  return { reps, truth };
}

test("capture clock removes processing jitter from rep timing; inference clock does not", () => {
  const errOld: number[] = [], errNew: number[] = [], durOld: number[] = [], durNew: number[] = [];
  for (let seed = 1; seed <= 20; seed++) {
    const o = run(false, seed), n = run(true, seed);
    assert.equal(o.reps.length, 6);
    assert.equal(n.reps.length, 6);
    o.reps.forEach((x, i) => { errOld.push(Math.abs(x.start - o.truth[i]!.start)); durOld.push(Math.abs((x.end - x.start) - (o.truth[i]!.end - o.truth[i]!.start))); });
    n.reps.forEach((x, i) => { errNew.push(Math.abs(x.start - n.truth[i]!.start)); durNew.push(Math.abs((x.end - x.start) - (n.truth[i]!.end - n.truth[i]!.start))); });
  }
  const max = (a: number[]) => Math.max(...a), avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  console.log(`rep start error ms: inference clock mean ${avg(errOld).toFixed(1)} max ${max(errOld).toFixed(1)}; capture clock mean ${avg(errNew).toFixed(1)} max ${max(errNew).toFixed(1)}`);
  console.log(`rep duration error ms: inference clock mean ${avg(durOld).toFixed(1)} max ${max(durOld).toFixed(1)}; capture clock mean ${avg(durNew).toFixed(1)} max ${max(durNew).toFixed(1)}`);
  assert.ok(max(errNew) < 1, "capture clock: rep times equal the no-delay reference");
  assert.ok(max(durNew) < 1);
  assert.ok(avg(errOld) > 10, "control: the inference clock carries the processing delay");
});
