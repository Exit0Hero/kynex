// Fast reps attempt 3 (docs/camera-evidence/2026-12-20_rep-duration-criteria.md, RD-4).
// Brisk squats (a full down-and-up in about 1.3 s, as in the labelled Drive clip "Squat (7)") count; a short spike,
// a brisk one-knee bend and a brisk bend while the body moves across the picture do not.
import assert from "node:assert/strict";
import { test } from "node:test";
import { getExercise } from "../src/exercises/index.ts";
import { framingFor } from "../src/index.ts";
import { ExerciseTracker } from "../src/tracker.ts";
import type { PoseFrame } from "../src/types.ts";
import { makeFrame } from "./synthetic.ts";

const squat = getExercise("squat")!;

function run(frames: PoseFrame[], app: boolean) {
  const tr = new ExerciseTracker(squat, app ? { placement: true, framing: framingFor(squat) } : {});
  for (const f of frames) tr.update(f);
  const reps = tr.finish().reps;
  return { full: reps.filter((r) => r.full).length, partial: reps.filter((r) => !r.full).length };
}

/**
 * Standing 2.5 s, then `n` cycles of `cycleMs` (0 -> 90 -> 0 degrees of knee flexion), `pauseMs` standing between.
 * `pos` counts completed cycles (fractional during a cycle), for movement across the picture.
 */
function session(fps: number, n: number, cycleMs: number, pauseMs: number, frame: (t: number, flex: number, pos: number) => PoseFrame) {
  const frames: PoseFrame[] = [];
  const dt = 1000 / fps;
  let t = 0;
  for (; t < 2500; t += dt) frames.push(frame(t, 0, 0));
  for (let k = 0; k < n; k++) {
    const t0 = t;
    for (; t < t0 + cycleMs; t += dt) {
      const u = (t - t0) / cycleMs;
      frames.push(frame(t, 90 * (1 - Math.cos(2 * Math.PI * u)) / 2, k + u));
    }
    const t1 = t;
    for (; t < t1 + pauseMs; t += dt) frames.push(frame(t, 0, k + 1));
  }
  for (const t1 = t; t < t1 + 1500; t += dt) frames.push(frame(t, 0, n));
  return frames;
}

/** Moves every landmark sideways (image x) by `dx`. */
function shifted(f: PoseFrame, dx: number): PoseFrame {
  return { ...f, image: f.image.map((q) => ({ ...q, x: q.x + dx })) };
}

for (const fps of [15, 30])
  for (const app of [false, true]) {
    const tag = `(${fps} fps, ${app ? "app" : "plain"})`;

    test(`fast reps: 6 brisk squats of 1.3 s with 1 s pauses -> 6 full ${tag}`, () => {
      const r = run(session(fps, 6, 1300, 1000, (t, flex) => makeFrame(t, { kneeFlex: flex })), app);
      assert.equal(r.full, 6, `full ${r.full} partial ${r.partial}`);
    });

    test(`fast reps: a 250 ms spike to a deep squat counts nothing ${tag}`, () => {
      const r = run(session(fps, 3, 250, 2000, (t, flex) => makeFrame(t, { kneeFlex: flex })), app);
      assert.equal(r.full + r.partial, 0, `full ${r.full} partial ${r.partial}`);
    });

    test(`fast reps: brisk one-knee bends (a step) count nothing ${tag}`, () => {
      // The left knee stays nearly straight while the right knee bends through the whole range.
      const r = run(session(fps, 4, 900, 1000, (t, flex) => makeFrame(t, { kneeFlex: flex * 0.15, kneeFlexR: flex })), app);
      assert.equal(r.full + r.partial, 0, `full ${r.full} partial ${r.partial}`);
    });

    test(`fast reps: brisk bends while the body crosses the picture count nothing ${tag}`, () => {
      // Each 0.9 s bend moves the whole body 0.25 of the picture width (walking), then it stands where it got to.
      const r = run(session(fps, 3, 900, 1000, (t, flex, pos) => shifted(makeFrame(t, { kneeFlex: flex }), pos * 0.25 - 0.3)), app);
      assert.equal(r.full + r.partial, 0, `full ${r.full} partial ${r.partial}`);
    });
  }
