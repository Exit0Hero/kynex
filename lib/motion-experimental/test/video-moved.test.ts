/**
 * The eleven exercises moved from tap counting to the camera (18 Dec 2026). SIMULATED: synthetic poses; these test the
 * rules' logic and wiring, not accuracy on real people. The numbers in the rules are drafts.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { getExercise } from "../src/exercises/index.ts";
import { VIDEO_TEXT } from "../src/exercises/video-text.ts";
import { ExerciseTracker } from "../src/tracker.ts";
import { makeFrame, run, wave } from "./synthetic.ts";

const IDS = Object.keys(VIDEO_TEXT);
const result = (id: string, frames: ReturnType<typeof run>, opts = {}) => {
  const tr = new ExerciseTracker(getExercise(id)!, opts);
  for (const f of frames) tr.update(f);
  return tr.finish();
};

test("the eleven moved exercises are in the catalogue with their own words, a counting rule and the draft mark", () => {
  assert.equal(IDS.length, 11);
  for (const id of IDS) {
    const e = getExercise(id);
    assert.ok(e, id);
    assert.deepEqual(e!.name, VIDEO_TEXT[id]!.name);
    assert.ok(e!.reps || e!.hold, `${id} has a counting rule`);
    assert.equal(e!.calibration, "draft");
    assert.ok(e!.tags.includes("video"));
  }
});

test("the Hindi for glute lifts uses 'घुटने' (D-100)", () => {
  const e = getExercise("glutes-all-fours-foam-pads")!;
  assert.ok(!JSON.stringify(e).includes("घुटनों"));
});

test("squats on a foam pad count from the camera", () => {
  const res = result("squats-foam-pad", run(14000, (t) => ({ kneeFlex: wave(t % 2500, 0, 90, 2500) })));
  assert.ok(res.reps.filter((r) => r.full).length >= 4, `reps ${res.reps.length}`);
});

test("ball squats count from the side", () => {
  const res = result("ball-squats", run(14000, (t) => ({ turn: 90, kneeFlex: wave(t % 2500, 0, 90, 2500) })));
  assert.ok(res.reps.filter((r) => r.full).length >= 4, `reps ${res.reps.length}`);
});

test("the wall-band arm slides count when both arms go up into a Y", () => {
  const res = result("lower-traps-wall-band", run(14000, (t) => ({ abdL: wave(t % 3000, 40, 160, 3000), abdR: wave(t % 3000, 40, 160, 3000) })));
  assert.ok(res.reps.filter((r) => r.full).length >= 3, `reps ${res.reps.length}`);
});

test("arms that stay low are not counted as a Y", () => {
  const res = result("lower-traps-wall-band", run(14000, (t) => ({ abdL: wave(t % 3000, 40, 70, 3000), abdR: wave(t % 3000, 40, 70, 3000) })));
  assert.equal(res.reps.filter((r) => r.full).length, 0);
});

// SKIPPED in this fork (20 Dec 2026, docs/CAMERA-PROGRESS-LEDGER.md section 5): upstream holds add up across a short
// break; this fork's tracker ends a hold at a break (hold-broken), as for plank and single-leg stance. Owner decision.
test.skip("the corner stretch time adds up and never restarts when the person eases out and leans in again", () => {
  const lean = (t: number) => ({ turn: 90, trunkFwd: t < 1500 ? 0 : t < 7000 ? 25 : t < 8500 ? 3 : 25 });
  const tr = new ExerciseTracker(getExercise("corner-stretch")!, { overrides: { hold: { targetSeconds: 8 } } });
  const events: string[] = [];
  for (const f of run(16000, lean)) for (const e of tr.update(f)) events.push(e.type);
  assert.ok(!events.includes("hold-broken"));
  assert.ok(events.includes("hold-complete"), `events ${[...new Set(events)].join(",")}`);
});

test("every moved exercise can read its metric from a standing pose without failing", () => {
  const f = makeFrame(0, { turn: 90 });
  for (const id of IDS) {
    const e = getExercise(id)!;
    for (const s of ["left", "right"] as const) {
      const v = e.metric.compute(f, s, {} as never);
      assert.ok(v === null || Number.isFinite(v), `${id} ${s}: ${v}`);
    }
  }
});
