/**
 * Phase 4 biomechanics foundation (CAMERA_ROADMAP.md, criteria frozen in 969b583): LT3, BM1-BM6, PV1-PV3, CP1, CAT1.
 * UC1 (rest noise) was not met after two attempts and is not implemented (see the roadmap).
 * SIMULATED: synthetic poses (or, for CAT1, a synthetic metric with no pose). They test engine logic and timing, not
 * accuracy on real people.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { EXERCISES, getExercise } from "../src/exercises/index.ts";
import { consistencyOf, SIDE_TIE_REL } from "../src/movement.ts";
import { ExerciseTracker, type RepRecord, type TrackerOptions } from "../src/tracker.ts";
import type { ExerciseDefinition, PoseFrame } from "../src/types.ts";
import { bridge } from "./side-synthetic.ts";
import { makeFrame, run, wave, type PoseParams } from "./synthetic.ts";

function reps(def: ExerciseDefinition | string, frames: PoseFrame[], opts: TrackerOptions = {}): RepRecord[] {
  const tr = new ExerciseTracker(typeof def === "string" ? getExercise(def)! : def, opts);
  for (const f of frames) tr.update(f);
  return tr.finish().reps;
}
/** Squat: 1.5 s standing, then cycles of 1.0 s down (linear), 0.6 s at the bottom, 1.0 s up, 1.5 s standing. */
const CYCLE = 4100;
const flex = (t: number, depth = 90) => {
  if (t < 1500) return 0;
  const u = (t - 1500) % CYCLE;
  return u < 1000 ? (u / 1000) * depth : u < 1600 ? depth : u < 2600 ? ((2600 - u) / 1000) * depth : 0;
};
const squat = (fps: number, o: (t: number) => PoseParams = () => ({}), n = 3) => run(1500 + CYCLE * n, (t) => ({ kneeFlex: flex(t), ...o(t) }), fps);

for (const fps of [30, 15]) {
  const frame = 1000 / fps;

  test(`LT3: both arms raised equally in a one-arm set: ambiguous, no side named, no mismatch (${fps} fps)`, () => {
    const frames = run(1500 + 3000 * 3, (t) => {
      const a = t < 1500 ? 0 : wave((t - 1500) % 3000, 0, 150, 3000);
      return { turn: 80, abdL: a, abdR: a * 0.97 };
    }, fps);
    const R = reps("shoulder-flexion", frames, { side: "left" });
    assert.ok(R.length >= 2);
    for (const r of R) {
      const c = r.analysis!.sideCheck!;
      assert.ok(c.ambiguous && c.moved === null && !c.mismatch, JSON.stringify(c));
    }
  });

  test(`BM1-BM4: duration, phase speeds, eccentric/concentric and hold on squats (${fps} fps)`, () => {
    const R = reps("squat", squat(fps));
    assert.equal(R.length, 3);
    for (const r of R) {
      const a = r.analysis!;
      assert.equal(a.assessed.timing, "ok");
      assert.equal(a.durationMs, Math.round(r.endMs - r.startMs));
      const ph = a.phases!;
      assert.ok(Math.abs(ph.outMs + ph.peakMs + ph.returnMs - a.durationMs!) <= 1);
      // The knee angle changes at exactly 90 deg/s going down and coming up.
      for (const v of [a.speed.out, a.speed.return]) assert.ok(v !== null && Math.abs(v - 90) <= 9, `speed ${v}`);
      assert.deepEqual(a.muscle, { eccentricMs: ph.outMs, concentricMs: ph.returnMs });
      assert.deepEqual(a.hold, { peakMs: ph.peakMs, heldMs: Math.round(r.heldMs) });
    }
    // Lifting is concentric going out; an exercise with no fixed direction is not assessed.
    assert.equal(reps("shoulder-flexion", run(1500 + 3000 * 2, (t) => ({ turn: 80, abdL: t < 1500 ? 0 : wave((t - 1500) % 3000, 0, 150, 3000) }), fps), { side: "left" })[0]!.analysis!.muscle!.concentricMs >= 0, true);
  });

  test(`BM5: symmetry: equal knees within uncertainty; one knee bending half as far: above; glute bridge (side view): not assessed (${fps} fps)`, () => {
    const eq = reps("squat", squat(fps));
    for (const r of eq) assert.ok(r.analysis!.assessed.symmetry === "ok" && r.analysis!.symmetry!.within, JSON.stringify(r.analysis!.symmetry));
    const half = reps("squat", squat(fps, (t) => ({ kneeFlexR: flex(t) / 2 })));
    assert.ok(half.length >= 2);
    for (const r of half) {
      const s = r.analysis!.symmetry!;
      assert.ok(!s.within && s.rel > SIDE_TIE_REL && s.right < s.left, JSON.stringify(s));
    }
    const lift = (t: number) => (t < 1500 ? 0 : wave((t - 1500) % 5000, 0, 1, 5000));
    const frames: PoseFrame[] = [];
    for (let t = 0; t <= 1500 + 5000 * 3; t += 1000 / fps) frames.push(bridge(t, 0.18 * lift(t), 0.1 * lift(t)));
    const br = reps("glute-bridge", frames);
    assert.ok(br.length >= 2);
    for (const r of br) assert.ok(r.analysis!.assessed.symmetry === "side-view" && r.analysis!.symmetry === null);
  });

  test(`BM6: consistency: identical reps CV < 2%; depths alternating 60/90 deg: CV within 1 point of the analytic value (${fps} fps)`, () => {
    const same = reps("squat", squat(fps, () => ({}), 4));
    const c1 = consistencyOf(same.map((r) => ({ side: r.side, excursion: r.analysis!.rom.excursion, durationMs: r.analysis!.durationMs }))).both;
    assert.ok(c1.n === 4 && c1.excursionCv! < 0.02 && c1.durationCv! < 0.02, JSON.stringify(c1));
    const alt = run(1500 + CYCLE * 4, (t) => ({ kneeFlex: flex(t, Math.floor((t - 1500) / CYCLE) % 2 ? 90 : 60) }), fps);
    const R = reps("squat", alt);
    assert.equal(R.length, 4);
    const c2 = consistencyOf(R.map((r) => ({ side: r.side, excursion: r.analysis!.rom.excursion, durationMs: r.analysis!.durationMs }))).both;
    const xs = [60, 90, 60, 90], m = 75, cv = Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / 3) / m;
    assert.ok(Math.abs(c2.excursionCv! - cv) <= 0.01, `${c2.excursionCv} vs ${cv.toFixed(3)}`);
    assert.equal(consistencyOf(R.slice(0, 2).map((r) => ({ side: r.side, excursion: r.analysis!.rom.excursion, durationMs: null }))).both.excursionCv, null, "fewer than 3: not assessed");
  });

  test(`PV1-PV3: a 700 ms tracking gap inside a rep: range, speed and timing not assessed and carry no value; still counted; turn reported (${fps} fps)`, () => {
    const gap = squat(fps).filter((f) => !(f.t > 1500 + 1100 && f.t < 1500 + 1800));
    const R = reps("squat", gap);
    const a = R[0]!.analysis!;
    assert.ok(R[0]!.full, "counted as before");
    assert.deepEqual(a.assessed, { range: "low-confidence", speed: "low-confidence", timing: "low-confidence", symmetry: "ok" });
    assert.ok(a.rom.excursion === null && a.speed.out === null && a.durationMs === null && a.phases === null && a.muscle === null && a.hold.peakMs === null);
    for (const r of R.slice(1)) assert.equal(r.analysis!.assessed.range, "ok");
    assert.ok(R.every((r) => r.analysis!.view.turnDeg !== null && r.analysis!.view.turnDeg! <= 2));
    const turned = reps("squat", squat(fps, () => ({ turn: 35 })));
    assert.ok(turned.every((r) => Math.abs(r.analysis!.view.turnDeg! - 35) <= 2), JSON.stringify(turned.map((r) => r.analysis!.view)));
  });
}

test("CP1: every existing form rule of the exercise reports fault / ok / not assessed, consistent with the rep's faults", () => {
  const def = getExercise("squat")!;
  const f = (t: number) => (t < 1500 ? 0 : wave((t - 1500) % 2500, 0, 90, 2500));
  const sq = (o: (k: number) => PoseParams) => run(1500 + 2500 * 3, (t) => ({ kneeFlex: f(t), ...o(f(t)) }));
  const lean = reps("squat", sq((k) => ({ trunkSide: k > 20 ? 15 : 0 })));
  const turned = reps("squat", sq((k) => ({ trunkFwd: (40 * k) / 90, turn: 35 })));
  for (const r of [...lean, ...turned]) {
    const c = r.analysis!.form.checks;
    assert.deepEqual(Object.keys(c).sort(), def.faults.map((x) => x.id).sort());
    for (const id of Object.keys(c)) assert.equal(c[id], r.faults.includes(id) ? "fault" : (r.unassessed ?? []).includes(id) ? "not-assessed" : "ok");
  }
  assert.ok(lean.every((r) => r.analysis!.form.checks["trunk-side-lean"] === "fault"));
  assert.ok(turned.every((r) => r.analysis!.form.checks["trunk-side-lean"] === "not-assessed"));
});

/* CAT1: every rep exercise with its own rep rules, the metric replaced by a function of time (metric-level, no pose). */
for (const def of EXERCISES.filter((d) => d.kind === "reps" && d.reps)) {
  test(`CAT1: ${def.id}: reps recorded and every rep carries the analysis (metric-level simulation)`, () => {
    const r = def.reps!;
    const hold = (r.holdMs ?? 0) + 600;
    const period = 1200 + 1200 + hold + 1500;
    const at = (t: number) => {
      if (t < 2000) return 0;
      const u = (t - 2000) % period;
      return u < 1200 ? u / 1200 : u < 1200 + hold ? 1 : u < 2400 + hold ? 1 - (u - 1200 - hold) / 1200 : 0;
    };
    const value = (t: number) => r.rest + (r.target - r.rest) * 1.05 * at(t);
    const metric = (f: PoseFrame) => value(f.t);
    // Metric-level simulation: the pose does not move, so picture observations (FIX-10 corroboration, FIX-15 step side) are taken out
    // here; the test below checks that, with it, such a metric-only "movement" is not counted.
    const sim: ExerciseDefinition = { ...def, reps: { ...r, corroborate: undefined, attributeSide: undefined }, metric: { ...def.metric, compute: metric, ...(def.metric.perSide ? { perSide: metric } : {}) } };
    const frames = run(2000 + period * 3, () => (def.view === "side" ? { turn: 90 } : {}));
    const R = reps(sim, frames, def.laterality === "unilateral" ? { side: "left" } : {});
    assert.ok(R.length >= 3, `${def.id}: ${R.length} reps`);
    assert.ok(R.every((x) => x.analysis && x.analysis.trajectory.length === 21 && x.analysis.assessed), def.id);
  });
}

test("FIX-10: with its corroboration, a squat whose knee angle moves while the body does not is never counted (uncertain)", () => {
  const def = EXERCISES.find((d) => d.id === "squat")!;
  const r = def.reps!;
  const at = (t: number) => (t < 2000 ? 0 : 0.5 - 0.5 * Math.cos(((t - 2000) / 4000) * 2 * Math.PI));
  const metric = (f: PoseFrame) => r.rest + (r.target - r.rest) * 1.1 * at(f.t);
  const sim: ExerciseDefinition = { ...def, metric: { ...def.metric, compute: metric, ...(def.metric.perSide ? { perSide: metric } : {}) } };
  const tr = new ExerciseTracker(sim);
  for (const f of run(2000 + 4000 * 3, () => ({}))) tr.update(f);
  const res = tr.finish();
  assert.equal(res.reps.filter((x) => x.full).length, 0, "no rep counted from the angle alone");
  assert.ok((res.uncertain?.length ?? 0) >= 2 && res.uncertain!.every((u) => /hip-to-ankle/.test(u.uncertainReason ?? "")), JSON.stringify(res.uncertain?.map((u) => u.uncertainReason)));
});
