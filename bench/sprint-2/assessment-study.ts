/**
 * Sprint 2 Day 6 study (criteria bench/results/2026-12-30-sprint2-day6/CRITERIA.md, D6-2 and D6-3). SIMULATED.
 * The synthetic suite (squat and shoulder abduction, all perturbation sets, 3 speeds, 15 and 30 fps, seeds 101-108)
 * through the patient pipeline (experimental-refined), then the assessment engine's trials and summaries, compared with
 * the generator's known peak values and sides. Shoulder abduction is run both alternating and one-sided (left).
 *
 *   node bench/sprint-2/assessment-study.ts
 */
import { PoseSmoother } from "../../lib/motion-experimental/src/filters.ts";
import { summarise, trialsFrom } from "../../lib/motion-experimental/src/assessment/index.ts";
import type { RepRecord } from "../../lib/motion-experimental/src/tracker.ts";
import { generate, PERTURBATIONS, type ScenarioSpec, type Speed } from "../src/synthetic.ts";
import { runPipeline } from "../src/pipeline.ts";
import { matchReps } from "../src/score.ts";

const q = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))]! : NaN; };
const runs: { exercise: ScenarioSpec["exercise"]; sides?: "left" }[] = [{ exercise: "squat" }, { exercise: "shoulder-abduction" }, { exercise: "shoulder-abduction", sides: "left" }];
const err: number[] = [], errBy: Record<string, number[]> = {}, errRun: Record<string, number[]> = {};
let trials = 0, rangeMismatch = 0, trialSideErr = 0, trialSideN = 0, summaryWrongSide = 0, summaries = 0, sequences = 0, noStart = 0;
for (const { exercise, sides } of runs)
  for (const perturb of Object.keys(PERTURBATIONS))
    for (const speed of ["slow", "normal", "fast"] as Speed[])
      for (const fps of [15, 30])
        for (let seed = 101; seed <= 108; seed++) {
          sequences++;
          const seq = generate({ exercise, fps, speed, seed, perturb: PERTURBATIONS[perturb], ...(sides ? { sides } : {}) });
          const out = runPipeline(exercise, seq.frames, { filter: new PoseSmoother({ keepUnsmoothed: true }), peakRefinement: true });
          const recs = out.events.flatMap((e) => (e.type === "rep" || e.type === "partial" ? [e.rep as RepRecord] : []));
          const ts = trialsFrom(recs, null);
          trials += ts.length;
          for (const t of ts) { if (t.start === null) noStart++; else if (t.activeRange !== Math.abs(t.peak - t.start)) rangeMismatch++; }
          const { pairs } = matchReps(recs as never, seq.labels.reps);
          for (const [p, l] of pairs) {
            if (l.kind === "none") continue;
            if (typeof l.peakValue === "number") { const e = Math.abs((p as unknown as RepRecord).peak - l.peakValue); err.push(e); (errBy[`${exercise}${sides ? "-left" : ""} ${perturb}`] ??= []).push(e); (errRun[`${exercise}${sides ? "-left" : ""} ${fps}fps`] ??= []).push(e); }
            if (l.side !== null) { trialSideN++; if ((p as unknown as RepRecord).side !== l.side) trialSideErr++; }
          }
          const ex = exercise === "squat" ? "squat" : "shoulder-abduction";
          for (const s of summarise(ex, "deg", ts, null)) {
            summaries++;
            if (exercise === "squat" ? s.side !== null : sides === "left" ? s.side !== "left" : s.side === null) summaryWrongSide++;
          }
        }
const lines = [
  `sequences ${sequences}, trials ${trials} (no start value: ${noStart})`,
  `D6-2 peak error vs generator truth: n ${err.length}, median ${q(err, 0.5).toFixed(2)} deg, p95 ${q(err, 0.95).toFixed(2)} deg (frozen envelope 1.7 / 7.5)`,
  `D6-2 active range != |peak - start| as recorded: ${rangeMismatch}`,
  `D6-3 trial side errors: ${trialSideErr} of ${trialSideN}; summaries on a wrong or missing side: ${summaryWrongSide} of ${summaries}`,
  "", "by run and frame rate (median / p95 deg, n):",
  ...Object.keys(errRun).sort().map((k) => `  ${k}: ${q(errRun[k]!, 0.5).toFixed(2)} / ${q(errRun[k]!, 0.95).toFixed(2)} (${errRun[k]!.length})`),
  "", "by exercise and perturbation (median / p95 deg, n):",
  ...Object.keys(errBy).sort().map((k) => `  ${k}: ${q(errBy[k]!, 0.5).toFixed(2)} / ${q(errBy[k]!, 0.95).toFixed(2)} (${errBy[k]!.length})`),
];
console.log(lines.join("\n"));
