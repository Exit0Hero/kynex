/**
 * First-rep range (the project head, 28 Dec 2026): the first rep of each side sets the person's own range and is not
 * counted; the rest is learned from a still second; counting and "all the way" are judged against that first rep.
 * SIMULATED: synthetic poses; these test the engine's logic, not accuracy on real people.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { getExercise } from "../src/exercises/index.ts";
import { ExerciseTracker, type TrackerEvent } from "../src/tracker.ts";
import { run, wave } from "./synthetic.ts";

function feed(id: string, frames: ReturnType<typeof run>, opts: object = {}) {
  const tr = new ExerciseTracker(getExercise(id)!, { firstRepRange: true, ...opts });
  const events: TrackerEvent[] = [];
  for (const f of frames) events.push(...tr.update(f));
  return { tr, events, result: tr.finish() };
}
const types = (ev: TrackerEvent[]) => ev.map((e) => e.type);
/** Stand still for `still` ms, then squat `n` times to `flex` degrees (2.5 s each). */
const squats = (flex: (i: number) => number, n: number, still = 1500) =>
  run(still + n * 2500 + 800, (t) => ({ kneeFlex: t < still || t >= still + n * 2500 ? 0 : wave((t - still) % 2500, 0, flex(Math.floor((t - still) / 2500)), 2500) }));

test("the first squat sets the range and is not counted; the next ones count from one", () => {
  const { events, result } = feed("squat", squats(() => 90, 5));
  assert.equal(result.reps.length, 4, "five squats: one range rep, four counted");
  assert.ok(result.reps.every((r) => r.full && !r.shortOfRange));
  assert.equal(result.range?.length, 1);
  const order = types(events).filter((x) => x === "range-start" || x === "range-set" || x === "rep");
  assert.deepEqual(order, ["range-start", "range-set", "rep", "rep", "rep", "rep"]);
  const set = events.find((e) => e.type === "range-set") as Extract<TrackerEvent, { type: "range-set" }>;
  assert.equal(set.remaining, 0);
});

test("without the option nothing changes: every squat counts", () => {
  const tr = new ExerciseTracker(getExercise("squat")!);
  for (const f of squats(() => 90, 5)) tr.update(f);
  assert.equal(tr.finish().reps.length, 5);
});

test("a person with a smaller range is judged against their own first rep, not the textbook", () => {
  // All squats to 60 degrees of knee bend: about 80% of the textbook range.
  const own = feed("squat", squats(() => 60, 5));
  assert.equal(own.result.reps.length, 4);
  assert.ok(own.result.reps.every((r) => r.full && !r.shortOfRange), "as far as their first one: all the way");
  assert.ok(own.result.reps.every((r) => (r.ofOwnRange ?? 0) > 0.9));
  // Without the rule the same squats are all "didn't go all the way".
  const tr = new ExerciseTracker(getExercise("squat")!);
  for (const f of squats(() => 60, 5)) tr.update(f);
  assert.ok(tr.finish().reps.every((r) => r.shortOfRange));
});

test("after a deep first rep, a clearly shorter one is counted and marked short; a tiny one is ignored", () => {
  const { result } = feed("squat", squats((i) => [90, 90, 62, 40, 90][i]!, 5));
  const marks = result.reps.map((r) => !!r.shortOfRange);
  assert.equal(result.reps.length, 3, "the 40 degree dip is under half of their range: ignored");
  assert.deepEqual(marks, [false, true, false]);
});

test("nobody is pushed beyond the textbook target: a very deep first rep does not make normal reps short", () => {
  const { result } = feed("squat", squats((i) => (i === 0 ? 120 : 90), 4));
  assert.equal(result.reps.length, 3);
  assert.ok(result.reps.every((r) => !r.shortOfRange));
});

test("two-sided exercises learn one range per side: the first left and the first right are not counted", () => {
  // Left and right arm raised in turn, 3 times each.
  const frames = run(1500 + 6 * 2000 + 800, (t) => {
    if (t < 1500 || t >= 1500 + 6 * 2000) return { abdL: 20, abdR: 20 };
    const k = Math.floor((t - 1500) / 2000), a = wave((t - 1500) % 2000, 20, 160, 2000);
    return k % 2 === 0 ? { abdL: a, abdR: 20 } : { abdL: 20, abdR: a };
  });
  const { events, result } = feed("shoulder-abduction", frames);
  const sets = events.filter((e) => e.type === "range-set") as Extract<TrackerEvent, { type: "range-set" }>[];
  assert.deepEqual(sets.map((s) => [s.side, s.remaining]), [["left", 1], ["right", 0]]);
  assert.equal(result.reps.filter((r) => r.side === "left").length, 2);
  assert.equal(result.reps.filter((r) => r.side === "right").length, 2);
  assert.equal(types(events).filter((x) => x === "range-start").length, 1, "said once");
});

test("a first rep with a major form fault is asked for once more, then the better of the two is taken (never stuck)", () => {
  const def = getExercise("squat")!;
  const always = { ...def, faults: [{ ...def.faults[0]!, id: "always", severity: "major" as const, test: () => true, uses: undefined, assessable: undefined }] };
  const tr = new ExerciseTracker(always, { firstRepRange: true });
  const events: TrackerEvent[] = [];
  for (const f of squats(() => 90, 5)) events.push(...tr.update(f));
  const order = types(events).filter((x) => x.startsWith("range-") || x === "rep");
  assert.deepEqual(order, ["range-start", "range-retry", "range-set", "rep", "rep", "rep"]);
  const retry = events.find((e) => e.type === "range-retry") as Extract<TrackerEvent, { type: "range-retry" }>;
  assert.equal(retry.reason, "form");
  assert.equal(retry.fault, "always");
});

test("after pain is reported nothing is asked: the minimum range is set at once, and a normal rep then counts and becomes the range", () => {
  const tr = new ExerciseTracker(getExercise("squat")!, { firstRepRange: true });
  tr.endRangeTries();
  const events: TrackerEvent[] = [];
  for (const f of squats(() => 90, 3)) events.push(...tr.update(f));
  assert.ok(!types(events).includes("range-retry"));
  const sets = events.filter((e) => e.type === "range-set") as Extract<TrackerEvent, { type: "range-set" }>[];
  assert.deepEqual(sets.map((e) => [!!e.small, !!e.revised]), [[true, false], [false, true]]);
  assert.equal(tr.finish().reps.filter((r) => r.full).length, 3, "all three squats are counted");
});

/** Sit to stand from a seat that reads 110 degrees at the knee: half-rises to `top` degrees of knee bend, four times. */
const halfRises = (top: number) =>
  run(1500 + 4 * 3000 + 800, (t) => ({ turn: 90, kneeFlex: t < 1500 || t >= 1500 + 4 * 3000 ? 70 : wave((t - 1500) % 3000, 70, top, 3000) }));
/** The same movement's true range above the resting position, as a share of the textbook range (knee 100 to 165 degrees). */
const trueRange = (top: number) => (70 - top) / 65;

test("a range that stays very small after the second try is taken at the safe minimum and marked for the physio", () => {
  // Rises to 128 degrees only, twice: 28% of the textbook range above their rest, under the 30% minimum.
  assert.ok(trueRange(52) < 0.3 && trueRange(52) > 0.25);
  const { events, result } = feed("sit-to-stand", halfRises(52));
  const order = types(events).filter((x) => x.startsWith("range-"));
  assert.deepEqual(order, ["range-start", "range-retry", "range-set"], "asked once more, then taken");
  assert.equal((events.find((e) => e.type === "range-retry") as Extract<TrackerEvent, { type: "range-retry" }>).reason, "small");
  assert.equal(result.range?.[0]?.belowMinimum, true);
  assert.equal(result.range?.[0]?.tries, 2);
});

test("a first rep just over the minimum is taken at once: no second try, no mark (the limit is measured from the true rest)", () => {
  // Rises to 130 degrees: 31% of the textbook range above their rest.
  assert.ok(trueRange(50) > 0.3 && trueRange(50) < 0.32);
  const { events, result } = feed("sit-to-stand", halfRises(50));
  assert.deepEqual(types(events).filter((x) => x.startsWith("range-")), ["range-start", "range-set"]);
  assert.equal(result.range?.[0]?.belowMinimum, undefined);
  assert.equal(result.range?.[0]?.tries, 1);
});

test("a movement under the starting point never becomes the standard, but it is answered: one response, then the minimum range", () => {
  // Rises to 124 degrees only: 22% of the textbook range above their rest (the starting point is 25%).
  const { events, result } = feed("sit-to-stand", halfRises(56));
  const order = events.filter((e) => e.type.startsWith("range-")).map((e) => (e.type === "range-set" && e.small ? "range-set:small" : e.type));
  assert.deepEqual(order, ["range-start", "range-retry", "range-set:small"]);
  assert.equal(result.range?.[0]?.belowMinimum, true);
  assert.ok((result.range?.[0]?.progress ?? 0) >= 0.3, "the standard is the safe minimum, not their small movement");
});

test("no rep starts before the person has been still: a sit-to-stand begun standing does not count the first sit-down", () => {
  // Walks in and stands (moving a little) for 2 s, sits down, sits still, then stands up and sits down four times.
  const sit = 80, stand = 12;
  const frames = run(2000 + 1000 + 1500 + 4 * 3000 + 800, (t) => {
    if (t < 2000) return { turn: 90, kneeFlex: stand + 6 * Math.sin(t / 150) };
    if (t < 3000) return { turn: 90, kneeFlex: stand + ((sit - stand) * (t - 2000)) / 1000 };
    if (t < 4500 || t >= 4500 + 4 * 3000) return { turn: 90, kneeFlex: sit };
    return { turn: 90, kneeFlex: wave((t - 4500) % 3000, sit, stand, 3000) };
  });
  const { events, result } = feed("sit-to-stand", frames);
  assert.equal(result.reps.length, 3, "four stand-ups: one range rep, three counted; the sit-down is nothing");
  assert.ok(result.reps.every((r) => r.startMs >= 4500 + 3000 - 500), "nothing counted before the range rep");
  assert.ok(!events.some((e) => (e.type === "rep" || e.type === "range-set") && (e as { rep?: { endMs: number } }).rep !== undefined && (e as { rep: { endMs: number } }).rep.endMs < 4500));
});

test("reps no longer merge when the person's resting reading sits short of the textbook rest", () => {
  // Seated knee reads 115 degrees (textbook rest 100): above the old return line, so stand-ups used to merge into one.
  const sit = 65, stand = 12;
  const prof = (t: number) => ({ turn: 90, kneeFlex: t < 1500 || t >= 1500 + 5 * 3000 ? sit : wave((t - 1500) % 3000, sit, stand, 3000) });
  const frames = run(1500 + 5 * 3000 + 800, prof);
  const before = new ExerciseTracker(getExercise("sit-to-stand")!);
  for (const f of frames) before.update(f);
  assert.ok(before.finish().reps.length <= 1, "control: without the learned rest the five stand-ups merge");
  const { result } = feed("sit-to-stand", frames);
  assert.equal(result.reps.length, 4, "five stand-ups: one range rep and four counted, one by one");
});

test("the start reading is not learned while the person still faces the wrong way (chin tuck)", () => {
  // Faces the phone for 2 s (a side-on exercise), then turns side-on and stays still.
  const frames = run(6000, (t) => ({ turn: t < 2000 ? 0 : 90 }));
  const tr = new ExerciseTracker(getExercise("chin-tuck")!, { firstRepRange: true });
  let readyAt: number | null = null;
  for (const f of frames) for (const e of tr.update(f)) if (e.type === "baseline-ready" && readyAt === null) readyAt = f.t;
  assert.ok(readyAt !== null && readyAt >= 2000 + 1400, `start reading taken at ${readyAt} ms, after turning side-on`);
});

test("balance with no side given: whichever foot is lifted runs the timer", () => {
  for (const leg of ["liftL", "liftR"] as const) {
    const tr = new ExerciseTracker(getExercise("single-leg-stance")!, { overrides: { hold: { targetSeconds: 5 } } });
    const events: TrackerEvent[] = [];
    for (const f of run(8000, (t) => ({ [leg]: t > 800 ? 0.12 : 0 }))) events.push(...tr.update(f));
    const done = events.find((e) => e.type === "hold-complete") as Extract<TrackerEvent, { type: "hold-complete" }> | undefined;
    assert.ok(done, `${leg}: the hold completes`);
    assert.equal(done!.hold.side, leg === "liftL" ? "left" : "right");
  }
});

test("the number to show is the moving side's, not the first side's", () => {
  const tr = new ExerciseTracker(getExercise("shoulder-abduction")!);
  for (const f of run(1000, () => ({ abdL: 20, abdR: 120 }))) tr.update(f);
  const s = tr.snapshot();
  assert.ok((s.shownValue ?? 0) > 100, `shown ${s.shownValue}`);
});

test("every exercise that has a side says what the side is (for the screen and the voice)", async () => {
  const { EXERCISES } = await import("../src/exercises/index.ts");
  const { sideUse } = await import("../src/explain.ts");
  for (const e of EXERCISES) {
    const u = sideUse(e);
    if (e.laterality === "bilateral") assert.deepEqual(u, { how: "none", part: null }, e.id);
    else assert.ok(u.part, `${e.id} (${e.laterality}) names the part that moves`);
  }
  assert.equal(sideUse(getExercise("single-leg-stance")!).standsOnOther, true);
});
