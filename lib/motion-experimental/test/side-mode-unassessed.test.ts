/**
 * D-FORM-2 (switch sideModeUnassessed, off by default; criteria
 * bench/results/2026-12-28-form-sweep/CRITERIA-side-mode-unassessed.md, rule D4). SIMULATED.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { getExercise } from "../src/exercises/index.ts";
import { PoseSmoother } from "../src/filters.ts";
import { START_FOOT_ROOM } from "../src/framing.ts";
import { ExerciseTracker, framingFor } from "../src/tracker.ts";
import type { PoseFrame } from "../src/types.ts";
import { makeFrame } from "./synthetic.ts";

const STILL = 3000, RISE = 1000, HOLD = 400, MOVE = 2400, PERIOD = 3200, REPS = 4;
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
const squat = getExercise("squat")!;
const frontChecks = squat.faults.map((r) => r.id).filter((id) => !squat.sideView!.faults.includes(id));

function go(turn: number, on: boolean) {
  const sm = new PoseSmoother({ keepUnsmoothed: true } as never);
  const tr = new ExerciseTracker(squat, { placement: true, resetCycleOnReacquisition: true, framing: framingFor(squat), startFootRoom: START_FOOT_ROOM, peakRefinement: true, sideModeUnassessed: on });
  for (let t = 0; t <= STILL + REPS * PERIOD + 1500; t += 1000 / 30) {
    const f: PoseFrame = makeFrame(t, { turn, kneeFlex: 100 * level(t) });
    tr.update(sm.apply({ ...f, image: f.image.map((q) => ({ ...q, y: q.y - 0.08 })) }));
  }
  return { reps: tr.finish().reps };
}

test("the squat has front-only checks the side-on variant does not run", () => {
  assert.ok(frontChecks.length >= 1);
});

test("D4: side-on squat reps list the front-only checks as not assessed with the switch on, not with it off", () => {
  const off = go(90, false).reps, on = go(90, true).reps;
  assert.ok(on.length >= 3, `reps ${on.length}`);
  assert.equal(on.length, off.length);
  for (const r of off) for (const id of frontChecks) assert.ok(!(r.unassessed ?? []).includes(id));
  for (const r of on) for (const id of frontChecks) assert.ok(r.unassessed!.includes(id), `rep ${r.index} misses ${id}`);
  // Reporting only: everything else identical.
  const strip = (r: (typeof on)[number]) => {
    const x = structuredClone(r) as Record<string, any>;
    delete x.unassessed;
    if (x.analysis?.form) { delete x.analysis.form.unassessed; delete x.analysis.form.checks; }
    return x;
  };
  assert.deepEqual(on.map(strip), off.map(strip));
  for (const r of on as Record<string, any>[]) if (r.analysis) for (const id of frontChecks) assert.equal(r.analysis.form.checks[id], "not-assessed");
});

test("D4: a front-view squat rep is identical with the switch on or off", () => {
  assert.deepEqual(go(0, true), go(0, false));
});
