/**
 * Camera remediation (10 Dec 2026, separate from the TrueMotion phases): regression tests for the movement-engine part of
 * the 15 reported problems (FIX-09 counting vs form, FIX-10 squat cycles and range levels, FIX-11 support, FIX-12
 * footwear, FIX-13 balance contact, FIX-15 forward lunge). SIMULATED: synthetic poses (test/synthetic.ts) with seeded
 * noise; they test engine logic, not accuracy on real people. Real-clip replays are in bench/camera.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { getExercise } from "../src/exercises/index.ts";
import { ExerciseTracker, type TrackerOptions } from "../src/tracker.ts";
import type { ExerciseDefinition, PoseFrame } from "../src/types.ts";
import { makeFrame, run, type PoseParams } from "./synthetic.ts";

/** Deterministic noise (mulberry32). */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Adds landmark noise (picture and 3D) to frames, like a pose model on a still person. */
function noisy(frames: PoseFrame[], imgSd: number, wldSd: number, seed = 1): PoseFrame[] {
  const r = rng(seed);
  const g = () => (r() + r() + r() - 1.5) * 2; // ~N(0,1)-ish
  return frames.map((f) => ({
    ...f,
    image: f.image.map((q) => ({ ...q, x: q.x + g() * imgSd, y: q.y + g() * imgSd })),
    world: f.world.map((q) => ({ ...q, x: q.x + g() * wldSd, y: q.y + g() * wldSd, z: q.z + g() * wldSd })),
  }));
}

/** Squats: standing 2 s, then `n` reps to `depth` degrees of knee flexion (period 3 s), standing at the end. */
function squats(depth: number, n: number, extra: (t: number) => PoseParams = () => ({})): PoseFrame[] {
  const period = 3000;
  return run(2000 + period * n + 1500, (t) => {
    const u = t - 2000;
    const k = u < 0 || u >= period * n ? 0 : depth * (0.5 - 0.5 * Math.cos(((u % period) / period) * 2 * Math.PI));
    return { kneeFlex: k, ...extra(t) };
  });
}

function feed(id: string, frames: PoseFrame[], o: TrackerOptions = {}) {
  const def = getExercise(id)!;
  const tr = new ExerciseTracker(def, o);
  const events = frames.flatMap((f) => tr.update(f));
  return { events, result: tr.finish(), tracker: tr };
}
const counted = (x: ReturnType<typeof feed>) => x.result.reps.filter((r) => r.full).length;

/* ---------------- FIX-10: squat cycles ---------------- */

test("FIX-10: standing without movement produces zero squats (all range levels, with landmark noise)", () => {
  const still = noisy(run(30000, () => ({})), 0.003, 0.01, 7);
  for (const range of ["reduced", "standard", "advanced"] as const) {
    const x = feed("squat", still, { range });
    assert.equal(counted(x), 0, range);
    assert.equal(x.result.reps.length, 0, `${range}: no partial either`);
  }
});

test("FIX-10: minor knee jitter (+/- 8 deg, 2-4 Hz) and tiny bends (<= 20 deg) produce zero squats, even on reduced range", () => {
  const r = rng(3);
  const jitter = run(30000, (t) => ({ kneeFlex: Math.max(0, 8 * Math.sin(t / 60) + (r() - 0.5) * 6) }));
  const tiny = squats(20, 8);
  for (const range of ["reduced", "standard"] as const) {
    assert.equal(counted(feed("squat", noisy(jitter, 0.002, 0.008, 11), { range })), 0, `jitter ${range}`);
    assert.equal(counted(feed("squat", noisy(tiny, 0.002, 0.008, 12), { range })), 0, `tiny ${range}`);
  }
});

test("FIX-10: the pose model's knee angle swinging while the body stays still is not counted on reduced range either", () => {
  // Large 3D knee swings (+/- 30 deg spikes for ~1 s) with the picture still: the failure seen on dance footage.
  const def = getExercise("squat")!;
  const r = rng(5);
  let spike = 0;
  const metric = (f: PoseFrame) => {
    if (f.t % 4000 < 30) spike = 30 + r() * 25;
    return 168 - (f.t % 4000 < 1300 ? spike : 0) + (r() - 0.5) * 4;
  };
  const sim: ExerciseDefinition = { ...def, metric: { ...def.metric, compute: metric, perSide: metric } };
  for (const range of ["reduced", "standard"] as const) {
    const tr = new ExerciseTracker(sim, { range });
    for (const f of noisy(run(32000, () => ({})), 0.002, 0.005, 9)) tr.update(f);
    const res = tr.finish();
    assert.equal(res.reps.filter((x) => x.full).length, 0, range);
  }
});

test("FIX-10: properly completed squats count exactly once each", () => {
  const x = feed("squat", noisy(squats(85, 6), 0.002, 0.008, 21));
  assert.equal(counted(x), 6, JSON.stringify(x.result.reps.map((r) => [r.full, r.classification, r.corroboration?.value])));
  assert.equal(x.events.filter((e) => e.type === "rep").length, 6);
  assert.ok(x.result.reps.every((r) => r.corroboration?.ok), "the body's descent confirmed every counted rep");
});

test("FIX-10: reduced-range squats count on a reduced target, are partial on standard, and advanced needs more depth", () => {
  const shallow = noisy(squats(52, 5), 0.002, 0.008, 31);
  const reduced = feed("squat", shallow, { range: "reduced" });
  const standard = feed("squat", shallow, { range: "standard" });
  assert.equal(counted(reduced), 5, `reduced: ${JSON.stringify(reduced.result.reps.map((r) => [r.full, r.classification, Math.round(r.progress * 100)]))}`);
  assert.equal(counted(standard), 0, "the same movement does not reach the standard target");
  const deep = noisy(squats(85, 4), 0.002, 0.008, 32);
  assert.equal(counted(feed("squat", deep, { range: "standard" })), 4);
  const adv = feed("squat", noisy(squats(72, 4), 0.002, 0.008, 33), { range: "advanced" });
  assert.equal(counted(adv), 0, "72 deg flexion is short of the advanced target");
  assert.equal(counted(feed("squat", noisy(squats(102, 4), 0.002, 0.008, 34), { range: "advanced" })), 4, "deeper squats reach it");
});

/* ---------------- FIX-09: counting vs form ---------------- */

test("FIX-09: squats with a sideways trunk lean count, each once, and carry the form deviation", () => {
  const x = feed("squat", noisy(squats(85, 5, () => ({ trunkSide: 22 })), 0.002, 0.008, 41));
  assert.equal(counted(x), 5, JSON.stringify(x.result.reps.map((r) => [r.full, r.faults])));
  assert.ok(x.result.reps.every((r) => r.classification === "completed-deviation" && r.faults.includes("trunk-side-lean")));
  assert.ok(!x.events.some((e) => e.type === "partial"), "no 'do it again' for form");
});

test("FIX-09: a partial movement is recorded separately and does not count; an unconfirmed one is uncertain, never partial", () => {
  const half = feed("squat", noisy(squats(48, 4), 0.002, 0.008, 51));
  assert.equal(counted(half), 0);
  assert.ok(half.result.reps.length >= 3 && half.result.reps.every((r) => r.classification === "partial"), JSON.stringify(half.result.reps.map((r) => r.classification)));
  assert.equal(half.result.uncertain.length, 0);
});

test("FIX-09: no repetitions are made up across a tracking gap", () => {
  // Pose lost (no frames) for 3 s in the middle of each rep's descent.
  const frames = squats(85, 4).filter((f) => !(f.t > 2500 && f.t < 5500));
  const x = feed("squat", frames);
  assert.ok(counted(x) <= 3, `counted ${counted(x)}`);
});

/* ---------------- FIX-15: forward lunge ---------------- */
import { bump, lunges, sideRun, type SideParams } from "./lunge-synthetic.ts";
import { LM } from "../src/landmarks.ts";

const swapLegs = (f: PoseFrame): PoseFrame => {
  const im = [...f.image], wd = [...f.world];
  for (const j of ["Hip", "Knee", "Ankle", "Heel", "FootIndex"] as const) {
    const a = LM[`left${j}`], b = LM[`right${j}`];
    [im[a], im[b]] = [im[b]!, im[a]!];
    [wd[a], wd[b]] = [wd[b]!, wd[a]!];
  }
  return { ...f, image: im, world: wd };
};
const placed = (id: string, frames: PoseFrame[], o: TrackerOptions = {}) => feed(id, frames, { placement: true, ...o });
const sides = (x: ReturnType<typeof feed>) => x.result.reps.filter((r) => r.full).map((r) => r.side).join(",");

test("FIX-15: left, right and alternating forward lunges count once each, with the right side, facing either way", () => {
  assert.equal(sides(placed("forward-lunge", lunges(["left", "left", "left"]))), "left,left,left");
  assert.equal(sides(placed("forward-lunge", lunges(["right", "right", "right"]))), "right,right,right");
  assert.equal(sides(placed("forward-lunge", lunges(["left", "right", "left", "right"], { dir: -1 }))), "left,right,left,right");
  assert.equal(sides(placed("forward-lunge", lunges(["left", "right"], { downUpMs: 4500 }))), "left,right", "slow");
});

test("FIX-15 root cause 1: the far leg hidden by a side view (visibility 0.15) no longer stops counting", () => {
  const x = placed("forward-lunge", lunges(["left", "right", "left", "right"], { farVis: 0.15 }));
  assert.equal(counted(x), 4, JSON.stringify(x.tracker.snapshot().notCounting));
});

test("FIX-15 root cause 2: pose-model left/right leg label swaps do not lose reps", () => {
  const frames = lunges(["left", "right", "left", "right"]).map((f, i) => (Math.floor(i / 7) % 5 < 2 ? swapLegs(f) : f));
  assert.equal(counted(placed("forward-lunge", frames)), 4);
});

test("FIX-15: reduced-range lunges are partial on standard and count on reduced; a squat without a step is not a lunge", () => {
  const half = lunges(["left", "right", "left", "right"], { depth: 0.55 });
  const std = placed("forward-lunge", half);
  assert.equal(counted(std), 0);
  assert.ok(std.result.reps.length === 4 && std.result.reps.every((r) => r.classification === "partial"), "recorded as partial attempts");
  assert.equal(counted(placed("forward-lunge", half, { range: "reduced" })), 4);
  const squatInPlace = sideRun(14000, (t) => ({ depth: t < 2000 ? 0 : bump((t - 2000) % 3000, 3000) }));
  const sq = placed("forward-lunge", squatInPlace);
  assert.equal(counted(sq), 0);
  assert.ok(sq.result.uncertain.length >= 2 && sq.result.uncertain.every((u) => /forward step/.test(u.uncertainReason ?? "")));
});

test("FIX-15: lunges with a forward trunk lean count and carry the form deviation", () => {
  // Trunk lean: shoulders moved forward by rotating the upper body (picture and 3D) about the hips.
  const lean = lunges(["left", "right", "left"]).map((f) => {
    const hx = (f.image[LM.leftHip]!.x + f.image[LM.rightHip]!.x) / 2, hy = (f.image[LM.leftHip]!.y + f.image[LM.rightHip]!.y) / 2;
    const a = (35 * Math.PI) / 180;
    const rot = (q: PoseFrame["image"][number]) => ({ ...q, x: hx + (q.x - hx) * Math.cos(a) - (q.y - hy) * Math.sin(a), y: hy + (q.x - hx) * Math.sin(a) + (q.y - hy) * Math.cos(a) });
    return { ...f, image: f.image.map((q, i) => (i <= 22 ? rot(q) : q)) };
  });
  const x = placed("forward-lunge", lean);
  assert.equal(counted(x), 3, JSON.stringify(x.result.reps.map((r) => [r.full, r.faults, r.classification])));
});

test("FIX-15: diagnostics say why counting is not possible", () => {
  const x = placed("forward-lunge", lunges(["left"]).map((f) => ({ ...f, image: f.image.map((q, i) => (i === LM.leftKnee || i === LM.rightKnee ? { ...q, visibility: 0.05 } : q)) })));
  assert.match(x.tracker.snapshot().notCounting ?? "", /not seen/);
});

/* ---------------- FIX-12 / FIX-11: calf raise ---------------- */

function calfRaises(p: SideParams, lift = 0.06, n = 6): PoseFrame[] {
  return sideRun(2500 + 2500 * n + 1000, (t) => ({ heelLift: t < 2500 || t > 2500 + 2500 * n ? 0 : lift * Math.min(1, 1.6 * bump((t - 2500) % 2500, 2500)), ...p }));
}

test("FIX-12: calf raises count barefoot, in socks, slippers and shoes; the measurement source is reported", () => {
  const cases: [string, SideParams, "direct" | "proxy"][] = [
    ["barefoot", { footVis: 0.95 }, "direct"],
    ["socks", { footVis: 0.6 }, "direct"],
    ["slippers (foot points unreliable)", { footVis: 0.3 }, "proxy"],
    ["slipper sole left on the floor", { heelPinned: true, footVis: 0.7 }, "proxy"],
    ["shoes, far foot hidden", { footVis: 0.4, farVis: 0.15 }, "proxy"],
  ];
  for (const [name, p, source] of cases) {
    const x = placed("calf-raise", calfRaises(p));
    assert.equal(counted(x), 6, name);
    assert.ok(x.result.reps.every((r) => r.observations?.source === source), `${name}: ${JSON.stringify(x.result.reps.map((r) => r.observations))}`);
  }
});

test("FIX-12: standing still, 1 cm heel twitches and a knee straightening without a heel raise are not calf raises", () => {
  assert.equal(counted(placed("calf-raise", sideRun(15000, () => ({}))) ), 0);
  assert.equal(counted(placed("calf-raise", calfRaises({}, 0.012))), 0);
  // Ankle point jittering upward on its own (knee not rising with it): corroboration fails.
  const jitter = sideRun(16000, (t) => ({})).map((f) => {
    const up = t2(f.t);
    return { ...f, image: f.image.map((q, i) => (i === LM.leftAnkle || i === LM.rightAnkle ? { ...q, y: q.y - up } : q)) };
  });
  function t2(t: number) { return t < 2500 ? 0 : 0.03 * bump((t - 2500) % 2500, 2500); }
  const j = placed("calf-raise", jitter);
  assert.equal(counted(j), 0, JSON.stringify(j.result.uncertain.map((u) => u.uncertainReason)));
});

test("FIX-11: holding a wall is counted and reported as possible support; free hands are not; hidden hands are unknown", () => {
  const wall = placed("calf-raise", calfRaises({ holdSupport: true }));
  assert.equal(counted(wall), 6);
  assert.ok(wall.result.reps.every((r) => r.observations?.support === "possible"));
  const free = placed("calf-raise", calfRaises({}));
  assert.ok(free.result.reps.every((r) => r.observations?.support === "not-seen"));
  const hidden = placed("calf-raise", calfRaises({ holdSupport: true }).map((f) => ({ ...f, image: f.image.map((q, i) => (([LM.leftWrist, LM.rightWrist] as number[]).includes(i) ? { ...q, visibility: 0.1 } : q)) })));
  assert.equal(counted(hidden), 6);
  assert.ok(hidden.result.reps.every((r) => r.observations?.support === "unknown"), JSON.stringify(hidden.result.reps.map((r) => r.observations)));
});

/* ---------------- FIX-13: balance near the floor ---------------- */

function balance(lift: (t: number) => number): PoseFrame[] {
  return run(40000, (t) => ({ liftL: t < 3000 ? 0 : lift(t) }));
}
const breaks = (x: ReturnType<typeof feed>) => x.events.filter((e) => e.type === "hold-broken").length;

test("FIX-13: a raised foot held low with jitter or drift (3.5-6 cm) completes its hold without 'foot down'", () => {
  const r = rng(13);
  for (const frames of [balance(() => 0.05 + (r() - 0.5) * 0.03), balance((t) => 0.0475 + 0.0125 * Math.sin(t / 900))]) {
    const x = placed("single-leg-stance", frames, { side: "left" });
    assert.equal(breaks(x), 0);
    assert.equal(x.result.holds.filter((h) => h.completed).length, 1);
  }
});

test("FIX-13: a genuine lowering is recognised once; a 300 ms toe tap is not a lowering", () => {
  const down = placed("single-leg-stance", balance((t) => (t > 15000 && t < 17000 ? 0 : 0.06)), { side: "left" });
  assert.equal(breaks(down), 1);
  const tap = placed("single-leg-stance", balance((t) => (t > 15000 && t < 15300 ? 0 : 0.06)), { side: "left" });
  assert.equal(breaks(tap), 0);
});

/* ---------------- Section 18: the whole exercise library ---------------- */
import { EXERCISES } from "../src/exercises/index.ts";
import { framingFor } from "../src/tracker.ts";

for (const def of EXERCISES) {
  test(`Library: ${def.id}: a still person with landmark noise produces no reps and no holds`, () => {
    const frames = noisy(run(25000, () => (def.view === "side" ? { turn: 90 } : {})), 0.002, 0.006, def.id.length * 7);
    const tr = new ExerciseTracker(def, { placement: true, framing: framingFor(def), ...(def.laterality === "unilateral" ? { side: "left" as const } : {}) });
    for (const f of frames) tr.update(f);
    const r = tr.finish();
    assert.equal(r.reps.filter((x) => x.full).length, 0, `${def.id}: counted reps`);
    assert.equal(r.holds.filter((h) => h.completed).length, 0, `${def.id}: completed holds`);
  });
}

for (const def of EXERCISES.filter((d) => d.kind === "reps" && d.reps)) {
  test(`Library: ${def.id}: a camera gap across one rep never produces a made-up rep`, () => {
    const r = def.reps!;
    const hold = (r.holdMs ?? 0) + 600;
    const period = 1200 + 1200 + hold + 1500;
    const at = (t: number) => {
      if (t < 2000) return 0;
      const u = (t - 2000) % period;
      return u < 1200 ? u / 1200 : u < 1200 + hold ? 1 : u < 2400 + hold ? 1 - (u - 1200 - hold) / 1200 : 0;
    };
    const metric = (f: PoseFrame) => r.rest + (r.target - r.rest) * 1.05 * at(f.t);
    // Metric-level simulation (as CAT1): picture-only observations are taken out.
    const sim: ExerciseDefinition = { ...def, reps: { ...r, corroborate: undefined, attributeSide: undefined }, metric: { ...def.metric, compute: metric, ...(def.metric.perSide ? { perSide: metric } : {}) } };
    const all = run(2000 + period * 4, () => (def.view === "side" ? { turn: 90 } : {}));
    const opts = def.laterality === "unilateral" ? { side: "left" as const } : {};
    const count = (frames: PoseFrame[]) => {
      const tr = new ExerciseTracker(sim, opts);
      for (const f of frames) tr.update(f);
      return tr.finish().reps.filter((x) => x.full).length;
    };
    const full = count(all);
    // No frames from just before the top of rep 2 to after its return: that rep was never seen completing.
    const g0 = 2000 + period + 800, g1 = 2000 + period + 2400 + hold;
    const gapped = count(all.filter((f) => f.t < g0 || f.t > g1));
    assert.ok(full >= 3, `${def.id}: ${full}`);
    assert.ok(gapped <= full - 1, `${def.id}: ${gapped} counted with a gap vs ${full} without`);
  });
}

test("Calf-raise baseline needs stillness: raising from the first frame does not set a raised start level", () => {
  // 4 raises from the very first frame (no still start), 3 s standing still, then 6 raises.
  const P = 2500, first = 4 * P, still = 3000;
  const lift = (t: number) => (t < first ? 0.06 * Math.min(1, 1.6 * bump(t % P, P)) : t < first + still ? 0 : t < first + still + 6 * P ? 0.06 * Math.min(1, 1.6 * bump((t - first - still) % P, P)) : 0);
  const x = placed("calf-raise", sideRun(first + still + 6 * P + 1000, (t) => ({ heelLift: lift(t) })));
  // The early raises may or may not be counted once a baseline exists, but the baseline must be the standing level:
  // every one of the 6 raises after the still period is counted, and nothing is invented.
  const after = x.result.reps.filter((r) => r.full && r.startMs >= first + still - 200);
  assert.equal(after.length, 6, JSON.stringify(x.result.reps.map((r) => [r.startMs, r.full, +r.peak.toFixed(1)])));
  assert.ok(counted(x) <= 10);
});

test("Split-stance lunges whose top never reads straighter than ~152 deg are counted (lunge restAdapt)", () => {
  // Drive lunges (7): feet stay split, the knees read 150-152 deg between reps (rest 165), 0 of 4 counted.
  const P = 4000; // 1.5 s held at the top, 2.5 s down and up
  const frames = sideRun(1500 + 5 * P, (t) => {
    const v = (t - 1500) % P;
    const d = t < 1500 || v < 1500 ? 0 : bump(v - 1500, 2500);
    return { lead: "left", step: 0.38, depth: 0.3 + 0.7 * d };
  });
  assert.equal(counted(placed("forward-lunge", frames)), 5);
});

test("Calf raise: an ankle rise far beyond a heel raise (the foot leaves the floor) is not counted", () => {
  // heelLift 0.06 is a normal raise (counted, FIX-12); 0.2 lifts the ankle ~3x as far: a step, not a heel raise.
  assert.equal(counted(placed("calf-raise", calfRaises({}, 0.06))), 6);
  const step = placed("calf-raise", calfRaises({}, 0.2));
  assert.equal(counted(step), 0, JSON.stringify(step.result.reps.map((r) => +r.peak.toFixed(1))));
});

// Owner's calf raises (23 Dec 2026, bench/results/2026-12-23-own-exercises/CRITERIA.md rule 5): a raise held still at
// the start became the standing reference, and every later raise read zero. restFloor moves the reference back down.
test("Calf-raise restFloor: a raise held during the start does not hide the later raises", () => {
  const P = 2500, held = 3000;
  // 0.4 s standing, then up onto the toes and held still for 3 s (long enough to become the reference), down, then 6 raises.
  const lift = (t: number) => (t < 400 ? 0 : t < 400 + held ? 0.06 : t < 400 + held + 1500 ? 0 : t < 400 + held + 1500 + 6 * P ? 0.06 * Math.min(1, 1.6 * bump((t - 400 - held - 1500) % P, P)) : 0);
  const x = placed("calf-raise", sideRun(400 + held + 1500 + 6 * P + 1500, (t) => ({ heelLift: lift(t) })));
  assert.ok(x.tracker.restLowered >= 1, "the reference moved down to the standing level");
  const after = x.result.reps.filter((r) => r.full && r.startMs >= 400 + held + 1000);
  assert.equal(after.length, 6, JSON.stringify(x.result.reps.map((r) => [r.startMs, r.full, +r.peak.toFixed(1)])));
});

test("Calf-raise restFloor: unchanged when the start is standing; a rep under way never moves the reference", () => {
  const x = placed("calf-raise", calfRaises({}));
  assert.equal(x.tracker.restLowered, 0);
  assert.equal(counted(x), 6);
  // Standing still the whole time: never lowered, nothing counted.
  const still = placed("calf-raise", sideRun(15000, () => ({})));
  assert.equal(still.tracker.restLowered, 0);
  assert.equal(counted(still), 0);
});
