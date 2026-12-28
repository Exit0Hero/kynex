// Whole-rep identity check (29 Dec 2026, bench/results/2026-12-29-whole-rep/): a rep is counted only if the patient
// was confirmed for the whole of it: no missing frame and no identity doubt from the person guard between its start
// and its end. Off by default (TrackerOptions.wholeRepIdentity).
import assert from "node:assert/strict";
import { test } from "node:test";
import { ExerciseTracker } from "../src/tracker.ts";
import { getExercise } from "../src/exercises/index.ts";
import { makeFrame, run } from "./synthetic.ts";
import { LM } from "../src/landmarks.ts";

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

test("on: a frame missing inside the rep: discarded, with no measurement kept anywhere", () => {
  const tr = make(true);
  const events: { type: string; reason?: string }[] = [];
  const t = stand(tr, 0, 2500);
  const orig = tr.update.bind(tr);
  tr.update = (f) => { const e = orig(f); events.push(...e as never[]); return e; };
  squat(tr, t, "miss");
  assert.equal(tr.snapshot().reps.full, 0);
  const d = events.find((e) => e.type === "discarded") as { reason: string; startMs: number; endMs: number } | undefined;
  assert.ok(d, "a discarded event is emitted");
  assert.match(d!.reason, /patient not confirmed/);
  assert.equal(Object.keys(d!).sort().join(","), "endMs,reason,side,startMs,type", "the event carries no measurement");
  assert.ok(!events.some((e) => e.type === "rep" || e.type === "partial" || e.type === "uncertain"));
  const r = tr.finish();
  assert.equal(r.reps.length, 0, "no rep record (no angle, no form result)");
  assert.equal(r.uncertain.length, 0, "not saved as an unconfirmed attempt with its range");
  assert.equal(r.small?.length ?? 0, 0);
  assert.equal(r.discarded?.length, 1);
  assert.deepEqual(r.best, {}, "no best range from it");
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

test("on: a shallow movement with a missing frame is discarded too (no partial record, no 'go deeper' cue)", () => {
  const tr = make(true);
  let t = stand(tr, 0, 2500);
  const evs: string[] = [];
  for (let a = 0; a <= 50; a += 5) { t += DT / 1.5; if (a === 50) { tr.miss(); continue; } evs.push(...tr.update(makeFrame(t, { kneeFlex: a })).map((e) => e.type)); }
  for (let a = 50; a >= 0; a -= 5) { t += DT / 1.5; evs.push(...tr.update(makeFrame(t, { kneeFlex: a })).map((e) => e.type)); }
  stand(tr, t, 1500);
  const off = make(false);
  let u = stand(off, 0, 2500);
  for (let a = 0; a <= 50; a += 5) { u += DT / 1.5; off.update(makeFrame(u, { kneeFlex: a })); }
  for (let a = 50; a >= 0; a -= 5) { u += DT / 1.5; off.update(makeFrame(u, { kneeFlex: a })); }
  stand(off, u, 1500);
  assert.ok(off.finish().reps.length + off.finish().uncertain.length + (off.finish().small?.length ?? 0) > 0, "control: the movement is recorded with the option off");
  assert.ok(!evs.includes("partial"));
  const r = tr.finish();
  assert.equal(r.reps.length + r.uncertain.length + (r.small?.length ?? 0), 0);
});

function shrugs(missInside: boolean) {
  const lift = (t: number) => {
    if (t < 2000) return 0;
    const u = (t - 2000) % 2500;
    return u < 400 ? (u / 400) * 0.08 : u < 1500 ? 0.08 : u < 1900 ? ((1900 - u) / 400) * 0.08 : 0;
  };
  return run(2000 + 2500 * 3, () => ({})).map((f) => {
    const u = (f.t - 2000) % 2500;
    if (missInside && f.t >= 2000 && u >= 1200 && u < 1260) return null;
    const image = f.image.map((p) => ({ ...p }));
    for (const i of [LM.leftShoulder, LM.rightShoulder]) image[i]!.y -= lift(f.t);
    for (const i of [LM.leftHip, LM.rightHip]) { image[i]!.y = 0.55; image[i]!.x += 0.2; }
    return { ...f, image };
  });
}
test("on: form faults that began during a discarded movement are rolled back (counts and episodes)", () => {
  const feed = (on: boolean, miss: boolean) => {
    const tr = new ExerciseTracker(getExercise("shoulder-shrug")!, { wholeRepIdentity: on });
    for (const f of shrugs(miss)) { if (f) tr.update(f); else tr.miss(); }
    return tr.finish();
  };
  const control = feed(true, false);
  assert.ok((control.faultCounts["trunk-side-lean"] ?? 0) >= 1, "control: the lean is a fault with clean tracking");
  assert.ok(control.reps.length >= 1);
  const off = feed(false, true);
  assert.ok((off.faultCounts["trunk-side-lean"] ?? 0) >= 1, "option off: unchanged behaviour");
  const on = feed(true, true);
  assert.equal(on.reps.length, 0);
  const inReps = on.faultEpisodes.filter((e) => on.discarded!.some((d) => e.startMs >= d.startMs && e.startMs <= d.endMs));
  assert.equal(inReps.length, 0, "no episode left that began inside a discarded movement");
  assert.equal(on.faultCounts["trunk-side-lean"] ?? 0, on.faultEpisodes.filter((e) => e.faultId === "trunk-side-lean").length, "counts match the episodes kept");
});
