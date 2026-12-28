// Environment matrix (Day 6, 28 Dec 2026; rules frozen in bench/results/2026-12-28-day6/CRITERIA.md). SYNTHETIC.
// Every rep-counted exercise the generator can move, at its intended view, 6 reps, patient setting; one factor varied
// at a time from the default (30 fps, scale 1, clean, 2.4 s movement). E1: never more than 6 full reps.
//   node bench/camera/environment-matrix.ts [--json out.json]
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { EXERCISES } from "../../lib/motion-experimental/src/exercises/index.ts";
import { videoMovedExercises } from "../../lib/motion-experimental/src/exercises/video-moved.ts";
import { PoseSmoother } from "../../lib/motion-experimental/src/filters.ts";
import { START_FOOT_ROOM } from "../../lib/motion-experimental/src/framing.ts";
import { ExerciseTracker, framingFor } from "../../lib/motion-experimental/src/tracker.ts";
import type { ExerciseDefinition, PoseFrame } from "../../lib/motion-experimental/src/types.ts";
import { makeFrame, type PoseParams } from "../../lib/motion-experimental/test/synthetic.ts";
import { MOVES } from "./view-sensitivity.ts";

const REPS = 6, STILL = 3000, REST = 800;
const INACTIVE = new Set(videoMovedExercises.map((e) => e.id));
export interface Cond { fps: number; scale: number; noise: number; vis: number; moveMs: number }
const DEFAULT: Cond = { fps: 30, scale: 1, noise: 0, vis: 0.99, moveMs: 2400 };
export const FACTORS: Record<string, Partial<Cond>[]> = {
  distance: [0.4, 0.6, 0.8, 1.0, 1.2].map((scale) => ({ scale })),
  "low light": [[0, 0.99], [0.004, 0.8], [0.008, 0.65], [0.015, 0.55]].map(([noise, vis]) => ({ noise, vis })),
  speed: [800, 1200, 2400, 4000, 6000].map((moveMs) => ({ moveMs })),
  "frame rate": [10, 15, 20, 24, 30, 60].map((fps) => ({ fps })),
};
export const label = (factor: string, c: Partial<Cond>) =>
  factor === "distance" ? `x${c.scale}` : factor === "low light" ? `noise ${c.noise} conf ${c.vis}` : factor === "speed" ? `${(c.moveMs! / 1000).toFixed(1)} s` : `${c.fps} fps`;

// Deterministic noise (seeded LCG + Box-Muller) so the matrix is reproducible.
function rng(seed: number) { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32); }

function runOne(d: ExerciseDefinition, move: PoseParams, c: Cond): number {
  const turn = d.view === "side" ? 90 : 0;
  const rise = (c.moveMs - 400) / 2, period = c.moveMs + REST;
  const level = (t: number) => {
    for (let k = 0; k < REPS; k++) {
      const u = t - STILL - k * period;
      if (u < 0 || u > c.moveMs) continue;
      if (u < rise) return 0.5 - 0.5 * Math.cos((Math.PI * u) / rise);
      if (u < rise + 400) return 1;
      return 0.5 + 0.5 * Math.cos((Math.PI * (u - rise - 400)) / rise);
    }
    return 0;
  };
  const r = rng(12345);
  const g = () => Math.sqrt(-2 * Math.log(Math.max(1e-12, r()))) * Math.cos(2 * Math.PI * r());
  const sm = new PoseSmoother({ keepUnsmoothed: true } as never);
  const tr = new ExerciseTracker(d, { placement: true, resetCycleOnReacquisition: true, framing: framingFor(d), startFootRoom: START_FOOT_ROOM, peakRefinement: true, ...(process.env.SWEEP_OPTS ? JSON.parse(process.env.SWEEP_OPTS) : {}) } as never);
  for (let t = 0; t <= STILL + REPS * period + 1500; t += 1000 / c.fps) {
    const o: PoseParams = { turn };
    for (const [k, v] of Object.entries(move)) (o as Record<string, number>)[k] = (v as number) * level(t);
    const f = makeFrame(t, o);
    // Lift the person as the other sweeps do, then scale about the picture centre (0.5, 0.5).
    const image = f.image.map((p) => ({ ...p, x: 0.5 + (p.x - 0.5) * c.scale + c.noise * g(), y: 0.5 + (p.y - 0.08 - 0.5) * c.scale + c.noise * g(), visibility: c.vis }));
    const world = f.world.map((p) => ({ ...p, x: p.x + c.noise * 2.4 * g(), y: p.y + c.noise * 2.4 * g(), visibility: c.vis }));
    tr.update(sm.apply({ ...f, image, world } as PoseFrame));
  }
  return tr.finish().reps.filter((x) => x.full).length;
}

export interface MatrixRow { exercise: string; factor: string; condition: string; counted: number }
export function matrix(): { exercises: string[]; rows: MatrixRow[] } {
  const rows: MatrixRow[] = [];
  const exercises: string[] = [];
  for (const d of EXERCISES) {
    if (!d.reps || INACTIVE.has(d.id) || !MOVES[d.id]) continue;
    const move = MOVES[d.id]![1];
    if (runOne(d, move, DEFAULT) !== REPS) continue;
    exercises.push(d.id);
    for (const [factor, list] of Object.entries(FACTORS)) for (const p of list) rows.push({ exercise: d.id, factor, condition: label(factor, p), counted: runOne(d, move, { ...DEFAULT, ...p }) });
  }
  return { exercises, rows };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { exercises, rows } = matrix();
  console.log(`exercises (control 6/6 at the default): ${exercises.join(", ")}`);
  console.log(`E1 failures (more than 6): ${rows.filter((r) => r.counted > REPS).length} of ${rows.length} cells`);
  for (const factor of Object.keys(FACTORS)) {
    const conds = FACTORS[factor]!.map((p) => label(factor, p));
    console.log(`\n${factor}: exercise | ${conds.join(" | ")}`);
    for (const id of exercises) console.log(`${id} | ${conds.map((c) => rows.find((r) => r.exercise === id && r.factor === factor && r.condition === c)!.counted).join(" | ")}`);
  }
  const j = process.argv.indexOf("--json");
  if (j > 0) writeFileSync(process.argv[j + 1]!, JSON.stringify({ exercises, rows }, null, 1));
}
