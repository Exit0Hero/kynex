/**
 * Re-acquired standing reference (switch reacquiredReference, off by default; criteria
 * bench/results/2026-12-28-gap-sweep/CRITERIA-reacquired-reference-attempt2.md, rules R2 and R4). SIMULATED.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { getExercise } from "../src/exercises/index.ts";
import { PoseSmoother } from "../src/filters.ts";
import { START_FOOT_ROOM } from "../src/framing.ts";
import { ExerciseTracker, framingFor, type TrackerEvent } from "../src/tracker.ts";
import type { PoseFrame } from "../src/types.ts";
import { makeFrame } from "./synthetic.ts";

const STILL = 3000, RISE = 1000, HOLD = 400, MOVE = 2400, PERIOD = 3200;
function level(t: number, starts: number[]): number {
  for (const s of starts) {
    const u = t - s;
    if (u < 0 || u > MOVE) continue;
    if (u < RISE) return 0.5 - 0.5 * Math.cos((Math.PI * u) / RISE);
    if (u < RISE + HOLD) return 1;
    return 0.5 + 0.5 * Math.cos((Math.PI * (u - RISE - HOLD)) / RISE);
  }
  return 0;
}
interface Plan { starts: number[]; gap: [number, number]; neutralAfter?: number; end: number }
function go(p: Plan, on: boolean) {
  const d = getExercise("side-bend")!;
  const sm = new PoseSmoother({ keepUnsmoothed: true } as never);
  const tr = new ExerciseTracker(d, { placement: true, resetCycleOnReacquisition: true, framing: framingFor(d), startFootRoom: START_FOOT_ROOM, peakRefinement: true, reacquiredReference: on });
  const ev: { t: number; e: TrackerEvent }[] = [];
  let marked = false;
  for (let t = 0; t <= p.end; t += 1000 / 30) {
    if (t >= p.gap[0] && t < p.gap[1]) { tr.miss(); continue; }
    const offset = t >= p.gap[1] ? p.neutralAfter ?? 0 : 0;
    let f: PoseFrame = makeFrame(t, { trunkSide: offset + 30 * level(t, p.starts) });
    f = { ...f, image: f.image.map((q) => ({ ...q, y: q.y - 0.08 })) };
    if (!marked && t >= p.gap[1]) { f = { ...f, reacquired: true }; marked = true; }
    for (const e of tr.update(sm.apply(f))) ev.push({ t, e });
  }
  return { reps: tr.finish().reps.filter((r) => r.full), ev };
}

// Six reps; a 300 ms loss mid-lowering of rep 3, then the person carries on (0.8 s rests only).
const carryOn: Plan = { starts: [0, 1, 2, 3, 4, 5].map((k) => STILL + k * PERIOD), gap: [STILL + 2 * PERIOD + 1900, STILL + 2 * PERIOD + 2200], end: STILL + 6 * PERIOD + 1500 };

test("R4 off: after a re-acquisition the reference must be re-captured, and carrying on loses the rest of the set", () => {
  assert.ok(go(carryOn, false).reps.length <= 3);
});

test("R4 on: the person back in the same start position gets the old reference again; reps 4-6 count", () => {
  const r = go(carryOn, true).reps;
  assert.ok(r.length >= 5, `counted ${r.length}`);
  assert.ok(r.length <= 6);
});

test("R2 on: a re-acquired person whose still start reading is 15 deg away gets a fresh reference, not the old one", () => {
  // Gap at rest after rep 2, then 3 s standing still leaning 15 deg, then two side bends of 30 deg from that lean.
  const g1 = STILL + 2 * PERIOD;
  const plan: Plan = { starts: [STILL, STILL + PERIOD, g1 + 300 + 3500, g1 + 300 + 3500 + PERIOD], gap: [g1, g1 + 300], neutralAfter: 15, end: g1 + 300 + 3500 + 2 * PERIOD + 1500 };
  const { reps, ev } = go(plan, true);
  const ready = ev.filter((x) => x.e.type === "baseline-ready" && x.t > g1);
  assert.equal(ready.length, 1);
  // Not adopted within REFERENCE_MATCH_MS of the fresh placement: a full fresh capture (>= 1.5 s) was needed.
  const placed = ev.find((x) => x.e.type === "placement" && (x.e as { ok: boolean }).ok && x.t > g1)!;
  assert.ok(ready[0]!.t - placed.t >= 1400, `ready ${ready[0]!.t - placed.t} ms after placement`);
  // Measured from the new reference: both later bends count, and their peaks read about 30 deg, not 45.
  const late = reps.filter((r) => r.startMs > g1);
  assert.equal(late.length, 2);
  for (const r of late) assert.ok(Math.abs(r.peak - 30) < 6, `peak ${r.peak}`);
});
