/**
 * Phase 3 EX1-EX2 (CAMERA_ROADMAP.md, frozen in 34511bc): the movement analysis on seated knee extension, glute bridge and
 * forward lunge. SIMULATED side-view stick figures (side-synthetic.ts): engine logic and timing only, no accuracy claim.
 * No threshold of these exercises is changed; their draft targets are used as they are.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { getExercise } from "../src/exercises/index.ts";
import { joint } from "../src/exercises/helpers.ts";
import { ExerciseTracker, type RepRecord, type TrackerEvent, type TrackerOptions } from "../src/tracker.ts";
import type { PoseFrame } from "../src/types.ts";
import { bridge, lunge, seated } from "./side-synthetic.ts";

function feed(id: string, frames: PoseFrame[], opts: TrackerOptions = {}) {
  const tr = new ExerciseTracker(getExercise(id)!, opts);
  const events: (TrackerEvent & { at: number })[] = [];
  for (const f of frames) for (const e of tr.update(f)) events.push({ ...e, at: f.t });
  return { events, reps: tr.finish().reps };
}
const gen = (ms: number, fps: number, make: (t: number) => PoseFrame) => {
  const out: PoseFrame[] = [];
  for (let t = 0; t <= ms; t += 1000 / fps) out.push(make(t));
  return out;
};
/** 0 for 1.5 s, then cycles of 1 s up, `holdMs` at the top, 1 s down, 1 s rest (cosine ramps). */
function lift(t: number, holdMs: number): number {
  if (t < 1500) return 0;
  const u = (t - 1500) % (3000 + holdMs);
  const ramp = (x: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, x)));
  return u < 1000 ? ramp(u / 1000) : u < 1000 + holdMs ? 1 : ramp((2000 + holdMs - u) / 1000);
}
const N = 3;
const kneeExt = (fps: number, moving: "left" | "right") =>
  gen(1500 + 5000 * N, fps, (t) => { const k = 90 + 80 * lift(t, 2000); return moving === "left" ? seated(t, k, 90) : seated(t, 90, k); });
const bridges = (fps: number) => gen(1500 + 5000 * N, fps, (t) => bridge(t, 0.18 * lift(t, 2000), 0.14 * lift(t, 2000)));
const SEQ = ["right", "right", "left"] as const;
const lunges = (fps: number) =>
  gen(1500 + 3000 * SEQ.length, fps, (t) => {
    if (t < 1500) return lunge(t, "right", 0);
    const k = Math.min(SEQ.length - 1, Math.floor((t - 1500) / 3000));
    return lunge(t, SEQ[k]!, lift(t, 0) * 0.6);
  });

function checkAnalysis(r: RepRecord, label: string) {
  const a = r.analysis;
  assert.ok(a, `${label}: analysis present`);
  assert.equal(a.counted, r.full, `${label}: counted = full`);
  assert.equal(a.movement.depth, a.movement.reachedFull && a.movement.heldEnough ? "full" : "partial", label);
  assert.equal(a.depth, Math.round(r.progress * 1000) / 1000, label);
  assert.deepEqual(a.form.faults, r.faults, label);
  const { outMs, peakMs, returnMs } = a.phases!;
  assert.ok(outMs >= 0 && peakMs >= 0 && returnMs >= 0, label);
  assert.ok(Math.abs(outMs + peakMs + returnMs - (r.endMs - r.startMs)) <= 1, `${label}: phases add up to the rep`);
  assert.equal(a.trajectory.length, 21, label);
  assert.equal(a.confidence.level, "ok", `${label}: clean synthetic frames`);
  assert.ok(a.rom.excursion !== null && a.rom.excursion > 0, `${label}: excursion from rest`);
}

for (const fps of [30, 15]) {
  test(`EX1: knee extension, glute bridge and lunge reps all carry the analysis (DF2, PH1, TR1, CF1) (${fps} fps)`, () => {
    const cases: [string, PoseFrame[], TrackerOptions][] = [
      ["seated-knee-extension", kneeExt(fps, "left"), { side: "left" }],
      ["glute-bridge", bridges(fps), {}],
      ["forward-lunge", lunges(fps), {}],
    ];
    for (const [id, frames, opts] of cases) {
      const { reps } = feed(id, frames, opts);
      assert.equal(reps.length, id === "forward-lunge" ? SEQ.length : N, `${id}: ${reps.length} reps`);
      assert.ok(reps.every((r) => r.full), `${id}: all full ${JSON.stringify(reps.map((r) => [r.full, r.faults, Math.round(r.heldMs)]))}`);
      reps.forEach((r, k) => checkAnalysis(r, `${id} rep ${k + 1}`));
    }
  });

  test(`EX2 (LR3): glute bridge reps record each side's hip-angle extreme (${fps} fps)`, () => {
    const frames = bridges(fps);
    const { reps } = feed("glute-bridge", frames);
    assert.equal(reps.length, N);
    for (const r of reps) {
      const inRep = frames.filter((f) => f.t >= r.startMs && f.t <= r.endMs);
      const most = (s: "left" | "right") => Math.max(...inRep.map((f) => joint(f, s, "Shoulder", "Hip", "Knee")!));
      const sides = r.analysis!.sides!;
      assert.ok(Math.abs(sides.left! - most("left")) < 0.5 && Math.abs(sides.right! - most("right")) < 0.5, JSON.stringify({ sides, l: most("left"), r: most("right") }));
      assert.ok(sides.left! > sides.right! + 3, "the higher hip is the left one");
    }
  });
}

test("EX2 (LR1): seated knee extension, the other leg moving alone: reported as wrong side, not counted", () => {
  const own = feed("seated-knee-extension", kneeExt(30, "left"), { side: "left" });
  assert.equal(own.reps.filter((r) => r.full).length, N, "control");
  assert.ok(own.reps.every((r) => r.analysis!.sideCheck!.mismatch === false && r.analysis!.sideCheck!.moved === "left"));
  assert.equal(own.events.filter((e) => e.type === "wrong-side").length, 0);
  const wrong = feed("seated-knee-extension", kneeExt(30, "right"), { side: "left" });
  assert.equal(wrong.reps.length, 0, "not counted");
  const ws = wrong.events.filter((e) => e.type === "wrong-side");
  assert.equal(ws.length, N, "each movement of the other leg reported once");
  assert.ok(ws.every((e) => e.type === "wrong-side" && e.expected === "left" && e.moved === "right"));
});

test("EX2 (LR2): lunges led by the right, right, then left leg: the second is flagged as the same side again; counting unchanged", () => {
  const { reps } = feed("forward-lunge", lunges(30));
  assert.deepEqual(reps.map((r) => r.side), [...SEQ]);
  assert.deepEqual(reps.map((r) => r.analysis!.sideCheck!.sameAsPrevious), [false, true, false]);
  assert.ok(reps.every((r) => r.full && r.analysis!.sideCheck!.mismatch === false));
});
