// Phase 3 (21 Dec 2026): a squat seen side-on is counted with the near knee measured in the picture plane, instead of
// pausing for the wrong view. Facing the camera nothing changes.
import assert from "node:assert/strict";
import { test } from "node:test";
import { getExercise } from "../src/exercises/index.ts";
import { framingFor } from "../src/index.ts";
import { ExerciseTracker } from "../src/tracker.ts";
import type { PoseFrame } from "../src/types.ts";
import { makeFrame } from "./synthetic.ts";

const squat = getExercise("squat")!;

function session(fps: number, turn: number, n: number): PoseFrame[] {
  const frames: PoseFrame[] = [];
  const dt = 1000 / fps;
  let t = 0;
  for (; t < 3000; t += dt) frames.push(makeFrame(t, { kneeFlex: 0, turn }));
  for (let k = 0; k < n; k++) {
    const t0 = t;
    for (; t < t0 + 2400; t += dt) frames.push(makeFrame(t, { kneeFlex: 90 * (1 - Math.cos((2 * Math.PI * (t - t0)) / 2400)) / 2, turn }));
    for (const t1 = t; t < t1 + 1200; t += dt) frames.push(makeFrame(t, { kneeFlex: 0, turn }));
  }
  return frames;
}

function run(frames: PoseFrame[], app: boolean) {
  const tr = new ExerciseTracker(squat, app ? { placement: true, framing: framingFor(squat) } : {});
  const events: string[] = [];
  for (const f of frames) for (const e of tr.update(f)) events.push(e.type === "fault" ? `fault:${(e as { rule?: { id: string } }).rule?.id ?? ""}` : e.type);
  const reps = tr.finish().reps;
  return { full: reps.filter((r) => r.full).length, partial: reps.filter((r) => !r.full).length, events };
}

for (const fps of [15, 30])
  for (const app of [false, true]) {
    const tag = `(${fps} fps, ${app ? "app" : "plain"})`;
    test(`side view: 4 squats seen side-on (turn 85) count 4, no wrong-view pause ${tag}`, () => {
      const r = run(session(fps, 85, 4), app);
      assert.equal(r.full, 4, `full ${r.full} partial ${r.partial}`);
      assert.ok(!r.events.includes("view"), "no view event");
    });
    test(`side view: facing the camera (turn 0) still counts 4 ${tag}`, () => {
      const r = run(session(fps, 0, 4), app);
      assert.equal(r.full, 4, `full ${r.full} partial ${r.partial}`);
    });
    test(`side view: no knee-valgus or side-lean cue side-on ${tag}`, () => {
      const r = run(session(fps, 85, 3), app);
      assert.ok(!r.events.some((e) => e.startsWith("fault:knee-valgus") || e.startsWith("fault:trunk-side-lean")), r.events.join(","));
    });
  }
