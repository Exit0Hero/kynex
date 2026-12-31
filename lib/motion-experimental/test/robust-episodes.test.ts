/** Sprint 3C: steadied joints, personal standing-still limit, and the off switch (docs/sprint-3c/ACCEPTANCE-CRITERIA.md). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { EpisodeFinder, ExerciseTracker, PoseSmoother, getExercise, type PoseFrame } from "../src/index.ts";
import { JointSteadier, RobustEpisodeFinder, STILL_SDS, jointJump } from "../src/measurement/robust.ts";
import { makeFrame } from "./synthetic.ts";

const DT = 1000 / 30;
const opts = { direction: 1 as const, minMs: 700, countRest: 30, countTarget: 150, countFull: 0.85 };
const wobble = (t: number) => 1.2 * Math.sin(t / 90) + 0.8 * Math.sin(t / 37);
/** `still` ms at rest, one bump of `size` over `ms`, then rest. */
function run(fd: EpisodeFinder, still: number, size: number, ms: number) {
  for (let t = 0; t < still + ms + 2500; t += DT) {
    const u = (t - still) / ms, v = 5 + wobble(t) + (u > 0 && u < 1 ? size * (0.5 - 0.5 * Math.cos(2 * Math.PI * u)) : 0);
    fd.push({ t, v, reason: null, confidence: 1, minVis: 1 });
  }
  return fd.snapshot();
}

test("a movement after standing still is measured and reliable; without the standing-still step it is never reliable", () => {
  const ok = run(new RobustEpisodeFinder("left", opts), 10_000, 40, 2000);
  assert.equal(ok.length, 1);
  assert.equal(ok[0]!.reliable, true);
  const early = run(new RobustEpisodeFinder("left", opts), 3000, 40, 2000);
  assert.equal(early.length, 1);
  assert.equal(early[0]!.status, "measured");
  assert.equal(early[0]!.reliable, false);
  assert.match(early[0]!.exclusions.join(), /standing-still/);
});

test("the limit comes from this person's own spread", () => {
  const fd = new RobustEpisodeFinder("left", opts);
  run(fd, 10_000, 0, 1000);
  const s = fd.standingStill;
  assert.equal(s.accepted, true);
  assert.ok(Math.abs(s.first! - STILL_SDS * s.spread!) < 1e-9 && s.limit! >= s.first!);
  assert.ok(fd.minReliable >= s.limit!);
});

test("a small brief swing is noise; the same size held longer, or a brief large one, is a movement", () => {
  assert.equal(run(new RobustEpisodeFinder("left", opts), 10_000, 9, 600).length, 0);
  assert.equal(run(new RobustEpisodeFinder("left", opts), 10_000, 11, 2500).length, 1);
  assert.equal(run(new RobustEpisodeFinder("left", opts), 10_000, 60, 900).length, 1);
});

test("a joint that jumps for one frame and comes straight back is recognised; a moving joint is not", () => {
  const p = (z: number) => ({ x: 0, y: 0, z, visibility: 1 });
  assert.equal(jointJump(p(0), p(0.25), p(0.02)), true);
  assert.equal(jointJump(p(0), p(0.12), p(0.24)), false);
  assert.equal(jointJump(p(0), p(0.05), p(0)), false);
});

test("steadying drops the jump, never shows a hidden joint, and does not mix people across a doubt", () => {
  const got = new Map<number, PoseFrame>();
  const st = new JointSteadier<null>((f, average) => { got.set(f.t, average); }, 300);
  const N = 40, clean = makeFrame(0, {}), elbow = 13, wrist = 15;
  for (let i = 0; i < N; i++) {
    const f = makeFrame(i * 33, {});
    if (i === 10) f.world[elbow] = { ...f.world[elbow]!, z: f.world[elbow]!.z + 0.25 };
    if (i >= 12 && i < 16) f.image[wrist] = { ...f.image[wrist]!, visibility: 0.1 };
    if (i >= 25) f.world = f.world.map((p) => ({ ...p, x: p.x + 1 }));
    st.push(f, null, i === 25);
  }
  st.flush();
  assert.equal(got.size, N);
  assert.ok(Math.abs(got.get(330)!.world[elbow]!.z - clean.world[elbow]!.z) < 1e-9);
  assert.equal(got.get(13 * 33)!.image[wrist]!.visibility, 0.1);
  assert.ok(Math.abs(got.get(24 * 33)!.world[elbow]!.x - clean.world[elbow]!.x) < 1e-9);
  assert.ok(Math.abs(got.get(25 * 33)!.world[elbow]!.x - clean.world[elbow]!.x - 1) < 1e-9);
});

test("off by default, and counting is the same with it on", () => {
  const session = (o: object) => {
    const tr = new ExerciseTracker(getExercise("squat")!, { peakRefinement: true, ...o }), fl = new PoseSmoother({ keepUnsmoothed: true });
    for (let t = 0; t < 22_000; t += DT) { const u = ((t - 10_000) % 4000) / 2500; tr.update(fl.apply(makeFrame(t, { kneeFlex: t > 10_000 && u < 1 ? 90 * (0.5 - 0.5 * Math.cos(2 * Math.PI * u)) : 0 }))); }
    return tr.finish();
  };
  const off = session({}), old = session({ measurementEpisodes: true }), on = session({ measurementEpisodes: true, robustEpisodes: true });
  assert.equal(off.measurement, undefined);
  const { measurement: a, ...oldRest } = old, { measurement: b, ...onRest } = on;
  assert.deepEqual(onRest, oldRest);
  assert.equal(b!.episodes.filter((e) => e.reliable).length, 3);
  for (const e of b!.episodes) assert.ok(Math.abs(e.activeRange! - 90) < 3, `range ${e.activeRange}`);
  assert.ok(a!.episodes.every((e) => !e.exclusions.some((x) => /standing-still/.test(x))));
});
