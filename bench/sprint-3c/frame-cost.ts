/**
 * Sprint 3C (criteria docs/sprint-3c/ACCEPTANCE-CRITERIA.md), row 3C-7. SIMULATED, laptop time only.
 * Added time per camera frame of the measurement stream with the 3C correction, episodes, series and timeline recorders.
 *   node bench/sprint-3c/frame-cost.ts
 */
import { PoseSmoother } from "../../lib/motion-experimental/src/filters.ts";
import { getExercise } from "../../lib/motion-experimental/src/exercises/index.ts";
import { SeriesRecorder } from "../../lib/motion-experimental/src/measurement/series.ts";
import { TimelineRecorder } from "../../lib/motion-experimental/src/measurement/timeline.ts";
import { ExerciseTracker } from "../../lib/motion-experimental/src/tracker.ts";
import type { PoseFrame } from "../../lib/motion-experimental/src/types.ts";
import { generate, PERTURBATIONS, type ScenarioSpec } from "../src/synthetic.ts";

const WARM = 5, REPEATS = 30, LIMIT = 0.5;
const med = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2; };
function pass(ex: string, frames: PoseFrame[], on: boolean): number {
  const series = new SeriesRecorder([{ name: ex, side: "left", unit: "deg" }, { name: ex, side: "right", unit: "deg" }], 0);
  const timeline = new TimelineRecorder(0);
  const tr = new ExerciseTracker(getExercise(ex)!, { peakRefinement: true, ...(on ? { measurementEpisodes: true, robustEpisodes: true, onMeasureSample: (side, s) => series.push(side, s) } : {}) });
  const t0 = performance.now();
  for (const f of frames) { const ev = tr.update(f); const snap = tr.snapshot(); if (on) timeline.frame(f, snap, ev); }
  return (performance.now() - t0) / frames.length;
}
const out = ["# 3C-7 added time per frame (laptop, SIMULATED frames)", "", "| Exercise | Frames | Off, median ms | On, median ms | Added, median ms | Added, worst repeat ms |", "|---|---|---|---|---|---|"];
let worst = -Infinity;
for (const ex of ["squat", "shoulder-abduction", "marching"] as ScenarioSpec["exercise"][]) {
  const filter = new PoseSmoother({ keepUnsmoothed: true });
  const frames = generate({ exercise: ex, fps: 30, speed: "normal", seed: 101, reps: 8, leadMs: 10000, perturb: PERTURBATIONS.combined }).frames.map((f) => filter.apply(f));
  const off: number[] = [], on: number[] = [], add: number[] = [];
  for (let k = 0; k < WARM + REPEATS; k++) {
    let a: number, b: number;
    if (k % 2) { b = pass(ex, frames, true); a = pass(ex, frames, false); } else { a = pass(ex, frames, false); b = pass(ex, frames, true); }
    if (k >= WARM) { off.push(a); on.push(b); add.push(b - a); }
  }
  worst = Math.max(worst, med(add));
  out.push(`| ${ex} | ${frames.length} | ${med(off).toFixed(4)} | ${med(on).toFixed(4)} | ${med(add).toFixed(4)} | ${Math.max(...add).toFixed(4)} |`);
}
out.push("", `Worst exercise, median added time: ${worst.toFixed(4)} ms per frame (limit ${LIMIT}) -> 3C-7 time ${worst <= LIMIT ? "PASS" : "FAIL"} on the laptop; phone time PENDING (PHYSICAL)`);
console.log(out.join("\n"));
