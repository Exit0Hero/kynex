/**
 * Phase 4 step 2 (CAMERA_ROADMAP.md, frozen in 034fb75): AV4-AV5 (cycle start, session reference) and UN2 (the
 * stationary-window detector). The noise measurement (UN1) passed in simulation but UN4 could not be shown on recordings,
 * so it is not reported (no further attempt without approval). SIMULATED: engine logic and timing, not accuracy on real people.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { getExercise } from "../src/exercises/index.ts";
import { ExerciseTracker } from "../src/tracker.ts";
import type { PoseFrame } from "../src/types.ts";
import { run } from "./synthetic.ts";

function track(frames: PoseFrame[]) {
  const tr = new ExerciseTracker(getExercise("squat")!, {});
  for (const f of frames) tr.update(f);
  return { reps: tr.finish().reps, segments: tr.stationarySegments() };
}
/** Seeded Gaussian noise (mulberry32 + Box-Muller). */
function gauss(seed: number) {
  let a = seed >>> 0;
  const u = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return () => Math.sqrt(-2 * Math.log(u() + 1e-12)) * Math.cos(2 * Math.PI * u());
}
/** 3 s standing, then squats of 1 s down to 90, 0.6 s bottom, 1 s up, 2 s standing; `rest` = knee flexion at rest. */
const CYCLE = 4600;
const squatFlex = (t: number, rest: (t: number) => number) => {
  if (t < 3000) return rest(t);
  const u = (t - 3000) % CYCLE;
  return u < 1000 ? rest(t) + (u / 1000) * (90 - rest(t)) : u < 1600 ? 90 : u < 2600 ? 90 - ((u - 1600) / 1000) * (90 - rest(t)) : rest(t);
};

for (const fps of [30, 15]) {
  test(`AV4: continuous squats with no pause: cycle and session-reference excursions within 5 deg of 90 (${fps} fps)`, () => {
    const frames = run(2000 + 2500 * 4, (t) => ({ kneeFlex: t < 2000 ? 0 : 45 - 45 * Math.cos((2 * Math.PI * (t - 2000)) / 2500) }), fps);
    const { reps } = track(frames);
    assert.ok(reps.length >= 3, `${reps.length} reps`);
    for (const r of reps) {
      const a = r.analysis!;
      assert.equal(a.cycle.assessed, "ok");
      assert.ok(Math.abs(a.cycle.excursion! - 90) <= 5, `cycle ${a.cycle.excursion}`);
      assert.equal(a.session.assessed, "ok");
      assert.ok(Math.abs(a.session.excursion! - 90) <= 5, `session ${a.session.excursion}`);
    }
    // AV4's third part ("rest before the rep not assessed") is NOT met: passing the top for a few frames satisfies the
    // existing rest definition, which then reports 174-176 deg instead of 180 (excursion 84-86). Recorded in the roadmap;
    // the definition is unchanged here.
  });

  test(`AV5: a 700 ms gap between the cycle start and the rep: cycle not assessed (gap), no interpolation (${fps} fps)`, () => {
    const flex = (t: number) => (t < 2000 ? 0 : t < 2700 ? ((t - 2000) / 700) * 20 : t < 3700 ? 20 + ((t - 2700) / 1000) * 70 : t < 4300 ? 90 : t < 5300 ? 90 - ((t - 4300) / 1000) * 90 : 0);
    const frames = run(7000, (t) => ({ kneeFlex: flex(t) }), fps).filter((f) => !(f.t > 2000 && f.t < 2700));
    const { reps } = track(frames);
    assert.equal(reps.length, 1);
    assert.deepEqual(reps[0]!.analysis!.cycle, { start: null, excursion: null, assessed: "gap" });
  });

  test(`UN2 (detector behind the session reference): continuous movement is never a stationary window; drift windows' scatter stays <= 1.3 (${fps} fps)`, () => {
    const cont = run(2500 * 4, (t) => ({ kneeFlex: 45 - 45 * Math.cos((2 * Math.PI * t) / 2500) }), fps);
    const c = track(cont);
    assert.equal(c.segments.length, 0, JSON.stringify(c.segments));
    assert.ok(c.reps.every((r) => r.analysis!.session.assessed === "no-reference"));
    const g = gauss(3);
    const drift = run(3000 + CYCLE * 2, (t) => ({ kneeFlex: t < 3000 ? 10 + (5 * t) / 1000 + g() : squatFlex(t, () => 25 + g()) }), fps);
    const d = track(drift);
    for (const s of d.segments.filter((x) => x.t1 <= 3000)) assert.ok(s.noise <= 1.3, `drift window noise ${s.noise}`);
  });
}
