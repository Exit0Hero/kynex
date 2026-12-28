// Whole-rep identity check: scenario regression (owner's list, 29 Dec 2026). SIMULATED evidence only. Each test names
// whether the scenario is caught; "smooth takeover" is a documented, observed limitation, not a pass.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ExerciseTracker } from "../src/tracker.ts";
import { getExercise } from "../src/exercises/index.ts";
import { makeFrame } from "./synthetic.ts";
import type { PoseFrame } from "../src/types.ts";

const DT = 62;
type Mark = { at: number; kind: "miss" | "doubt" | "reacquired" | "gap"; ms?: number };
/** A squat session driven frame by frame; marks are applied at a rep's frame index (0..37: down 0-18, up 19-37). */
class Session {
  t = 0;
  tr: ExerciseTracker;
  body: (f: PoseFrame) => PoseFrame;
  constructor(on: boolean, ex = "squat", body: (f: PoseFrame) => PoseFrame = (f) => f) {
    this.body = body;
    this.tr = new ExerciseTracker(getExercise(ex)!, { resetCycleOnReacquisition: true, wholeRepIdentity: on });
  }
  stand(ms: number, param = "kneeFlex") { for (const end = this.t + ms; this.t < end; this.t += DT) this.tr.update(this.body(makeFrame(this.t, { [param]: 0 }))); return this; }
  rep(marks: Mark[] = [], param = "kneeFlex", depth = 90, bodyAt?: (i: number) => ((f: PoseFrame) => PoseFrame) | null) {
    const seq = [...Array.from({ length: depth / 5 + 1 }, (_, i) => i * 5), ...Array.from({ length: depth / 5 + 1 }, (_, i) => depth - i * 5)];
    seq.forEach((a, i) => {
      this.t += DT / 1.5;
      const m = marks.find((x) => x.at === i);
      if (m?.kind === "miss") { this.tr.miss(); return; }
      if (m?.kind === "gap") { for (let g = 0; g < (m.ms ?? 0); g += DT) this.tr.miss(); this.t += m.ms ?? 0; }
      let f = makeFrame(this.t, { [param]: a });
      f = (bodyAt?.(i) ?? this.body)(f);
      if (m?.kind === "doubt") Object.assign(f, { identityDoubt: true });
      if (m?.kind === "reacquired" || (m?.kind === "gap" && (m.ms ?? 0) >= 1000)) Object.assign(f, { reacquired: true });
      this.tr.update(f);
    });
    return this.stand(1500, param);
  }
  get full() { return this.tr.snapshot().reps.full; }
}

test("tracking loss at the beginning, middle and end of a rep: each discarded; option off counts it", () => {
  // Frames 4 (20 deg, just out of rest), 18 (bottom) and 33 (20 deg on the way back up).
  for (const at of [4, 18, 33]) {
    const on = new Session(true).stand(2500).rep([{ at, kind: "miss" }]);
    const off = new Session(false).stand(2500).rep([{ at, kind: "miss" }]);
    assert.equal(off.full, 1, `off, frame ${at}`);
    assert.equal(on.full, 0, `on, frame ${at}`);
    assert.equal(on.tr.finish().discarded?.length, 1, `on, frame ${at}`);
  }
});

test("a loss while still in the rest zone (0-15 deg) before the movement, or after the rep has closed, is not inside the rep", () => {
  // Attempt 2: the span runs from the last rest frame to the rep's end. Standing still is not part of a rep.
  for (const at of [1, 36]) assert.equal(new Session(true).stand(2500).rep([{ at, kind: "miss" }]).full, 1, `frame ${at}`);
});

test("brief mid-rep losses of 0.1 to 0.6 s: discarded (the known cost); a 1.2 s loss is dropped either way", () => {
  for (const ms of [100, 300, 600]) assert.equal(new Session(true).stand(2500).rep([{ at: 18, kind: "gap", ms }]).full, 0, `${ms} ms`);
  assert.equal(new Session(false).stand(2500).rep([{ at: 18, kind: "gap", ms: 1200 }]).full, 0, "off: a >= 1 s gap already drops the rep");
});

test("repeated interruptions: only the interrupted reps are discarded, every clean rep counts", () => {
  const s = new Session(true).stand(2500);
  const pattern = [true, false, true, true, false, false, true, false, false, false];
  for (const hit of pattern) s.rep(hit ? [{ at: 10, kind: "miss" }, { at: 25, kind: "doubt" }] : []);
  assert.equal(s.full, pattern.filter((x) => !x).length);
  assert.equal(s.tr.finish().discarded?.length, pattern.filter((x) => x).length);
});

test("re-acquisition during a rep: the rep is never counted (on: discarded with no measurement)", () => {
  for (const on of [true, false]) {
    const s = new Session(on).stand(2500).rep([{ at: 18, kind: "reacquired" }]);
    assert.equal(s.full, 0, `on=${on}`);
    assert.equal(s.tr.finish().reps.length, 0);
  }
});

test("session interruption and recovery: after a 3 s loss and re-acquisition, clean reps count again", () => {
  const s = new Session(true).stand(2500).rep();
  for (let g = 0; g < 3000; g += DT) s.tr.miss();
  s.t += 3000;
  const f = makeFrame(s.t, { kneeFlex: 0 });
  s.tr.update(Object.assign(f, { reacquired: true }));
  s.stand(3000).rep().rep();
  assert.equal(s.full, 3);
});

test("exercise switching: a doubt in one exercise's tracker never affects the next exercise", () => {
  const a = new Session(true, "squat").stand(2500).rep([{ at: 18, kind: "doubt" }]);
  assert.equal(a.full, 0);
  const b = new Session(true, "squat").stand(2500).rep().rep();
  assert.equal(b.full, 2);
});

test("long session: 200 reps, every 10th interrupted: 180 counted, 20 discarded, flat memory", () => {
  const s = new Session(true).stand(2500);
  for (let i = 0; i < 200; i++) s.rep(i % 10 === 9 ? [{ at: 20, kind: "miss" }] : []);
  assert.equal(s.full, 180);
  const r = s.tr.finish();
  assert.equal(r.discarded?.length, 20);
  assert.ok((s.tr as unknown as { identityDoubts: number[] }).identityDoubts.length <= 1000);
});

// Wrong-person takeover and same-position swap: measured on the recorded composites (bench/results/2026-12-29-whole-rep/),
// where every takeover passed through a tracking gap or a guard doubt. Simulated here as the guard would report it.
test("wrong-person takeover reported by the guard mid-rep: discarded", () => {
  const other = (f: PoseFrame): PoseFrame => ({ ...f, image: f.image.map((p) => ({ ...p, x: p.x + 0.15 })) });
  const s = new Session(true).stand(2500).rep([{ at: 15, kind: "miss" }, { at: 16, kind: "doubt" }], "kneeFlex", 90, (i) => (i >= 16 ? other : null));
  assert.equal(s.full, 0);
});

test("KNOWN LIMITATION (observed): a smooth takeover with no gap and no guard doubt is still counted", () => {
  // A second person of the same build continues the movement from the same spot, with no missing frame and no doubt.
  // Nothing in the frames tells the engine; the rep counts. This is the open H1 risk, not a pass.
  const s = new Session(true).stand(2500).rep([], "kneeFlex", 90, (i) => (i >= 19 ? (f) => ({ ...f, image: f.image.map((p) => ({ ...p, x: p.x + 0.004 })) }) : null));
  assert.equal(s.full, 1, "the smooth takeover is NOT caught");
});
