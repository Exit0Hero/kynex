// Fault episodes (docs/camera-evidence/2026-12-24_fault-episodes-criteria.md): the existing debounced fault, with start,
// end, attempt and joints, for the live red joints and the video recap. No rule or threshold changes.
import assert from "node:assert/strict";
import { test } from "node:test";
import { getExercise } from "../src/exercises/index.ts";
import { ExerciseTracker } from "../src/tracker.ts";
import { LM } from "../src/landmarks.ts";
import { run } from "./synthetic.ts";

function shrugs(hipY: number, shift: (t: number) => number, cycles = 3) {
  const lift = (t: number) => {
    if (t < 2000) return 0;
    const u = (t - 2000) % 2500;
    return u < 400 ? (u / 400) * 0.08 : u < 1500 ? 0.08 : u < 1900 ? ((1900 - u) / 400) * 0.08 : 0;
  };
  return run(2000 + 2500 * cycles, () => ({})).map((f) => {
    const image = f.image.map((p) => ({ ...p }));
    for (const i of [LM.leftShoulder, LM.rightShoulder]) image[i]!.y -= lift(f.t);
    for (const i of [LM.leftHip, LM.rightHip]) { image[i]!.y = hipY; image[i]!.x += shift(f.t); }
    return { ...f, image };
  });
}
function feed(frames: ReturnType<typeof run>) {
  const tr = new ExerciseTracker(getExercise("shoulder-shrug")!);
  const live: number[] = [];
  for (const f of frames) { tr.update(f); live.push(tr.activeFaults().length); }
  return { tr, live, result: tr.finish() };
}

test("a leaning shrug gives a fault episode per lean, with start, end, attempt and the rule's joints", () => {
  const { result, live } = feed(shrugs(0.55, () => 0.2));
  const eps = result.faultEpisodes.filter((e) => e.faultId === "trunk-side-lean");
  assert.ok(eps.length >= 1, JSON.stringify(result.faultEpisodes));
  for (const e of eps) {
    assert.ok(e.endMs !== null && e.endMs >= e.startMs);
    assert.ok(e.joints.length > 0 && e.joints.includes(LM.leftHip));
    assert.ok(e.attempt >= 1);
  }
  assert.equal(result.faultCounts["trunk-side-lean"], eps.length, "one episode per counted fault");
  assert.ok(live.some((n) => n > 0), "activeFaults() reports the open episode while it lasts");
});

test("correcting the lean closes the episode; the live list empties", () => {
  // Lean during the first lift only, then upright.
  const { result, live } = feed(shrugs(0.55, (t) => (t < 3800 ? 0.2 : 0)));
  const eps = result.faultEpisodes.filter((e) => e.faultId === "trunk-side-lean");
  assert.equal(eps.length, 1, JSON.stringify(eps));
  assert.ok(eps[0]!.endMs! < 3900, `ended ${eps[0]!.endMs}`);
  assert.equal(live.at(-1), 0);
});

test("no episode when the hips are off-screen, and none for upright shrugs", () => {
  assert.equal(feed(shrugs(1.1, () => 0.2)).result.faultEpisodes.filter((e) => e.faultId === "trunk-side-lean").length, 0);
  assert.equal(feed(shrugs(0.55, () => 0)).result.faultEpisodes.length, 0);
});

test("red joints are the affected segment only (24 Dec physical test: knee-past-toes coloured the head and trunk)", () => {
  const rule = (ex: string, id: string) => getExercise(ex)!.faults.find((f) => f.id === id)!;
  assert.deepEqual(rule("forward-lunge", "knee-past-toes").highlight!("left"), [LM.leftKnee, LM.leftAnkle, LM.leftFootIndex]);
  const lean = rule("forward-lunge", "leaning-forward").highlight!("left");
  assert.ok(!lean.includes(LM.nose) && !lean.includes(LM.leftEar), "the head is only a reference for trunk lean");
  // Every highlight joint is one the rule already relies on (so it is never a joint the reliability gate ignored).
  for (const ex of ["forward-lunge", "squat", "shoulder-flexion", "calf-raise", "sit-to-stand"]) {
    const def = getExercise(ex);
    if (!def) continue;
    for (const f of def.faults) for (const s of ["left", "right"] as const) {
      if (!f.highlight) continue;
      const uses = new Set(f.uses?.(s) ?? def.required(s));
      for (const j of f.highlight(s)) assert.ok(uses.has(j), `${ex} ${f.id} highlights ${j} which it does not use`);
    }
  }
});
