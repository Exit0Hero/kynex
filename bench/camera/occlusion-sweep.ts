// Occlusion sweep (Day 5, 28 Dec 2026; rules frozen in bench/results/2026-12-28-day5/CRITERIA.md, part C). SYNTHETIC.
// Every rep-counted exercise the generator can move, at its intended view, 6 reps. In every rep the joints the exercise
// needs (both sides) are hidden for D ms centred on the lift, the top or the return: visibility 0.3 and coordinates
// drifting sideways (either direction) by up to 0.04 in the picture / 0.096 m in the world, as bench/src/synthetic.ts
// does. C1: never more than 6 full reps. C2: no counted rep deeper (progress) than the clean run's deepest + 0.10.
//   node bench/camera/occlusion-sweep.ts [--json out.json]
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

const FPS = 30, STILL = 3000, RISE = 1000, HOLD = 400, MOVE = 2 * RISE + HOLD, REST = 800, PERIOD = MOVE + REST, REPS = 6;
export const DURATIONS = [200, 500, 1000, 2000];
export const PHASES = { lift: RISE / 2, top: RISE + HOLD / 2, return: RISE + HOLD + RISE / 2 } as const;
const VIS = 0.3, DRIFT = 0.04, WORLD = 2.4;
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
function pose(move: PoseParams, a: number, turn: number): PoseParams {
  const o: PoseParams = { turn };
  for (const [k, v] of Object.entries(move)) (o as Record<string, number>)[k] = (v as number) * a;
  return o;
}
const lift = (f: PoseFrame): PoseFrame => ({ ...f, image: f.image.map((p) => ({ ...p, y: p.y - 0.08 })) });

interface Occ { centre: number; len: number; dir: number }
function hide(f: PoseFrame, joints: number[], o: Occ): PoseFrame {
  for (let k = 0; k < REPS; k++) {
    const a = repStart(k) + o.centre - o.len / 2, b = a + o.len;
    if (f.t < a || f.t > b) continue;
    const g = Math.min(1, (f.t - a) / Math.max(1, o.len / 2)); // drift grows over the first half, then holds
    const image = f.image.slice(), world = f.world.slice();
    for (const j of joints) {
      image[j] = { ...image[j]!, x: image[j]!.x + o.dir * DRIFT * g, visibility: VIS };
      world[j] = { ...world[j]!, x: world[j]!.x + o.dir * DRIFT * WORLD * g, visibility: VIS };
    }
    return { ...f, image, world };
  }
  return f;
}

function runOne(d: ExerciseDefinition, move: PoseParams, occ: Occ | null) {
  const turn = d.view === "side" ? 90 : 0;
  const joints = [...new Set([...d.required("left"), ...d.required("right")])];
  const sm = new PoseSmoother({ keepUnsmoothed: true } as never);
  const tr = new ExerciseTracker(d, { placement: true, resetCycleOnReacquisition: true, framing: framingFor(d), startFootRoom: START_FOOT_ROOM, peakRefinement: true, ...(process.env.SWEEP_OPTS ? JSON.parse(process.env.SWEEP_OPTS) : {}) } as never);
  for (let t = 0; t <= repStart(REPS) + 1500; t += 1000 / FPS) {
    let f = lift(makeFrame(t, pose(move, level(t), turn)));
    if (occ) f = hide(f, joints, occ);
    tr.update(sm.apply(f));
  }
  return tr.finish().reps.filter((r) => r.full);
}

export interface OccCase { exercise: string; phase: string; lengthMs: number; dir: number; counted: number; maxProgress: number | null; c1: boolean; c2: boolean }
export function sweep(): { controls: Record<string, { reps: number; maxProgress: number }>; cases: OccCase[] } {
  const controls: Record<string, { reps: number; maxProgress: number }> = {};
  const cases: OccCase[] = [];
  for (const d of EXERCISES) {
    if (!d.reps || INACTIVE.has(d.id) || !MOVES[d.id]) continue;
    const move = MOVES[d.id]![1];
    const clean = runOne(d, move, null);
    const maxP = clean.length ? Math.max(...clean.map((r) => r.progress)) : 0;
    controls[d.id] = { reps: clean.length, maxProgress: Math.round(maxP * 1000) / 1000 };
    if (clean.length !== REPS) continue;
    for (const [phase, centre] of Object.entries(PHASES)) for (const len of DURATIONS) for (const dir of [-1, 1]) {
      const reps = runOne(d, move, { centre, len, dir });
      const mp = reps.length ? Math.max(...reps.map((r) => r.progress)) : null;
      cases.push({ exercise: d.id, phase, lengthMs: len, dir, counted: reps.length, maxProgress: mp === null ? null : Math.round(mp * 1000) / 1000, c1: reps.length <= REPS, c2: mp === null || mp <= maxP + 0.1 });
    }
  }
  return { controls, cases };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const res = sweep();
  const ids = Object.keys(res.controls);
  console.log(`controls: ${ids.map((id) => `${id} ${res.controls[id]!.reps} (deepest ${res.controls[id]!.maxProgress})`).join("; ")}`);
  console.log(`cases ${res.cases.length}; C1 failures ${res.cases.filter((c) => !c.c1).length}; C2 failures ${res.cases.filter((c) => !c.c2).length}`);
  for (const c of res.cases.filter((c) => !c.c1 || !c.c2)) console.log(`FAIL ${c.exercise} ${c.phase} ${c.lengthMs}ms dir ${c.dir}: ${c.counted} reps, deepest ${c.maxProgress}`);
  console.log("\nreps counted (of 6), both drift directions summed (of 12): exercise | phase | " + DURATIONS.map((d) => `${d}ms`).join(" | "));
  for (const id of ids) for (const ph of Object.keys(PHASES)) {
    const row = DURATIONS.map((len) => res.cases.filter((c) => c.exercise === id && c.phase === ph && c.lengthMs === len).reduce((a, c) => a + c.counted, 0));
    if (row.length && res.cases.some((c) => c.exercise === id)) console.log(`${id} | ${ph} | ${row.join(" | ")}`);
  }
  const j = process.argv.indexOf("--json");
  if (j > 0) writeFileSync(process.argv[j + 1]!, JSON.stringify(res, null, 1));
}
