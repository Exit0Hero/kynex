/**
 * Defect A, attempt 3: tracking recovery (owner's requirement, 11 Dec 2026; CAMERA_ROADMAP.md, "Defect A, attempt 3").
 * Criteria frozen BEFORE any candidate was written; the tests are not to be changed to make a candidate pass.
 *
 * The problem: after a tracking gap (TRACKING_GAP_MS) or a re-placement, a rep may start only once a frame in the rest
 * zone (progress <= the exercise's exit level + the learned resting value) is seen. The resting value is learned only from
 * frames already in that zone, so a person who stands with slightly bent knees (found on a recorded squat video, standing
 * at progress 0.17-0.23 against an exit level of 0.15) is never counted again after any interruption.
 *
 * The engine learns the resting value from 1 s of steady standing (up to restAdapt), so the failure needs what the video
 * showed: a resting value learned at one posture, then continuous reps that return only part-way, never steady for 1 s.
 * Synthetic people (SIMULATED: engine logic and timing only, no accuracy claim), each: posture at the start (held
 * 2.5 s), posture between reps, pause between reps:
 * - "straight": 0 / 0 degrees, 1.4 s pause (the case the existing rule was built for);
 * - "steadyBent": 27 / 27 degrees, 1.4 s pause;
 * - "drift": 0 / 27 degrees, 0.4 s pause (the recorded video's pattern: progress 0 at the start, 0.17-0.23 between reps);
 * - "restricted": 40 / 40 degrees, 0.4 s pause (knees never straighter than 40 degrees, continuous reps);
 * - "restrictedDrift": 30 / 42 degrees, 0.4 s pause (stiffens during the set; the stiffest drift the current engine
 *   counts without any interruption: 30 / 45 is not counted even uninterrupted, a separate limitation outside defect A).
 * Every timeline ends with 1.5 s at the between-rep posture (the last rep needs its return seen).
 * Walking out/in and a different person are modelled by moving and rescaling the image landmarks of the synthetic pose.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { getExercise } from "../src/exercises/index.ts";
import { framingFor } from "../src/index.ts";
import { ExerciseTracker, type TrackerEvent } from "../src/tracker.ts";
import type { PoseFrame } from "../src/types.ts";
import { makeFrame } from "./synthetic.ts";

const squatDef = getExercise("squat")!;
type Opts = "plain" | "app";
function feed(frames: PoseFrame[], opts: Opts) {
  const tr = new ExerciseTracker(squatDef, opts === "app" ? { placement: true, framing: framingFor(squatDef) } : {});
  const events: (TrackerEvent & { at: number })[] = [];
  for (const f of frames) for (const e of tr.update(f)) events.push({ ...e, at: f.t });
  const reps = tr.finish().reps;
  return { events, reps, full: reps.filter((r) => r.full).length, partial: reps.filter((r) => !r.full).length };
}

const PEOPLE = {
  straight: { init: 0, top: 0, pause: 1400 },
  steadyBent: { init: 27, top: 27, pause: 1400 },
  drift: { init: 0, top: 27, pause: 400 },
  restricted: { init: 40, top: 40, pause: 400 },
  restrictedDrift: { init: 30, top: 42, pause: 400 },
} as const;
type Who = keyof typeof PEOPLE;
/** One squat from and back to `s`: 1 s down to 95, 0.6 s at the bottom, 1 s up, then the pause at `s`. */
const cycle = (s: number, u: number) => (u < 1000 ? s + (u / 1000) * (95 - s) : u < 1600 ? 95 : u < 2600 ? s + ((2600 - u) / 1000) * (95 - s) : s);
const lenOf = (who: Who) => 2600 + PEOPLE[who].pause;

/** A timeline of segments: init / stand (ms, at the start / between-rep posture), squats (n), gone (ms, no frames), custom. */
type Seg =
  | { init: number }
  | { stand: number }
  | { squats: number }
  | { gone: number }
  | { custom: number; flex: (u: number) => number; dx?: (u: number) => number; scale?: number };
function timeline(who: Who, segs: Seg[], fps: number, person2From = Infinity, scale2 = 0.7) {
  const s = PEOPLE[who].top;
  const C = lenOf(who);
  const frames: PoseFrame[] = [];
  const gaps: [number, number][] = [];
  let t0 = 0;
  for (const g of segs) {
    const dur = "init" in g ? g.init : "stand" in g ? g.stand : "squats" in g ? g.squats * C : "gone" in g ? g.gone : g.custom;
    if ("gone" in g) gaps.push([t0, t0 + dur]);
    else
      for (let u = 0; u < dur; u += 1000 / fps) {
        const t = t0 + u;
        const flex = "init" in g ? PEOPLE[who].init : "stand" in g ? s : "squats" in g ? cycle(s, u % C) : g.flex(u);
        let f = makeFrame(t, { kneeFlex: flex });
        const dx = "custom" in g && g.dx ? g.dx(u) : 0;
        const sc = t >= person2From ? scale2 : "custom" in g && g.scale ? g.scale : 1;
        if (dx || sc !== 1) f = moved(f, dx, sc);
        frames.push(f);
      }
    t0 += dur;
  }
  for (let u = 0; u < 1500; u += 1000 / fps) frames.push(makeFrame(t0 + u, { kneeFlex: s }));
  return { frames, gaps, end: t0 + 1500 };
}
/** The same pose shifted sideways by dx (image widths) and scaled about the picture centre (a different-sized person). */
function moved(f: PoseFrame, dx: number, sc: number): PoseFrame {
  return {
    ...f,
    image: f.image.map((p) => ({ ...p, x: 0.5 + (p.x - 0.5) * sc + dx, y: 0.5 + (p.y - 0.5) * sc, visibility: p.x + dx > 1.02 || p.x + dx < -0.02 ? 0.05 : p.visibility })),
    world: f.world.map((p) => ({ ...p, x: p.x * sc, y: p.y * sc, z: p.z * sc })),
  };
}
/** Deterministic landmark jitter (pseudo-random, seeded), image units. */
function jitter(frames: PoseFrame[], amp: number, seed = 7) {
  let x = seed;
  const rnd = () => ((x = (x * 1103515245 + 12345) % 2147483648) / 2147483648) * 2 - 1;
  return frames.map((f) => ({ ...f, image: f.image.map((p) => ({ ...p, x: p.x + rnd() * amp, y: p.y + rnd() * amp })) }));
}
const WHO = Object.keys(PEOPLE) as Who[];
const OPTS: Opts[] = ["plain", "app"];
const FPS = [15, 30];
/** A walk: one knee bends and straightens (0..45 degrees, 1 s steps). */
const walkFlex = (s: number) => (u: number) => s + 45 * Math.abs(Math.sin((u / 1000) * Math.PI));

for (const fps of FPS)
  for (const opts of OPTS) {
    const tag = `(${fps} fps, ${opts})`;

    for (const who of WHO) {
      // Control: every person here is counted correctly without any interruption by the engine before attempt 3, so the
      // tests below isolate recovery.
      test(`A3-C ${who}: 6 squats without interruption -> 6 ${tag}`, () => {
        const r = feed(timeline(who, [{ init: 2500 }, { squats: 6 }], fps).frames, opts);
        assert.equal(r.full, 6, `full ${r.full} partial ${r.partial}`);
      });

      // A3-4, A3-5, A3-6, A3-8: resume after interruptions of every length.
      for (const gap of [1000, 1500, 3000, 5000, 20000, 60000])
        test(`A3-4/5/6/8 ${who}: 3 squats, ${gap} ms out of view, back and 3 squats -> 6 ${tag}`, () => {
          // Back in view and straight into squats (as in the video), with only the usual pause before the first.
          const { frames } = timeline(who, [{ init: 2500 }, { squats: 3 }, { gone: gap }, { stand: PEOPLE[who].pause }, { squats: 3 }], fps);
          const r = feed(frames, opts);
          assert.equal(r.full, 6, `full ${r.full} partial ${r.partial}`);
        });

      // A3-1, A3-2: walking out of view and back in counts nothing.
      test(`A3-1/2 ${who}: squats, walk out of view, gone 5 s, walk back in, stand -> only the squats count ${tag}`, () => {
        const s = PEOPLE[who].top;
            const C = lenOf(who);
        const { frames } = timeline(who, [
          { init: 2500 },
          { squats: 2 },
          { custom: 2000, flex: walkFlex(s), dx: (u) => (u / 2000) * 0.9 },
          { gone: 5000 },
          { custom: 2000, flex: walkFlex(s), dx: (u) => 0.9 - (u / 2000) * 0.9 },
          { stand: 3000 },
        ], fps);
        const r = feed(frames, opts);
        assert.equal(r.full, 2, `full ${r.full} partial ${r.partial}`);
      });

      // A3-3, A3-12: a rep interrupted by tracking loss of TRACKING_GAP_MS or more is not completed, in every phase;
      // the following genuine reps count.
      for (const [phase, at] of [["descending", 500], ["bottom", 1300], ["ascending", 2100]] as const)
        for (const gap of [1000, 1500, 3000, 10000])
          test(`A3-3/12 ${who}: rep interrupted ${gap} ms while ${phase} is not counted; 2 later squats count ${tag}`, () => {
            const s = PEOPLE[who].top;
            const C = lenOf(who);
            const { frames } = timeline(who, [
              { init: 2500 },
              { squats: 1 },
              { custom: at, flex: (u) => cycle(s, u) },
              { gone: gap },
              { custom: C - at, flex: (u) => cycle(s, u + at) },
              { stand: 1500 },
              { squats: 2 },
            ], fps);
            const r = feed(frames, opts);
            assert.equal(r.full, 3, `full ${r.full} partial ${r.partial}`);
          });

      // A3-7: brief occlusion inside reps does not create duplicates (and keeps the E2E1 behaviour: a 700 ms gap inside a rep
      // still counts that rep).
      for (const gap of [300, 700])
        test(`A3-7 ${who}: ${gap} ms occlusions inside each of 4 squats -> exactly 4 ${tag}`, () => {
          const s = PEOPLE[who].top;
            const C = lenOf(who);
          const segs: Seg[] = [{ init: 2500 }];
          for (let k = 0; k < 4; k++) segs.push({ custom: 1300, flex: (u) => cycle(s, u) }, { gone: gap }, { custom: C - 1300 - gap, flex: (u) => cycle(s, u + 1300 + gap) });
          const r = feed(timeline(who, segs, fps).frames, opts);
          assert.equal(r.full, 4, `full ${r.full} partial ${r.partial}`);
        });

      // A3-9: stationary landmark jitter, with interruptions, produces zero reps.
      test(`A3-9 ${who}: 40 s standing still with landmark jitter and 3 interruptions -> 0 reps ${tag}`, () => {
        const { frames } = timeline(who, [{ init: 8000 }, { gone: 1500 }, { stand: 8000 }, { gone: 5000 }, { stand: 8000 }, { gone: 20000 }, { stand: 10000 }], fps);
        const r = feed(jitter(frames, 0.004), opts);
        assert.equal(r.full + r.partial, 0, `full ${r.full} partial ${r.partial}`);
      });

      // Not the first pose after return: coming back with a glitchy deep reading, then standing, is not a rep.
      test(`A3-0 ${who}: return from a gap with 2 glitch frames reading 95, then standing -> no extra rep ${tag}`, () => {
        const s = PEOPLE[who].top;
            const C = lenOf(who);
        const { frames } = timeline(who, [{ init: 2500 }, { squats: 1 }, { gone: 3000 }, { custom: 2000 / fps + 1, flex: () => 95 }, { stand: 3000 }, { squats: 1 }], fps);
        const r = feed(frames, opts);
        assert.equal(r.full, 2, `full ${r.full} partial ${r.partial}`);
        void s;
      });

      // A3-14: nothing is invented while unobserved: no event inside a gap, no counted rep spanning one.
      test(`A3-14 ${who}: no event and no counted rep inside or across a 3 s gap mid-rep ${tag}`, () => {
        const s = PEOPLE[who].top;
            const C = lenOf(who);
        const { frames, gaps } = timeline(who, [{ init: 2500 }, { squats: 1 }, { custom: 1300, flex: (u) => cycle(s, u) }, { gone: 3000 }, { custom: C - 1300, flex: (u) => cycle(s, u + 1300) }, { stand: 1500 }, { squats: 1 }], fps);
        const r = feed(frames, opts);
        const [g0, g1] = gaps[0]!;
        assert.ok(!r.events.some((e) => e.at > g0 && e.at < g1), "event inside the gap");
        assert.ok(!r.reps.some((x) => x.full && x.startMs < g0 && x.endMs > g1), "counted rep spans the gap");
      });
    }

    // A3-13: a different person entering after a gap does not complete the previous person's cycle.
    for (const who of WHO)
      test(`A3-13 ${who}: patient at the bottom of a squat leaves; a different person appears and stands up -> not a rep ${tag}`, () => {
        const s = PEOPLE[who].top;
            const C = lenOf(who);
        const { frames } = timeline(who, [
          { init: 2500 },
          { squats: 1 },
          { custom: 1400, flex: (u) => cycle(s, u) },
          { gone: 2500 },
          { custom: 1000, flex: (u) => 95 - (u / 1000) * 95, scale: 0.7 },
          { custom: 3000, flex: () => 0, scale: 0.7 },
        ], fps);
        const r = feed(frames, opts);
        assert.equal(r.full, 1, `full ${r.full} partial ${r.partial}`);
      });
  }
