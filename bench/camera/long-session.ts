// Long-session check (Day 5, 28 Dec 2026; rules frozen in bench/results/2026-12-28-day5/CRITERIA.md, part D). SYNTHETIC.
// 30 minutes at 30 fps: sets of 10 reps, each followed by 60 s standing still with a 2 s loss of the person (no body,
// then a re-acquired frame) in the middle of the rest. D1: full reps = reps performed. D2: mean time per frame in the
// last 5 min <= 1.5 x the first 5 min. D3: heap after forced GC at the end <= heap at 5 min + 25 MB.
//   node --expose-gc bench/camera/long-session.ts [--minutes 30] [--json out.json]
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { getExercise } from "../../lib/motion-experimental/src/exercises/index.ts";
import { PoseSmoother } from "../../lib/motion-experimental/src/filters.ts";
import { START_FOOT_ROOM } from "../../lib/motion-experimental/src/framing.ts";
import { ExerciseTracker, framingFor } from "../../lib/motion-experimental/src/tracker.ts";
import type { PoseFrame } from "../../lib/motion-experimental/src/types.ts";
import { makeFrame, type PoseParams } from "../../lib/motion-experimental/test/synthetic.ts";
import { MOVES } from "./view-sensitivity.ts";

const FPS = 30, STILL = 3000, RISE = 1000, HOLD = 400, MOVE = 2 * RISE + HOLD, PERIOD = MOVE + 800, SET = 10;
const REST = 60_000, LOSS = 2000, SET_MS = SET * PERIOD + REST;
const WINDOW = 5 * 60_000;
const gc = (globalThis as { gc?: () => void }).gc;
const heapMb = () => { gc?.(); gc?.(); return process.memoryUsage().heapUsed / 2 ** 20; };

function plan(minutes: number) {
  const end = minutes * 60_000;
  const starts: number[] = [], losses: number[] = [];
  for (let s = STILL; s + SET * PERIOD <= end; s += SET_MS) {
    for (let k = 0; k < SET; k++) starts.push(s + k * PERIOD);
    const rest = s + SET * PERIOD;
    if (rest + REST / 2 + LOSS < end) losses.push(rest + REST / 2 - LOSS / 2);
  }
  return { end, starts, losses };
}
function levelAt(t: number, starts: number[], from: number): [number, number] {
  let i = from;
  while (i < starts.length && starts[i]! + MOVE < t) i++;
  const u = i < starts.length ? t - starts[i]! : -1;
  if (u < 0 || u > MOVE) return [0, i];
  if (u < RISE) return [0.5 - 0.5 * Math.cos((Math.PI * u) / RISE), i];
  if (u < RISE + HOLD) return [1, i];
  return [0.5 + 0.5 * Math.cos((Math.PI * (u - RISE - HOLD)) / RISE), i];
}

export interface LongResult { exercise: string; minutes: number; performed: number; counted: number; losses: number; firstMsPerFrame: number; lastMsPerFrame: number; heapAt5: number; heapEnd: number; d1: boolean; d2: boolean; d3: boolean }
export function runLong(id: string, minutes: number): LongResult {
  const d = getExercise(id)!;
  const move = MOVES[id]![1];
  const { end, starts, losses } = plan(minutes);
  const sm = new PoseSmoother({ keepUnsmoothed: true } as never);
  const tr = new ExerciseTracker(d, { placement: true, resetCycleOnReacquisition: true, framing: framingFor(d), startFootRoom: START_FOOT_ROOM, peakRefinement: true, ...(process.env.SWEEP_OPTS ? JSON.parse(process.env.SWEEP_OPTS) : {}) } as never);
  let idx = 0, li = 0, pendingReacq = false;
  let firstT = 0, firstN = 0, lastT = 0, lastN = 0, heapAt5 = NaN;
  for (let t = 0; t <= end; t += 1000 / FPS) {
    if (Number.isNaN(heapAt5) && t >= WINDOW) heapAt5 = heapMb();
    while (li < losses.length && losses[li]! + LOSS <= t) { li++; pendingReacq = true; }
    if (li < losses.length && t >= losses[li]!) { tr.miss(); continue; }
    const [a, ni] = levelAt(t, starts, idx);
    idx = ni;
    const o: PoseParams = {};
    for (const [k, v] of Object.entries(move)) (o as Record<string, number>)[k] = (v as number) * a;
    let f: PoseFrame = makeFrame(t, o);
    f = { ...f, image: f.image.map((p) => ({ ...p, y: p.y - 0.08 })) };
    if (pendingReacq) { f = { ...f, reacquired: true }; pendingReacq = false; }
    const s = performance.now();
    tr.update(sm.apply(f));
    const dt = performance.now() - s;
    if (t < WINDOW) { firstT += dt; firstN++; } else if (t > end - WINDOW) { lastT += dt; lastN++; }
  }
  const fin = tr.finish();
  const counted = fin.reps.filter((r) => r.full).length;
  if (process.env.LONG_DEBUG) console.error(id, "coverage", JSON.stringify(fin.coverage));
  const heapEnd = heapMb();
  const first = firstT / firstN, last = lastT / lastN;
  const r2 = (x: number) => Math.round(x * 1000) / 1000;
  return { exercise: id, minutes, performed: starts.length, counted, losses: losses.length, firstMsPerFrame: r2(first), lastMsPerFrame: r2(last), heapAt5: r2(heapAt5), heapEnd: r2(heapEnd), d1: counted === starts.length, d2: last <= 1.5 * first, d3: heapEnd <= heapAt5 + 25 };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (!gc) console.warn("warning: run with node --expose-gc for D3");
  const m = process.argv.indexOf("--minutes");
  const minutes = m > 0 ? Number(process.argv[m + 1]) : 30;
  const res = ["squat", "side-bend"].map((id) => runLong(id, minutes));
  for (const r of res) console.log(`${r.exercise}: ${r.minutes} min, performed ${r.performed}, counted ${r.counted}, losses ${r.losses} | ms/frame first ${r.firstMsPerFrame} last ${r.lastMsPerFrame} | heap MB at 5 min ${r.heapAt5}, end ${r.heapEnd} | D1 ${r.d1 ? "pass" : "FAIL"} D2 ${r.d2 ? "pass" : "FAIL"} D3 ${r.d3 ? "pass" : "FAIL"}`);
  const j = process.argv.indexOf("--json");
  if (j > 0) writeFileSync(process.argv[j + 1]!, JSON.stringify(res, null, 1));
}
