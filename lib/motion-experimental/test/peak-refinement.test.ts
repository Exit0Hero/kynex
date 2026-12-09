/**
 * Rep peak refinement (TrackerOptions.peakRefinement). Measured weakness it addresses (bench/filters/RESULTS.md,
 * SYNTHETIC): the causal measurement smoother flattens rep peaks, so 9.4% of full reps were scored partial (21% of fast
 * reps). Refinement re-estimates the peak from the rep's unsmoothed metric after the rep closes.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { ExerciseTracker, PoseSmoother, getExercise, localQuadratic } from "../src/index.ts";
import { makeFrame } from "./synthetic.ts";

test("local quadratic fit: exact on a parabola, zero phase, unevenly timed samples", () => {
  const s = [0, 31, 70, 98, 135, 166, 204, 230, 268, 300].map((t) => ({ t, v: 100 - 0.001 * (t - 150) ** 2 }));
  const out = localQuadratic(s, 150); // >= 5 samples in every window, so every fit is quadratic
  out.forEach((v, i) => assert.ok(Math.abs(v - s[i]!.v) < 1e-6));
});

function squats(flexPeak: number, repMs: number, fps: number, refine: boolean) {
  const def = getExercise("squat")!;
  const tr = new ExerciseTracker(def, refine ? { peakRefinement: true } : {});
  const sm = new PoseSmoother(refine ? { keepUnsmoothed: true } : {});
  const events: { type: string; start: number; end: number; peak: number; method?: string }[] = [];
  const starts = [1500, 1500 + repMs + 800, 1500 + 2 * (repMs + 800)];
  for (let t = 0; t <= starts[2]! + repMs + 1000; t += 1000 / fps) {
    const q = starts.find((s) => t >= s && t <= s + repMs);
    const flex = q === undefined ? 0 : flexPeak * (0.5 - 0.5 * Math.cos((2 * Math.PI * (t - q)) / repMs));
    for (const e of tr.update(sm.apply(makeFrame(t, { kneeFlex: flex }))))
      if (e.type === "rep" || e.type === "partial") events.push({ type: e.type, start: e.rep.startMs, end: e.rep.endMs, peak: e.rep.peak, method: e.rep.peakMethod });
  }
  return events;
}

test("near-full fast squats: scored partial by the smoothed peak, full with refinement; counting unchanged", () => {
  // 72 deg of flexion = interior knee 108 deg = progress 0.88 (full needs 0.85); 1.7 s reps at 30 fps.
  const off = squats(72, 1700, 30, false);
  const on = squats(72, 1700, 30, true);
  assert.equal(off.length, 3);
  assert.equal(on.length, 3);
  assert.deepEqual(off.map((e) => [e.start, e.end]), on.map((e) => [e.start, e.end]), "same reps, same times");
  assert.ok(off.every((e) => e.type === "partial"), `control: ${off.map((e) => e.type)}`);
  assert.ok(on.every((e) => e.type === "rep"), `refined: ${on.map((e) => e.type)}`);
  for (const e of on) {
    assert.equal(e.method, "refined");
    assert.ok(Math.abs(e.peak - 108) < 1, `refined peak ${e.peak} vs true 108`);
  }
});

test("genuinely partial squats stay partial with refinement", () => {
  const on = squats(52, 2500, 30, true); // interior 128 deg, progress 0.59
  assert.equal(on.length, 3);
  assert.ok(on.every((e) => e.type === "partial"));
});

test("refinement needs unsmoothed landmarks: without them nothing changes", () => {
  const def = getExercise("squat")!;
  const tr = new ExerciseTracker(def, { peakRefinement: true });
  const sm = new PoseSmoother(); // keepUnsmoothed off
  const reps: unknown[] = [];
  for (let t = 0; t <= 6000; t += 33.3) {
    const flex = t >= 1500 && t <= 3200 ? 72 * (0.5 - 0.5 * Math.cos((2 * Math.PI * (t - 1500)) / 1700)) : 0;
    for (const e of tr.update(sm.apply(makeFrame(t, { kneeFlex: flex })))) if (e.type === "rep" || e.type === "partial") reps.push(e.rep);
  }
  assert.equal(reps.length, 1);
  assert.equal((reps[0] as { peakMethod?: string }).peakMethod, undefined);
});

test("unsmoothed landmarks carry the same hidden-joint gate as the smoothed ones", () => {
  const sm = new PoseSmoother({ keepUnsmoothed: true });
  const f = makeFrame(0, {});
  f.image[25] = { ...f.image[25]!, visibility: 0.1 };
  const out = sm.apply(f);
  assert.equal(out.image[25]!.visibility, 0);
  assert.equal(out.unsmoothed!.image[25]!.visibility, 0);
  assert.equal(out.unsmoothed!.world[25]!.visibility, 0);
  assert.equal(out.unsmoothed!.image[0]!.x, f.image[0]!.x);
});
