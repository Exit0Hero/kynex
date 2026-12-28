// Form-check sweep (28 Dec 2026; rules frozen in bench/results/2026-12-28-form-sweep/CRITERIA.md). SYNTHETIC.
//   node bench/camera/form-sweep.ts [--json out.json]
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { getExercise } from "../../lib/motion-experimental/src/exercises/index.ts";
import { PoseSmoother } from "../../lib/motion-experimental/src/filters.ts";
import { START_FOOT_ROOM } from "../../lib/motion-experimental/src/framing.ts";
import { ExerciseTracker, framingFor } from "../../lib/motion-experimental/src/tracker.ts";
import type { PoseFrame } from "../../lib/motion-experimental/src/types.ts";
import { makeFrame, type PoseParams } from "../../lib/motion-experimental/test/synthetic.ts";
import { MOVES } from "./view-sensitivity.ts";

const FPS = 30, STILL = 3000, RISE = 1000, HOLD = 400, MOVE = 2 * RISE + HOLD, PERIOD = MOVE + 800, REPS = 6;
export const MULTIPLES = [0, 0.5, 0.8, 1.5, 2, 3];
// Exercise, check, limit in injected units (degrees of the generator parameter that reaches the limit), parameter.
export const PAIRS: [string, string, number, keyof PoseParams][] = [
  ["squat", "trunk-side-lean", 12, "trunkSide"],
  ["shoulder-abduction", "trunk-side-lean", 10, "trunkSide"],
  ["single-leg-stance", "trunk-side-lean", 12, "trunkSide"],
  ["forward-bend", "knee-bent", 30, "kneeFlex"],
  ["back-extension", "knee-bent", 30, "kneeFlex"],
  ["calf-raise", "knee-bent", 20, "kneeFlex"],
  ["side-bend", "knees-bent", 25, "kneeFlex"],
  ["forward-lunge", "leaning-forward", 25, "trunkFwd"],
];
const level = (t: number) => {
  for (let k = 0; k < REPS; k++) {
    const u = t - STILL - k * PERIOD;
    if (u < 0 || u > MOVE) continue;
    if (u < RISE) return 0.5 - 0.5 * Math.cos((Math.PI * u) / RISE);
    if (u < RISE + HOLD) return 1;
    return 0.5 + 0.5 * Math.cos((Math.PI * (u - RISE - HOLD)) / RISE);
  }
  return 0;
};
const lift = (f: PoseFrame): PoseFrame => ({ ...f, image: f.image.map((p) => ({ ...p, y: p.y - 0.08 })) });

export type Reading = "fault" | "not-assessed" | "ok";
export function run(id: string, check: string, param: keyof PoseParams, amount: number, turn: number): Reading[] {
  const d = getExercise(id)!;
  const move = MOVES[id]![1];
  const sm = new PoseSmoother({ keepUnsmoothed: true } as never);
  const tr = new ExerciseTracker(d, { placement: true, resetCycleOnReacquisition: true, framing: framingFor(d), startFootRoom: START_FOOT_ROOM, peakRefinement: true, ...(process.env.SWEEP_OPTS ? JSON.parse(process.env.SWEEP_OPTS) : {}) });
  for (let t = 0; t <= STILL + REPS * PERIOD + 1500; t += 1000 / FPS) {
    const a = level(t);
    const o: Record<string, number> = { turn };
    for (const [k, v] of Object.entries(move)) o[k] = (v as number) * a;
    o[param] = (o[param] ?? 0) + amount * a;
    tr.update(sm.apply(lift(makeFrame(t, o as PoseParams))));
  }
  return tr.finish().reps.map((r) => (r.faults.includes(check) ? "fault" : (r.unassessed ?? []).includes(check) ? "not-assessed" : "ok"));
}

export interface PairResult { exercise: string; check: string; limit: number; view: string; turns: number[]; control: number; judged: boolean; cells: { multiple: number; turn: number; readings: Reading[] }[]; f1: boolean; f2: boolean; onset: number | null }
export function sweep(): PairResult[] {
  return PAIRS.map(([id, check, limit, param]) => {
    const d = getExercise(id)!;
    const turns = d.view === "side" ? [35, 45, 60, 75, 90] : [0, 15, 30, 45, 55];
    const nominal = d.view === "side" ? 90 : 0;
    const control = run(id, check, param, 0, nominal).length;
    const cells = MULTIPLES.flatMap((m) => turns.map((turn) => ({ multiple: m, turn, readings: run(id, check, param, m * limit, turn) })));
    const judged = control >= 4;
    const f1 = cells.filter((c) => c.multiple === 0).every((c) => !c.readings.includes("fault"));
    const f2 = cells.filter((c) => c.multiple >= 2).every((c) => !c.readings.includes("ok"));
    const onset = MULTIPLES.find((m) => { const r = cells.find((c) => c.multiple === m && c.turn === nominal)!.readings; return r.length > 0 && r.filter((x) => x === "fault").length >= r.length / 2; }) ?? null;
    return { exercise: id, check, limit, view: d.view, turns, control, judged, cells, f1, f2, onset };
  });
}

const cell = (r: Reading[]) => (r.length ? `${r.filter((x) => x === "fault").length}F ${r.filter((x) => x === "not-assessed").length}N ${r.filter((x) => x === "ok").length}ok` : "no reps");
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const res = sweep();
  for (const p of res) {
    console.log(`\n${p.exercise} / ${p.check} (limit ${p.limit}, ${p.view}) control ${p.control} ${p.judged ? "" : "NOT JUDGED"} F1 ${p.f1 ? "pass" : "FAIL"} F2 ${p.f2 ? "pass" : "FAIL"} onset ${p.onset ?? "-"}x`);
    console.log("mult\\turn " + p.turns.join(" | "));
    for (const m of MULTIPLES) console.log(`${m}x  ` + p.turns.map((t) => cell(p.cells.find((c) => c.multiple === m && c.turn === t)!.readings)).join(" | "));
  }
  const j = process.argv.indexOf("--json");
  if (j > 0) writeFileSync(process.argv[j + 1]!, JSON.stringify(res, null, 1));
}
