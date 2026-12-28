/**
 * Small first movements (28 Dec 2026). With the first-rep range on, a person who can only move a little must still get
 * a response and be able to go on: two small clear movements, or 15 s with no first rep, bring ONE response; the same
 * again sets the range at the safe minimum, marked for the physio, and counting starts.
 * SIMULATED: made-up bodies and scripted readings; these test the engine's logic, not accuracy on real people.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { EXERCISES, getExercise } from "../src/exercises/index.ts";
import { ExerciseTracker, type TrackerEvent } from "../src/tracker.ts";
import type { ExerciseDefinition, PoseFrame } from "../src/types.ts";
import { makeFrame, run, wave } from "./synthetic.ts";

type Ev = TrackerEvent;
const kinds = (ev: Ev[]) => ev.map((e) => (e.type === "range-retry" ? `retry:${e.reason}` : e.type === "range-set" ? `set${e.small ? ":small" : ""}${e.revised ? ":revised" : ""}` : e.type)).filter((x) => /^(range-start|retry|set|rep|uncertain)/.test(x));
function feed(def: ExerciseDefinition, frames: PoseFrame[], opts: object = {}, before?: (tr: ExerciseTracker) => void) {
  const tr = new ExerciseTracker(def, { firstRepRange: true, ...opts });
  before?.(tr);
  const events: Ev[] = [];
  for (const f of frames) events.push(...tr.update(f));
  return { tr, events, result: tr.finish(), snap: tr.snapshot() };
}

/**
 * The exercise with its own counting numbers, but the reading scripted: `at(t)` is the share of the textbook range
 * above the textbook rest (0 = at rest, 1 = the target). Form checks and second observations are left out.
 */
function scripted(def: ExerciseDefinition, at: (t: number) => number): ExerciseDefinition {
  const r = def.reps!;
  return {
    ...def,
    required: () => [11, 12],
    faults: [],
    secondary: undefined,
    metric: { label: def.metric.label, unit: def.metric.unit, compute: (f) => r.rest + at(f.t) * (r.target - r.rest) },
    reps: { ...r, corroborate: undefined, attributeSide: undefined },
  };
}
/** Still for 2 s, then `n` movements to `top` (0.8 s up, 2 s held, 0.8 s down, 1.4 s rest: 5 s each). */
const moves = (top: number, n: number) => (t: number) => {
  if (t < 2000 || t >= 2000 + n * 5000) return 0;
  const u = (t - 2000) % 5000;
  return u < 800 ? (top * u) / 800 : u < 2800 ? top : u < 3600 ? (top * (3600 - u)) / 800 : 0;
};
const framesFor = (def: ExerciseDefinition, ms: number) => run(ms, () => ({ turn: def.view === "side" ? 90 : 0 }));
const REPS = EXERCISES.filter((e) => e.reps);

test("there are counted exercises to check, and every one is checked below", () => {
  assert.ok(REPS.length >= 30, `${REPS.length} counted exercises`);
});

for (const def of REPS) {
  test(`${def.id}: a movement below the starting point gets one response, then the minimum range, then it is counted`, () => {
    // A fifth of the textbook range above rest (the starting point is a quarter), eight times.
    const { events, result, snap } = feed(scripted(def, moves(0.2, 8)), framesFor(def, 2000 + 8 * 5000 + 1000));
    const k = kinds(events);
    assert.equal(k.filter((x) => x.startsWith("retry")).length, 1, `one response only: ${k.join(",")}`);
    assert.equal(k.find((x) => x.startsWith("retry")), "retry:small");
    assert.ok(k.includes("set:small"), `range set at the minimum: ${k.join(",")}`);
    assert.ok(k.indexOf("retry:small") < k.indexOf("set:small"));
    assert.ok(result.reps.filter((r) => r.full).length >= 2, `their small movements are then counted: ${result.reps.length}`);
    assert.ok(result.reps.every((r) => !r.shortOfRange), "and never called short");
    assert.ok(result.range?.every((x) => x.belowMinimum && x.provisional), "marked for the physio");
    assert.equal(snap.rangeSmall, true);
  });

  test(`${def.id}: a movement just above the starting point is a first rep; small ones after it are counted`, () => {
    // 28% of the textbook range above rest: over the starting point, under the 30% minimum.
    const { events, result } = feed(scripted(def, moves(0.28, 6)), framesFor(def, 2000 + 6 * 5000 + 1000));
    const k = kinds(events).filter((x) => x.startsWith("retry") || x.startsWith("set"));
    assert.deepEqual(k.slice(0, 2), ["retry:small", "set:small"], k.join(","));
    assert.equal(k.filter((x) => x.startsWith("retry")).length, 1);
    assert.ok(result.reps.filter((r) => r.full).length >= 3, `counted after the range is set: ${result.reps.length}`);
  });
}

test("nothing moves at all: after 15 s the opening is said again, after 15 s more the minimum range is set", () => {
  const def = scripted(getExercise("squat")!, () => 0);
  const { events } = feed(def, framesFor(def, 36000));
  const at = (kind: string) => events.findIndex((e) => kinds([e])[0] === kind);
  assert.deepEqual(kinds(events), ["range-start", "retry:waiting", "set:small"]);
  assert.ok(at("retry:waiting") < at("set:small"));
});

test("a wobble under a tenth of the range, or a shift shorter than the shortest rep, is not a small movement", () => {
  const squat = getExercise("squat")!;
  // A steady 6% wobble for 12 s, then quick 20% shifts lasting 0.4 s (the squat's shortest rep is 0.9 s).
  const wobble = scripted(squat, (t) => (t < 2000 ? 0 : 0.06 * (0.5 - 0.5 * Math.cos((t / 700) * 2 * Math.PI))));
  assert.deepEqual(kinds(feed(wobble, framesFor(wobble, 13000)).events), ["range-start"]);
  const shifts = scripted(squat, (t) => (t >= 2000 && (t - 2000) % 2500 < 400 ? 0.2 : 0));
  assert.deepEqual(kinds(feed(shifts, framesFor(shifts, 13000)).events), ["range-start"]);
});

test("walking in and out of place does not count as a small movement and does not run the 15 s", () => {
  // In place and still for 3 s, then out of the box for 20 s while the reading swings (walking), then back and still.
  const squat = scripted(getExercise("squat")!, (t) => (t > 3000 && t < 23000 ? 0.2 * (0.5 - 0.5 * Math.cos((t / 1500) * 2 * Math.PI)) : 0));
  const frames = run(29000, () => ({})).map((f) => (f.t > 3000 && f.t < 23000 ? { ...f, image: f.image.map((p) => ({ ...p, x: p.x + 0.7 })) } : f));
  const { events } = feed(squat, frames, { placement: true });
  assert.deepEqual(kinds(events), ["range-start"], "no response and no minimum range from the walk");
});

test("two-sided: each side gets its own minimum range, and the response is said once", () => {
  const def = scripted(getExercise("shoulder-abduction")!, moves(0.2, 8));
  const { events, result } = feed(def, framesFor(def, 2000 + 8 * 5000 + 1000));
  const k = kinds(events);
  assert.equal(k.filter((x) => x.startsWith("retry")).length, 1);
  assert.equal(k.filter((x) => x === "set:small").length, 2, "one for the left, one for the right");
  assert.deepEqual(result.range?.map((x) => x.side).sort(), ["left", "right"]);
});

test("a normal-sized rep replaces a minimum range: it is counted, the count is kept, and the mark comes off", () => {
  // Four small movements (response, then the minimum range), two more small ones (counted), then three normal reps.
  const sig = (t: number) => (t < 2000 + 6 * 5000 ? moves(0.2, 6)(t) : moves(0.9, 3)(t - 6 * 5000));
  const def = scripted(getExercise("sit-to-stand")!, sig);
  const { events, result, snap } = feed(def, framesFor(def, 2000 + 9 * 5000 + 1000));
  const k = kinds(events);
  assert.ok(k.includes("set:small") && k.includes("set:revised"), k.join(","));
  const afterSmall = k.slice(k.indexOf("set:small") + 1);
  assert.deepEqual(afterSmall, ["rep", "rep", "rep", "set:revised", "rep", "rep"], "the replacing rep is counted, then the range changes");
  assert.equal(result.reps.filter((r) => r.full).length, 5);
  assert.equal(snap.rangeSmall, false);
  assert.ok(result.range?.every((x) => !x.belowMinimum), "the small-movement mark is gone");
});

test("after pain is reported nothing is asked: straight to the minimum range, and the person can go on", () => {
  const def = scripted(getExercise("squat")!, moves(0.2, 4));
  const { events, result } = feed(def, framesFor(def, 2000 + 4 * 5000 + 1000), {}, (tr) => tr.endRangeTries());
  const k = kinds(events);
  assert.ok(!k.some((x) => x.startsWith("retry")), k.join(","));
  assert.equal(k[1], "set:small");
  assert.ok(result.reps.filter((r) => r.full).length >= 3, "small movements are counted from the start");
});

test("the one response is never repeated in a later set of the same exercise run", () => {
  const def = scripted(getExercise("squat")!, moves(0.2, 10));
  const tr = new ExerciseTracker(def, { firstRepRange: true });
  const events: Ev[] = [];
  for (const f of framesFor(def, 2000 + 10 * 5000 + 1000)) {
    if (Math.abs(f.t - (2000 + 6 * 5000)) < 17) tr.relearnRange();
    events.push(...tr.update(f));
  }
  assert.equal(kinds(events).filter((x) => x.startsWith("retry")).length, 1);
  assert.equal(kinds(events).filter((x) => x === "set:small").length, 2, "the second set goes to the minimum range without asking");
});

test("real small squats (a made-up body): 15 to 35 degrees of knee bend get a response and are never ignored in silence", () => {
  for (const bend of [15, 20, 25, 35]) {
    const frames = run(1500 + 8 * 2500 + 800, (t) => ({ kneeFlex: t < 1500 || t >= 1500 + 8 * 2500 ? 0 : wave((t - 1500) % 2500, 0, bend, 2500) }));
    const { events } = feed(getExercise("squat")!, frames);
    const k = kinds(events);
    assert.ok(k.length > 1, `${bend} degrees: something happens after range-start: ${k.join(",")}`);
    assert.ok(k.some((x) => x.startsWith("retry") || x.startsWith("set")), `${bend} degrees: ${k.join(",")}`);
  }
});
