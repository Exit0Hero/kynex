/**
 * Sprint 2 Day 6, rule D6-8 (criteria bench/results/2026-12-30-sprint2-day6/CRITERIA.md). SIMULATED, offline.
 * H11: is a standing reference ever captured while the synthetic person is moving? Replays the 28 Dec gap sweep's
 * scenarios (exercises with a standing reference, 4 phases x 6 gap lengths x re-acquired or not, plus the no-gap
 * control) and checks every "baseline-ready" event against the generator's movement level over the capture window
 * (from the tracker's own capture start to the event). "Moving" = level above 0.02 (2 % of the movement) anywhere in that
 * window. A re-adopted earlier reference (switch reacquiredReference) is not a capture and is counted apart. Also reports
 * how far each fresh reference is from the true standing reference (baselineOf on a still frame at rest).
 *
 *   node bench/sprint-2/h11-reference.ts            (switches off)
 *   SWEEP_OPTS='{"reacquiredReference":true}' node bench/sprint-2/h11-reference.ts
 */
import { EXERCISES } from "../../lib/motion-experimental/src/exercises/index.ts";
import { videoMovedExercises } from "../../lib/motion-experimental/src/exercises/video-moved.ts";
import { PoseSmoother } from "../../lib/motion-experimental/src/filters.ts";
import { START_FOOT_ROOM } from "../../lib/motion-experimental/src/framing.ts";
import { ExerciseTracker, framingFor } from "../../lib/motion-experimental/src/tracker.ts";
import type { PoseFrame } from "../../lib/motion-experimental/src/types.ts";
import { makeFrame, type PoseParams } from "../../lib/motion-experimental/test/synthetic.ts";
import { MOVES } from "../camera/view-sensitivity.ts";

const FPS = 30, STILL = 3000, RISE = 1000, HOLD = 400, MOVE = 2 * RISE + HOLD, REST = 800, PERIOD = MOVE + REST, REPS = 6, WINDOW = 1500;
const LENGTHS = [100, 300, 600, 1000, 2000, 4000];
const PHASES = { rest: -REST / 2, rising: RISE / 2, peak: RISE + HOLD / 2, lowering: RISE + HOLD + RISE / 2 } as const;
const INACTIVE = new Set(videoMovedExercises.map((e) => e.id));
const repStart = (k: number) => STILL + k * PERIOD;
function level(t: number): number {
  for (let k = 0; k < REPS; k++) {
    const u = t - repStart(k);
    if (u < 0 || u > MOVE) continue;
    if (u < RISE) return 0.5 - 0.5 * Math.cos((Math.PI * u) / RISE);
    if (u < RISE + HOLD) return 1;
    return 0.5 + 0.5 * Math.cos((Math.PI * (u - RISE - HOLD)) / RISE);
  }
  return 0;
}
const pose = (move: PoseParams, a: number): PoseParams => Object.fromEntries(Object.entries(move).map(([k, v]) => [k, (v as number) * a]));
const lift = (f: PoseFrame): PoseFrame => ({ ...f, image: f.image.map((p) => ({ ...p, y: p.y - 0.08 })) });
const extra = process.env.SWEEP_OPTS ? JSON.parse(process.env.SWEEP_OPTS) : {};

let captures = 0, moving = 0, runs = 0, readopted = 0, offsetBad = 0;
const bad: string[] = [];
for (const d of EXERCISES) {
  if (!d.reps || INACTIVE.has(d.id) || !MOVES[d.id] || !d.metric.baselineOf) continue;
  const move = MOVES[d.id]![1];
  const scenarios: { name: string; gap: { start: number; len: number; reacquired: boolean } | null }[] = [{ name: "control", gap: null }];
  for (const [phase, off] of Object.entries(PHASES)) for (const len of LENGTHS) for (const reacquired of [false, true])
    scenarios.push({ name: `${phase} ${len}ms${reacquired ? " reacquired" : ""}`, gap: { start: repStart(2) + off, len, reacquired } });
  for (const { name, gap } of scenarios) {
    runs++;
    const sm = new PoseSmoother({ keepUnsmoothed: true } as never);
    const tr = new ExerciseTracker(d, { placement: true, resetCycleOnReacquisition: true, framing: framingFor(d), startFootRoom: START_FOOT_ROOM, peakRefinement: true, ...extra } as never);
    let marked = false;
    for (let t = 0; t <= repStart(REPS) + 1500; t += 1000 / FPS) {
      if (gap && t >= gap.start && t < gap.start + gap.len) { tr.miss(); continue; }
      let f = lift(makeFrame(t, pose(move, level(t))));
      if (gap && gap.reacquired && !marked && t >= gap.start + gap.len) { f = { ...f, reacquired: true }; marked = true; }
      const T = tr as unknown as { priorBaseline: Map<string, number> | null; baselineStart: number | null; baseline: Map<string, number> };
      const prior = T.priorBaseline ? new Map(T.priorBaseline) : null, from = T.baselineStart ?? t - WINDOW;
      for (const e of tr.update(sm.apply(f))) {
        if (e.type !== "baseline-ready") continue;
        if (prior && [...prior].every(([k, v]) => T.baseline.get(k) === v)) { readopted++; continue; }
        captures++;
        const restF = lift(makeFrame(0, {}));
        const off = Math.max(...[...T.baseline].map(([k, v]) => Math.abs(v - (d.metric.baselineOf!(restF, k as never) ?? v))));
        const tol = d.metric.unit === "cm" ? 3 : 8;
        if (off > tol) offsetBad++;
        let peak = 0;
        for (let u = from; u <= t; u += 1000 / FPS) if (!gap || u < gap.start || u >= gap.start + gap.len) peak = Math.max(peak, level(u));
        if (peak > 0.02) { moving++; bad.push(`${d.id} ${name}: captured at ${Math.round(t)} ms, movement level up to ${(peak * 100).toFixed(0)} % in the window, reference off by ${off.toFixed(1)} ${d.metric.unit}`); }
      }
    }
  }
}
console.log(`switches ${JSON.stringify(extra)}; exercises with a standing reference run ${runs / 49}; runs ${runs}; fresh references captured ${captures}; captured while moving ${moving}; off the true standing reference by more than the steadiness tolerance ${offsetBad}; earlier references re-adopted ${readopted}`);
for (const b of bad) console.log("  " + b);
