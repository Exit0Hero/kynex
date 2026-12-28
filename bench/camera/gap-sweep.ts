// Tracking-gap sweep (28 Dec 2026, rules frozen in bench/results/2026-12-28-gap-sweep/CRITERIA.md). SYNTHETIC.
//   node bench/camera/gap-sweep.ts [--json out.json]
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
const LENGTHS = [100, 300, 600, 1000, 2000, 4000];
const PHASES = { rest: -REST / 2, rising: RISE / 2, peak: RISE + HOLD / 2, lowering: RISE + HOLD + RISE / 2 } as const;
const INACTIVE = new Set(videoMovedExercises.map((e) => e.id));
const repStart = (k: number) => STILL + k * PERIOD; // k = 0..5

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
function pose(move: PoseParams, a: number): PoseParams {
  const o: PoseParams = {};
  for (const [k, v] of Object.entries(move)) (o as Record<string, number>)[k] = (v as number) * a;
  return o;
}
// Raise the synthetic person in the picture so the feet sit above the start-foot-room line (setup, not a rule).
const lift = (f: PoseFrame): PoseFrame => ({ ...f, image: f.image.map((p) => ({ ...p, y: p.y - 0.08 })) });

export interface GapCase { exercise: string; phase: string; lengthMs: number; reacquired: boolean; counted: number; outside: number; g1: boolean; g2: boolean; g3: boolean }

function runOne(d: ExerciseDefinition, move: PoseParams, gap: { start: number; len: number; reacquired: boolean } | null) {
  const sm = new PoseSmoother({ keepUnsmoothed: true } as never);
  const tr = new ExerciseTracker(d, { placement: true, resetCycleOnReacquisition: true, framing: framingFor(d), startFootRoom: START_FOOT_ROOM, peakRefinement: true, ...(process.env.SWEEP_OPTS ? JSON.parse(process.env.SWEEP_OPTS) : {}) } as never);
  let marked = false;
  // WR=1 (29 Dec 2026, bench/results/2026-12-29-whole-rep/): a full rep spanning a missing frame is discarded.
  const doubt: number[] = [];
  const end = repStart(REPS) + 1500;
  for (let t = 0; t <= end; t += 1000 / FPS) {
    if (gap && t >= gap.start && t < gap.start + gap.len) { tr.miss(); doubt.push(t); continue; }
    let f = lift(makeFrame(t, pose(move, level(t))));
    if (gap && gap.reacquired && !marked && t >= gap.start + gap.len) { f = { ...f, reacquired: true }; marked = true; }
    tr.update(sm.apply(f));
  }
  return tr.finish().reps.filter((r) => r.full && !(process.env.WR === "1" && doubt.some((x) => x >= r.startMs && x <= r.endMs)));
}

export function sweep(): { controls: Record<string, number>; cases: GapCase[] } {
  const controls: Record<string, number> = {};
  const cases: GapCase[] = [];
  for (const d of EXERCISES) {
    if (!d.reps || INACTIVE.has(d.id) || !MOVES[d.id]) continue;
    const move = MOVES[d.id]![1];
    controls[d.id] = runOne(d, move, null).length;
    if (controls[d.id] !== REPS) continue;
    for (const [phase, off] of Object.entries(PHASES)) for (const len of LENGTHS) for (const reacquired of [false, true]) {
      const start = repStart(2) + off;
      const reps = runOne(d, move, { start, len, reacquired });
      const outside = Array.from({ length: REPS }, (_, k) => repStart(k)).filter((s) => s + MOVE <= start || s >= start + len).length;
      const g3 = !reacquired || !reps.some((r) => r.startMs < start + len && r.endMs > start + len && r.startMs < start);
      cases.push({ exercise: d.id, phase, lengthMs: len, reacquired, counted: reps.length, outside, g1: reps.length <= REPS, g2: reps.length >= outside - 1, g3 });
    }
  }
  return { controls, cases };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { controls, cases } = sweep();
  console.log("controls (full reps of 6 with no gap):", JSON.stringify(controls));
  const fail = cases.filter((c) => !c.g1 || !c.g2 || !c.g3);
  console.log(`cases ${cases.length}; G1 fail ${cases.filter((c) => !c.g1).length}, G2 fail ${cases.filter((c) => !c.g2).length}, G3 fail ${cases.filter((c) => !c.g3).length}`);
  for (const c of fail) console.log("FAIL", JSON.stringify(c));
  const j = process.argv.indexOf("--json");
  if (j > 0) writeFileSync(process.argv[j + 1]!, JSON.stringify({ controls, cases }, null, 1));
}
