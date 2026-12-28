/**
 * Two additions of 28 Dec 2026, written in our own code:
 * 1. A both-sides exercise seen from the side keeps measuring the same side of the body, so the reading does not jump
 *    between the left and the right limb.
 * 2. When the camera loses the person and finds them again, the starting position is learned again before counting goes
 *    on. The count so far and the person's range are kept.
 * SIMULATED: made-up bodies; these test the engine's logic, not real cameras.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { getExercise } from "../src/exercises/index.ts";
import { ExerciseTracker, framingFor, SIDE_SWITCH_MS, type TrackerEvent } from "../src/tracker.ts";
import type { PoseFrame } from "../src/types.ts";
import { run, wave } from "./synthetic.ts";

const LEFT = [11, 13, 15, 23, 25, 27, 29, 31];
/** The left side of the body looks less clear (as when the right side is the one nearer the camera). */
const dimLeft = (f: PoseFrame): PoseFrame => ({
  ...f,
  image: f.image.map((p, i) => (LEFT.includes(i) ? { ...p, visibility: 0.7 } : p)),
  world: f.world.map((p, i) => (LEFT.includes(i) ? { ...p, visibility: 0.7 } : p)),
});
const kinds = (ev: TrackerEvent[]) => ev.map((e) => e.type);
/** Sit to stand, side-on: seated and still for 1.5 s, then `n` stand-ups of 3 s each. */
const standUps = (n: number, from = 0) =>
  run(1500 + n * 3000 + 800, (t) => ({ turn: 90, kneeFlex: t < 1500 || t >= 1500 + n * 3000 ? 80 : wave((t - 1500) % 3000, 80, 12, 3000) })).map((f) => ({ ...f, t: f.t + from }));

test("the measured side does not jump when the other side looks clearer for a few frames", () => {
  const tr = new ExerciseTracker(getExercise("sit-to-stand")!, { firstRepRange: true });
  const sides = new Set<string | null>();
  let i = 0;
  for (const f of standUps(4)) {
    const k = i++ % 30;
    tr.update(k >= 10 && k < 15 ? dimLeft(f) : f); // 5 frames in every 30: about 170 ms, under SIDE_SWITCH_MS
    sides.add(tr.measuredSide);
  }
  assert.deepEqual([...sides], ["left"], "one side for the whole set");
  assert.equal(tr.finish().reps.filter((r) => r.full).length, 3, "four stand-ups: one range rep, three counted, as without the flicker");
});

test("the measured side changes when the other side has been clearly better seen for half a second at rest", () => {
  const tr = new ExerciseTracker(getExercise("sit-to-stand")!);
  let changedAt: number | null = null;
  for (const f of run(4000, () => ({ turn: 90, kneeFlex: 80 }))) {
    tr.update(f.t >= 1000 ? dimLeft(f) : f);
    if (tr.measuredSide === "right" && changedAt === null) changedAt = f.t;
  }
  assert.ok(changedAt !== null && changedAt >= 1000 + SIDE_SWITCH_MS && changedAt <= 1000 + SIDE_SWITCH_MS + 200, `changed at ${changedAt} ms`);
});

test("the measured side never changes in the middle of a rep", () => {
  const tr = new ExerciseTracker(getExercise("sit-to-stand")!);
  // Seated still for 1.5 s, then one slow stand-up over 4 s. The left side dims from 2.5 s (mid-rep) to the end.
  const frames = run(1500 + 4000 + 1500, (t) => ({ turn: 90, kneeFlex: t < 1500 || t >= 5500 ? 80 : wave(t - 1500, 80, 12, 4000) }));
  let midRep: string | null = null;
  let after: string | null = null;
  for (const f of frames) {
    tr.update(f.t >= 2500 ? dimLeft(f) : f);
    if (f.t > 3400 && f.t < 3500) midRep = tr.measuredSide;
    if (f.t > 6800) after = tr.measuredSide;
  }
  assert.equal(midRep, "left", "kept while the rep is under way, although the other side has looked clearer for a second");
  assert.equal(after, "right", "changed once the rep was over");
  assert.equal(tr.finish().reps.length, 1, "the rep is one rep, measured on one side");
});

test("left-and-right exercises still count each side", () => {
  const frames = run(1500 + 6 * 2000 + 800, (t) => {
    if (t < 1500 || t >= 1500 + 6 * 2000) return { abdL: 20, abdR: 20 };
    const k = Math.floor((t - 1500) / 2000), a = wave((t - 1500) % 2000, 20, 160, 2000);
    return k % 2 === 0 ? { abdL: a, abdR: 20 } : { abdL: 20, abdR: a };
  });
  const tr = new ExerciseTracker(getExercise("shoulder-abduction")!, { firstRepRange: true });
  for (const f of frames) tr.update(f);
  const reps = tr.finish().reps;
  assert.deepEqual([reps.filter((r) => r.side === "left").length, reps.filter((r) => r.side === "right").length], [2, 2]);
});

/** Squats facing the camera: still for 3 s (a second to be in place, a second for the rest to be learned), then `n` squats of 2.5 s, then still; all shifted to start at `from`. */
const squats = (n: number, from = 0, bend = 90) =>
  run(3000 + n * 2500 + 800, (t) => ({ kneeFlex: t < 3000 || t >= 3000 + n * 2500 ? 0 : wave((t - 3000) % 2500, 0, bend, 2500) })).map((f) => ({ ...f, t: f.t + from }));
/** The first frame after the person was lost and found again (set by the web person-tracking layer). */
const returned = (frames: PoseFrame[]): PoseFrame[] => frames.map((f, i) => (i === 0 ? { ...f, reacquired: true } : f));

test("walking out and coming back: the count is kept, no rep is added or lost, and the range is not asked for again", () => {
  const squat = getExercise("squat")!;
  const tr = new ExerciseTracker(squat, { firstRepRange: true, placement: true, framing: framingFor(squat) });
  const events: TrackerEvent[] = [];
  const statuses: string[] = [];
  // Four squats (one range rep, three counted), 4 s away, then back: still, then three more squats.
  const first = squats(4);
  const back = returned(squats(3, first[first.length - 1]!.t + 4000));
  let countAtReturn = -1;
  for (const f of [...first, ...back]) {
    if (f.reacquired) countAtReturn = tr.snapshot().reps.full;
    events.push(...tr.update(f));
    if (f.t > back[0]!.t && f.t < back[0]!.t + 1400) statuses.push(tr.snapshot().status);
  }
  const k = kinds(events);
  assert.equal(countAtReturn, 3);
  assert.equal(tr.finish().reps.filter((r) => r.full).length, 6, "three before and three after: none added, none lost");
  assert.equal(k.filter((x) => x === "range-set").length, 1, "the range is kept: no second first rep");
  assert.equal(k.filter((x) => x === "range-start").length, 1);
  assert.ok(statuses.includes("placing"), "the in-place signal goes off and comes back");
  assert.ok(statuses.includes("calibrating"), "then 'hold still' while the starting position is learned again");
  assert.deepEqual(events.filter((e) => e.type === "placement").map((e) => (e as { ok: boolean }).ok), [true, false, true]);
});

test("coming back: an exercise measured from a start reading takes that reading again, and keeps counting", () => {
  // Neck turns: left and right in turn. Start reading, then 3 turns each way; away; back facing a little differently.
  const turns = (n: number, from: number, offset: number) =>
    run(1700 + n * 2000 + 600, (t) => {
      if (t < 1700 || t >= 1700 + n * 2000) return { headYaw: offset };
      const tt = t - 1700, dir = Math.floor(tt / 2000) % 2 === 0 ? 1 : -1;
      return { headYaw: offset + dir * wave(tt % 2000, 0, 60, 2000) };
    }).map((f) => ({ ...f, t: f.t + from }));
  const tr = new ExerciseTracker(getExercise("neck-rotation")!, { firstRepRange: true });
  const events: TrackerEvent[] = [];
  const first = turns(6, 0, 0);
  const back = returned(turns(4, first[first.length - 1]!.t + 4000, 12));
  for (const f of [...first, ...back]) events.push(...tr.update(f));
  const k = kinds(events);
  assert.equal(k.filter((x) => x === "baseline-ready").length, 2, "the start reading is taken again after coming back");
  const reps = tr.finish().reps.filter((r) => r.full);
  // Before: 3 turns each way, the first of each is the range rep: 2 + 2. After: 2 + 2, all counted.
  assert.equal(reps.length, 8, `counted ${reps.length}`);
  assert.equal(k.filter((x) => x === "range-set").length, 2, "one range per side, learned once");
});

test("coming back resting very differently: a range that no longer fits is learned again, and pain still stops any second try", () => {
  const sts = getExercise("sit-to-stand")!;
  // Half rises from a seat that reads 110 degrees up to 136 degrees; later the seat reads 123 degrees.
  const rises = (n: number, from: number, seat: number, top: number) =>
    run(1500 + n * 3000 + 800, (t) => ({ turn: 90, kneeFlex: t < 1500 || t >= 1500 + n * 3000 ? seat : wave((t - 1500) % 3000, seat, top, 3000) })).map((f) => ({ ...f, t: f.t + from }));
  const tr = new ExerciseTracker(sts, { firstRepRange: true });
  const events: TrackerEvent[] = [];
  const first = rises(3, 0, 70, 44);
  for (const f of first) events.push(...tr.update(f));
  assert.equal(kinds(events).filter((x) => x === "range-set").length, 1);
  tr.endRangeTries(); // pain was reported at some point
  const back = returned(rises(3, first[first.length - 1]!.t + 4000, 57, 44));
  for (const f of back) events.push(...tr.update(f));
  const k = kinds(events);
  assert.equal(k.filter((x) => x === "range-start").length, 2, "the old range did not fit the new rest: it is learned again");
  assert.ok(!k.includes("range-retry"), "and after pain nothing is asked");
});
