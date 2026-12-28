// Whole-rep identity check (29 Dec 2026, bench/results/2026-12-29-whole-rep/): a rep is counted only if the patient
// was confirmed for the whole of it: no missing frame and no identity doubt from the person guard between its start
// and its end. Off by default (TrackerOptions.wholeRepIdentity).
import assert from "node:assert/strict";
import { test } from "node:test";
import { ExerciseTracker } from "../src/tracker.ts";
import { getExercise } from "../src/exercises/index.ts";
import { makeFrame } from "./synthetic.ts";

const DT = 62;
function stand(tr: ExerciseTracker, t0: number, ms: number, opts: { missAt?: number; doubtAt?: number } = {}): number {
  let t = t0;
  for (let i = 0; t < t0 + ms; t += DT, i++) {
    if (i === opts.missAt) { tr.miss(); continue; }
    const f = makeFrame(t, { kneeFlex: 0 });
    if (i === opts.doubtAt) Object.assign(f, { identityDoubt: true });
    tr.update(f);
  }
  return t;
}
/** One squat to 90 degrees and back; optionally one missing frame, or one frame the person guard doubted, at the bottom. */
function squat(tr: ExerciseTracker, t0: number, at: "miss" | "doubt" | null): number {
  let t = t0;
  const frames: number[] = [];
  for (let a = 0; a <= 90; a += 5) frames.push(a);
  for (let a = 90; a >= 0; a -= 5) frames.push(a);
  frames.forEach((a, i) => {
    t += DT / 1.5;
    const bottom = i === 19;
    if (bottom && at === "miss") { tr.miss(); return; }
    const f = makeFrame(t, { kneeFlex: a });
    if (bottom && at === "doubt") Object.assign(f, { identityDoubt: true });
    tr.update(f);
  });
  return stand(tr, t, 1500);
}
const make = (on: boolean | undefined) =>
  new ExerciseTracker(getExercise("squat")!, { resetCycleOnReacquisition: true, ...(on === undefined ? {} : { wholeRepIdentity: on }) });

test("off by default: a frame missing mid-rep does not change the count", () => {
  for (const on of [undefined, false]) {
    const tr = make(on);
    squat(tr, stand(tr, 0, 2500), "miss");
    assert.equal(tr.snapshot().reps.full, 1);
  }
});

test("on: a clean rep still counts, with the same peak as with the option off", () => {
  const a = make(true), b = make(false);
  for (const tr of [a, b]) squat(tr, stand(tr, 0, 2500), null);
  assert.equal(a.snapshot().reps.full, 1);
  assert.deepEqual(a.finish().reps.map((r) => r.peak), b.finish().reps.map((r) => r.peak));
});

test("on: a frame missing inside the rep: not counted, recorded as uncertain with the reason", () => {
  const tr = make(true);
  const events: { type: string; reason?: string }[] = [];
  const t = stand(tr, 0, 2500);
  const orig = tr.update.bind(tr);
  tr.update = (f) => { const e = orig(f); events.push(...e as never[]); return e; };
  squat(tr, t, "miss");
  assert.equal(tr.snapshot().reps.full, 0);
  const u = events.find((e) => e.type === "uncertain");
  assert.ok(u, "an uncertain event is emitted");
  assert.match(u!.reason!, /patient not confirmed/);
  assert.equal(tr.finish().reps.length, 0, "no rep record, so no angle or form result is kept");
});

test("on: a frame the person guard doubted inside the rep: not counted", () => {
  const tr = make(true);
  squat(tr, stand(tr, 0, 2500), "doubt");
  assert.equal(tr.snapshot().reps.full, 0);
});

test("on: a doubt or missing frame while resting before the rep does not discard the next rep", () => {
  for (const o of [{ missAt: 30 }, { doubtAt: 30 }]) {
    const tr = make(true);
    squat(tr, stand(tr, 0, 2500, o), null);
    assert.equal(tr.snapshot().reps.full, 1, JSON.stringify(o));
  }
});

test("on: a doubt in one rep does not affect the next", () => {
  const tr = make(true);
  let t = squat(tr, stand(tr, 0, 2500), "doubt");
  t = squat(tr, t, null);
  assert.equal(tr.snapshot().reps.full, 1);
});

test("on: a long session keeps a bounded doubt list", () => {
  const tr = make(true);
  let t = stand(tr, 0, 2500);
  for (let i = 0; i < 400; i++) { tr.miss(); t = stand(tr, t + DT, 2 * DT); }
  assert.ok((tr as unknown as { identityDoubts: number[] }).identityDoubts.length <= 1000);
  squat(tr, t, null);
  assert.equal(tr.snapshot().reps.full, 1);
});
