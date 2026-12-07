/**
 * Phase 3 movement foundation (CAMERA_ROADMAP.md, frozen criteria SR3-SR4, DF2, PH1-PH3, TR1-TR2, CF1-CF2, LR1-LR3,
 * HD1). Synthetic poses (SIMULATED): they test the engine's logic and timing, not accuracy on real people.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { getExercise } from "../src/exercises/index.ts";
import { LM } from "../src/landmarks.ts";
import { ExerciseTracker, STEPPING_TEST_LIMIT, type RepRecord, type TrackerEvent, type TrackerOptions } from "../src/tracker.ts";
import type { PoseFrame } from "../src/types.ts";
import { makeFrame, run, wave } from "./synthetic.ts";

function feed(id: string, frames: PoseFrame[], opts: TrackerOptions = {}) {
  const tr = new ExerciseTracker(getExercise(id)!, opts);
  const events: (TrackerEvent & { at: number })[] = [];
  const phases: string[] = [];
  for (const f of frames) {
    for (const e of tr.update(f)) events.push({ ...e, at: f.t });
    const ph = tr.snapshot().phase ?? "rest";
    if (phases[phases.length - 1] !== ph) phases.push(ph);
  }
  return { events, reps: tr.finish().reps, phases };
}
const counts = (reps: RepRecord[]) => ({ full: reps.filter((r) => r.full).length, partial: reps.filter((r) => !r.full).length });

/** Squat: 1.5 s standing, then reps of 1.0 s down (linear to 90 deg), 0.6 s at the bottom, 1.0 s up, 1.5 s standing. */
const CYCLE = 4100;
function flexAt(t: number): number {
  if (t < 1500) return 0;
  const u = (t - 1500) % CYCLE;
  return u < 1000 ? (u / 1000) * 90 : u < 1600 ? 90 : u < 2600 ? ((2600 - u) / 1000) * 90 : 0;
}
const squats = (fps: number, n = 3) => run(1500 + CYCLE * n, (t) => ({ kneeFlex: flexAt(t) }), fps);

/** Analytic phase times of the first rep (1 ms steps): progress = (168 - (180 - flex)) / 68, window 0.08 of the peak. */
function analytic() {
  const p = (t: number) => (168 - (180 - flexAt(t))) / 68;
  const peak = p(1500 + 1000);
  let start = 0, a = 0, b = 0, end = 0;
  for (let t = 1500; t < 1500 + CYCLE; t++) {
    if (!start && p(t) >= 0.35) start = t;
    if (!a && p(t) >= peak - 0.08) a = t;
    if (p(t) >= peak - 0.08) b = t;
    if (start && b && !end && t > b && p(t) <= 0.15) end = t;
  }
  return { outMs: a - start, peakMs: b - a, returnMs: end - b };
}

for (const fps of [30, 15]) {
  const frame = 1000 / fps;

  test(`DF2/PH1/TR1: every rep carries movement, depth, form, counted, phases and a 21-point trajectory (${fps} fps)`, () => {
    const { reps } = feed("squat", squats(fps));
    assert.equal(reps.length, 3);
    for (const r of reps) {
      const a = r.analysis!;
      assert.equal(a.counted, r.full);
      assert.equal(a.movement.depth, "full");
      assert.equal(a.depth, Math.round(r.progress * 1000) / 1000);
      assert.deepEqual(a.form.faults, r.faults);
      const { outMs, peakMs, returnMs } = a.phases!;
      assert.ok(outMs >= 0 && peakMs >= 0 && returnMs >= 0);
      assert.ok(Math.abs(outMs + peakMs + returnMs - (r.endMs - r.startMs)) <= 1, "phases add up to the rep");
      assert.equal(a.trajectory.length, 21);
      // The metric falls in a squat: no trajectory point below the rep's peak (its lowest knee angle).
      assert.ok(Math.min(...a.trajectory) >= r.peak - 0.05, `${Math.min(...a.trajectory)} vs ${r.peak}`);
    }
  });

  test(`PH2/HD1: phase times within one frame of the analytic values (${fps} fps)`, () => {
    const want = analytic();
    for (const r of feed("squat", squats(fps)).reps) {
      const got = r.analysis!.phases!;
      for (const k of ["outMs", "peakMs", "returnMs"] as const)
        assert.ok(Math.abs(got[k] - want[k]) <= frame + 1, `${k}: ${got[k]} vs ${want[k]} (frame ${frame.toFixed(0)} ms)`);
    }
  });

  test(`PH3: live phase goes rest, out, peak, return for every rep (${fps} fps)`, () => {
    const { phases } = feed("squat", squats(fps));
    assert.deepEqual(phases, ["rest", ...Array(3).fill(["out", "peak", "return", "rest"]).flat()]);
  });

  test(`TR2: excursion from the person's own rest is within 5 deg of the generated 90 deg (${fps} fps)`, () => {
    const { reps } = feed("squat", squats(fps));
    for (const r of reps) {
      const rom = r.analysis!.rom;
      assert.ok(rom.rest !== null && Math.abs(rom.rest - 180) < 1, `rest ${rom.rest}`);
      assert.ok(rom.excursion !== null && Math.abs(rom.excursion - 90) <= 5, `excursion ${rom.excursion}`);
      assert.ok(rom.ofSessionBest !== null && rom.ofSessionBest <= 1);
    }
  });

  test(`CF1: reps seen through unreliable ankle landmarks are flagged low confidence, and still counted (${fps} fps)`, () => {
    const clean = feed("squat", squats(fps)).reps;
    assert.ok(clean.every((r) => r.analysis!.confidence.level === "ok"), "clean reps ok");
    // Ankles at visibility 0.3 while the knees are bent: tracking continues (its gate is 0.2), the analysis distrusts them.
    const dim = squats(fps).map((f) =>
      flexAt(f.t) > 20 ? { ...f, image: f.image.map((p, i) => (i === LM.leftAnkle || i === LM.rightAnkle ? { ...p, visibility: 0.3 } : p)) } : f,
    );
    const reps = feed("squat", dim).reps;
    assert.deepEqual(counts(reps), counts(clean), "counting unchanged");
    assert.ok(reps.every((r) => r.analysis!.confidence.level === "low" && r.analysis!.confidence.seen < 0.8), JSON.stringify(reps.map((r) => r.analysis!.confidence)));
    // A 600 ms gap in delivery inside a rep: low.
    const gap = squats(fps).filter((f) => !(f.t > 1500 + 1100 && f.t < 1500 + 1700));
    const g = feed("squat", gap).reps[0]!.analysis!.confidence;
    assert.ok(g.maxGapMs > 500 && g.level === "low", JSON.stringify(g));
  });

  test(`LR3: squat reps record each knee's extreme (${fps} fps)`, () => {
    for (const r of feed("squat", squats(fps)).reps) {
      const s = r.analysis!.sides!;
      assert.ok(s.left !== null && s.right !== null && Math.abs(s.left - 90) < 2 && Math.abs(s.right - 90) < 2, JSON.stringify(s));
    }
  });

  /* ------------------------------ SR3 / SR4: stepping rule against legitimate squats ------------------------------ */

  const noFeet = { overrides: { reps: { plantedFeet: 0 } } };
  const ruleOn = { overrides: { reps: { plantedFeet: STEPPING_TEST_LIMIT } } };
  const H = (() => { const f = makeFrame(0); return (f.image[27]!.y + f.image[28]!.y) / 2 - (f.image[11]!.y + f.image[12]!.y) / 2; })();
  const waveSquats = (n = 5) => run(1500 + 2500 * n, (t) => ({ kneeFlex: t < 1500 ? 0 : wave((t - 1500) % 2500, 0, 90, 2500) }), fps);
  const sameWithRule = (frames: PoseFrame[], label: string) => {
    const on = counts(feed("squat", frames, ruleOn).reps), off = counts(feed("squat", frames, noFeet).reps);
    assert.ok(off.full >= 4, `${label}: control ${JSON.stringify(off)}`);
    assert.deepEqual(on, off, label);
  };

  test(`SR3: camera rolled +-10 deg and the person at 0.6x and 1.4x size: no rep lost (${fps} fps)`, () => {
    for (const deg of [-10, 10]) {
      const c = Math.cos((deg * Math.PI) / 180), s = Math.sin((deg * Math.PI) / 180);
      sameWithRule(waveSquats().map((f) => ({ ...f, image: f.image.map((p) => ({ ...p, x: 0.5 + (p.x - 0.5) * c - (p.y - 0.5) * s, y: 0.5 + (p.x - 0.5) * s + (p.y - 0.5) * c })) })), `roll ${deg}`);
    }
    // Size about the feet (closer to or farther from the phone, feet staying in the picture).
    for (const k of [0.6, 1.4]) sameWithRule(waveSquats().map((f) => ({ ...f, image: f.image.map((p) => ({ ...p, x: 0.5 + (p.x - 0.5) * k, y: 0.93 + (p.y - 0.93) * k })) })), `scale ${k}`);
  });

  test(`SR4: ankle landmarks jumping 0.3 body heights for 200 ms, or absent for 300 ms, at the bottom: no rep lost (${fps} fps)`, () => {
    const atBottom = (t: number, ms: number) => t > 1500 && Math.abs(((t - 1500) % 2500) - 1250) < ms / 2;
    const ankles = (f: PoseFrame, fn: (p: PoseFrame["image"][number]) => PoseFrame["image"][number]) => ({ ...f, image: f.image.map((p, i) => (i === LM.leftAnkle || i === LM.rightAnkle ? fn(p) : p)) });
    sameWithRule(waveSquats().map((f) => (atBottom(f.t, 200) ? ankles(f, (p) => ({ ...p, y: p.y - 0.3 * H, x: p.x + 0.1 * H })) : f)), "jump");
    sameWithRule(waveSquats().map((f) => (atBottom(f.t, 300) ? ankles(f, (p) => ({ ...p, presence: 0 })) : f)), "absent");
    // ...and the same at the very end of a rep (the 022 diagonal case): a one-frame jump while standing back up.
    sameWithRule(waveSquats().map((f) => (f.t > 1500 && Math.abs(((f.t - 1500) % 2500) - 2150) < frame / 2 ? ankles(f, (p) => ({ ...p, y: p.y - 0.33 * H })) : f)), "end jump");
  });
}

/* ------------------------------ CF2: no form feedback from uncertain landmarks ------------------------------ */

test("CF2: a trunk lean seen only through landmarks scored absent gives no fault cue; the same lean seen gives cues", () => {
  // Shoulder shrugs with a sideways hip shift held at the top (as in framerate.test.ts).
  const lift = (t: number) => {
    if (t < 2000) return 0;
    const u = (t - 2000) % 2500;
    return u < 400 ? (u / 400) * 0.08 : u < 1500 ? 0.08 : u < 1900 ? ((1900 - u) / 400) * 0.08 : 0;
  };
  const frames = (absent: boolean) =>
    run(2000 + 2500 * 3, () => ({})).map((f) => {
      const image = f.image.map((p) => ({ ...p }));
      const u = (f.t - 2000) % 2500;
      const lean = f.t >= 2000 && u >= 500 && u < 1300;
      for (const i of [LM.leftShoulder, LM.rightShoulder]) image[i]!.y -= lift(f.t);
      for (const i of [LM.leftHip, LM.rightHip]) {
        image[i]!.y = 0.55;
        image[i]!.x += lean ? 0.2 : 0;
        if (absent && lean) image[i]!.presence = 0.1;
      }
      return { ...f, image };
    });
  const seen = feed("shoulder-shrug", frames(false));
  assert.ok(seen.events.some((e) => e.type === "fault"), "control: the lean is cued when seen");
  const unseen = feed("shoulder-shrug", frames(true));
  assert.ok(!unseen.events.some((e) => e.type === "fault"), "no cue from landmarks scored absent");
  assert.ok(unseen.reps.every((r) => !r.faults.includes("trunk-side-lean")));
});

/* ------------------------------ LR1 / LR2: left and right ------------------------------ */

test("LR1: one-arm set, the other arm raised alone: reported as wrong side, not counted; both arms, the other higher: flagged", () => {
  const raise = (side: "L" | "R", both = false) =>
    run(1500 + 3000 * 3, (t) => {
      const a = t < 1500 ? 0 : wave((t - 1500) % 3000, 0, 150, 3000);
      return { turn: 80, abdL: side === "L" ? a : both ? a * 0.6 : 0, abdR: side === "R" ? a : both ? a * 0.6 : 0 };
    });
  const own = feed("shoulder-flexion", raise("L"), { side: "left" });
  assert.ok(counts(own.reps).full >= 2, `control ${JSON.stringify(counts(own.reps))}`);
  assert.ok(own.reps.every((r) => r.analysis!.sideCheck!.mismatch === false));
  const wrong = feed("shoulder-flexion", raise("R"), { side: "left" });
  assert.equal(wrong.reps.length, 0, "not counted");
  assert.ok(wrong.events.filter((e) => e.type === "wrong-side").length >= 2, "reported");
  const both = feed("shoulder-flexion", raise("R", true), { side: "left" });
  assert.ok(both.reps.length >= 2 && both.reps.every((r) => r.analysis!.sideCheck!.mismatch && r.analysis!.sideCheck!.moved === "right"), JSON.stringify(both.reps.map((r) => r.analysis!.sideCheck)));
});

test("LR2: alternating arms R, R, L: the second rep is flagged as the same side again; counting unchanged", () => {
  const seq = ["R", "R", "L"];
  const frames = run(1500 + 3000 * 3, (t) => {
    if (t < 1500) return {};
    const k = Math.floor((t - 1500) / 3000), a = wave((t - 1500) % 3000, 0, 150, 3000);
    return seq[k] === "L" ? { abdL: a } : { abdR: a };
  });
  const { reps } = feed("shoulder-abduction", frames);
  assert.deepEqual(reps.map((r) => r.side), ["right", "right", "left"]);
  assert.deepEqual(reps.map((r) => r.analysis!.sideCheck!.sameAsPrevious), [false, true, false]);
  assert.deepEqual(counts(reps), { full: 3, partial: 0 });
});

/* ------------------------------ D-FORM-1: trunk side lean and the camera angle ------------------------------ */

for (const fps of [30, 15]) {
  test(`DFM4: a real side lean seen from the front is a fault; a forward lean seen from 35 deg is not judged (${fps} fps)`, async () => {
    const { trunkLean } = await import("../src/exercises/helpers.ts");
    const flex = (t: number) => (t < 1500 ? 0 : wave((t - 1500) % 2500, 0, 90, 2500));
    const sq = (o: (k: number) => object) => run(1500 + 2500 * 4, (t) => ({ kneeFlex: flex(t), ...o(flex(t)) }), fps);
    const lean = (r: RepRecord) => r.faults.includes("trunk-side-lean");
    const unassessed = (r: RepRecord) => (r.unassessed ?? []).includes("trunk-side-lean");
    // (a) control: 15 deg sideways lean (limit 12) while bent, facing the camera.
    const a = feed("squat", sq((k) => ({ trunkSide: k > 20 ? 15 : 0 }))).reps;
    assert.ok(a.length >= 3 && a.every(lean), `side lean: ${JSON.stringify(a.map((r) => r.faults))}`);
    // (b) 40 deg forward lean, facing the camera: no fault, assessed.
    const b = feed("squat", sq((k) => ({ trunkFwd: (40 * k) / 90 }))).reps;
    assert.ok(b.length >= 3 && b.every((r) => !lean(r) && !unassessed(r)), JSON.stringify(b.map((r) => [r.faults, r.unassessed])));
    // (c) the same forward lean seen with the body turned 35 deg: the picture shows a lean over the limit...
    const c = sq((k) => ({ trunkFwd: (40 * k) / 90, turn: 35 }));
    const deepest = c.reduce((x, f) => (Math.abs(trunkLean(f)) > Math.abs(trunkLean(x)) ? f : x));
    assert.ok(Math.abs(trunkLean(deepest)) > 12, `picture lean ${trunkLean(deepest).toFixed(1)}: the case shows the defect`);
    // ...but the check is not judged there: no fault, reported unassessed, reps counted as before for an unassessed check.
    const cr = feed("squat", c).reps;
    assert.ok(cr.length >= 3 && cr.every((r) => !lean(r) && unassessed(r) && r.full), JSON.stringify(cr.map((r) => [r.full, r.faults, r.unassessed])));
  });
}
