import assert from "node:assert/strict";
import { test } from "node:test";
import { ExerciseTracker, getExercise } from "../src/index.ts";
import { makeFrame } from "./synthetic.ts";
import type { PoseFrame } from "../src/types.ts";

const def = getExercise("squat")!;
const hideKnees = (f: PoseFrame): PoseFrame => {
  const mark = (pts: PoseFrame["image"]) => pts.map((p, i) => (i === 25 || i === 26 ? { ...p, visibility: 0 } : p));
  return { ...f, image: mark(f.image), world: mark(f.world), suspect: [25, 26] };
};
const reps = (tr: ExerciseTracker, f: PoseFrame) => tr.update(f).filter((e) => e.type === "rep" || e.type === "partial").length;

test("P4.7: a whole squat performed while the knees are guard-suspect is NOT counted (bridging measures nothing)", () => {
  for (const grace of [0, 1000, 5000]) {
    const tr = new ExerciseTracker(def, grace ? { suspectGraceMs: grace } : {});
    let n = 0, t = 0;
    for (; t < 3000; t += 33) n += reps(tr, makeFrame(t, { kneeFlex: 5 }));
    // 900 ms squat to 90 degrees, every frame with the knees hidden as suspect.
    for (let k = 0; t < 3900; t += 33, k++) n += reps(tr, hideKnees(makeFrame(t, { kneeFlex: 90 * Math.sin((Math.PI * k * 33) / 900) })));
    for (; t < 6000; t += 33) n += reps(tr, makeFrame(t, { kneeFlex: 5 }));
    assert.equal(n, 0, `grace ${grace}: no rep from unobserved movement`);
  }
});

test("P4.7: a rep whose middle is bridged counts only from observed frames (peak = observed maximum)", () => {
  const tr = new ExerciseTracker(def, { suspectGraceMs: 1000 });
  const evs: { peak: number }[] = [];
  let t = 0;
  for (; t < 3000; t += 33) tr.update(makeFrame(t, { kneeFlex: 5 }));
  const dur = 2400;
  for (let k = 0, s = t; t < s + dur; t += 33, k++) {
    const flex = 100 * Math.sin((Math.PI * (t - s)) / dur);
    const f = makeFrame(t, { kneeFlex: flex });
    const hidden = t - s > 900 && t - s < 1500; // true peak (100 deg at 1200 ms) is hidden
    for (const e of tr.update(hidden ? hideKnees(f) : f)) if (e.type === "rep" || e.type === "partial") evs.push(e.rep as never);
  }
  for (; t < 6000; t += 33) for (const e of tr.update(makeFrame(t, { kneeFlex: 5 }))) if (e.type === "rep" || e.type === "partial") evs.push(e.rep as never);
  assert.ok(evs.length <= 1);
  // The squat metric on the last observed frame before the gap vs on the hidden true peak.
  const m = (flex: number) => def.metric.compute(makeFrame(0, { kneeFlex: flex }), "left", { baseline: null })!;
  // Squat metric: lower = deeper. The deepest OBSERVED value is at the edges of the hidden stretch.
  const deepestObserved = Math.min(m(100 * Math.sin((Math.PI * 891) / dur)), m(100 * Math.sin((Math.PI * 1518) / dur)));
  assert.equal(evs.length, 1);
  assert.ok(Math.abs(evs[0]!.peak - deepestObserved) <= 1, `peak ${evs[0]!.peak} = deepest observed ${deepestObserved}`);
  assert.ok(evs[0]!.peak > m(100) + 2, `peak ${evs[0]!.peak} not the hidden true depth ${m(100)} (nothing invented)`);
});
