import assert from "node:assert/strict";
import { test } from "node:test";
import { HOLD_MS, JointJumpGuard } from "../src/joint-jump.ts";
import { makeFrame } from "./synthetic.ts";
import type { PoseFrame } from "../src/types.ts";

const shift = (f: PoseFrame, j: number, dx: number, dy: number): PoseFrame => {
  const image = [...f.image], world = [...f.world];
  image[j] = { ...image[j]!, x: image[j]!.x + dx, y: image[j]!.y + dy };
  world[j] = { ...world[j]!, x: world[j]!.x + dx * 2.4 };
  return { ...f, image, world };
};

test("an isolated confident jump of a knee is marked not observed; coordinates untouched; accepted again on return", () => {
  const g = new JointJumpGuard();
  for (let t = 0; t <= 300; t += 33) g.apply(makeFrame(t, { kneeFlex: 20 }));
  const bad = shift(makeFrame(333, { kneeFlex: 20 }), 25, 0.12, 0);
  const out = g.apply(bad);
  assert.deepEqual(out.jumped, [25]);
  assert.equal(out.frame.image[25]!.visibility, 0);
  assert.equal(out.frame.world[25]!.visibility, 0);
  assert.equal(out.frame.image[25]!.x, bad.image[25]!.x);
  assert.equal(out.frame.image[27]!.visibility, bad.image[27]!.visibility, "ankle not judged against a jumped knee");
  assert.deepEqual(g.apply(makeFrame(366, { kneeFlex: 20 })).jumped, []);
});

test("a sustained change is accepted after HOLD_MS (the guard cannot judge persistent offsets)", () => {
  const g = new JointJumpGuard();
  for (let t = 0; t <= 300; t += 33) g.apply(makeFrame(t, {}));
  let last: number[] = [];
  for (let t = 333; t <= 333 + HOLD_MS + 100; t += 33) last = g.apply(shift(makeFrame(t, {}), 15, 0.1, 0)).jumped;
  assert.deepEqual(last, []);
});

test("no false flags on smooth fast movement (arm raises and squats, 15 and 30 fps)", () => {
  for (const fps of [15, 30]) {
    const g = new JointJumpGuard();
    for (let t = 0; t < 8000; t += 1000 / fps) {
      const v = 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / 1400);
      assert.deepEqual(g.apply(makeFrame(t, { abdL: 150 * v, abdR: 150 * v, kneeFlex: 90 * v })).jumped, [], `fps ${fps} t ${t}`);
    }
  }
});

test("a time gap resets the history: no flag across it", () => {
  const g = new JointJumpGuard();
  for (let t = 0; t <= 300; t += 33) g.apply(makeFrame(t, {}));
  assert.deepEqual(g.apply(shift(makeFrame(700, {}), 15, 0.1, 0)).jumped, []);
});

// ---- Phase 3 (P3.1): adaptive guard ----
import { ExerciseTracker, getExercise } from "../src/index.ts";

test("v2: a sustained error is held without drift and never learnt; the true position on return is NOT flagged", () => {
  for (const adaptive of [false, true]) {
    const g = new JointJumpGuard({ adaptive: adaptive ? "v2" : false });
    let t = 0;
    for (; t <= 400; t += 33) g.apply(makeFrame(t, { kneeFlex: 20 + t / 40 })); // moving knee: v1 extrapolates
    const during: number[][] = [];
    // A misplaced knee that stretches its thigh (the common case: segment length changes).
    for (let k = 0; k < 18; k++, t += 33) during.push(g.apply(shift(makeFrame(t, { kneeFlex: 20 + t / 40 }), 25, 0.0, 0.07)).jumped);
    const after = g.apply(makeFrame(t, { kneeFlex: 20 + t / 40 })).jumped;
    if (!adaptive) continue; // v1's drift shows with sensor noise (bench/multimodel); here only v2's guarantee is asserted
    assert.ok(during.every((j) => j.includes(25)), "every error frame held");
    assert.deepEqual(after, [], "true position accepted on return");
  }
});

test("v2 cascade: an elbow error does not make the (correct) wrist look like a jump", () => {
  const g = new JointJumpGuard({ adaptive: "v2" });
  let t = 0;
  for (; t <= 400; t += 33) g.apply(makeFrame(t, { abdL: 60 }));
  const seen: number[][] = [];
  for (let k = 0; k < 8; k++, t += 33) seen.push(g.apply(shift(makeFrame(t, { abdL: 60 }), 13, 0.07, 0.04)).jumped);
  assert.ok(seen.every((j) => j.includes(13) && !j.includes(15)), JSON.stringify(seen));
  assert.deepEqual(g.apply(makeFrame(t, { abdL: 60 })).jumped, [], "no wrist flag when the elbow returns");
});

test("v2: a short occlusion keeps history, so reappearing in the wrong place is still judged", () => {
  const g = new JointJumpGuard({ adaptive: "v2" });
  let t = 0;
  for (; t <= 400; t += 33) g.apply(makeFrame(t, {}));
  const hide = (f: PoseFrame) => ({ ...f, image: f.image.map((p, i) => (i === 27 ? { ...p, visibility: 0.1 } : p)) });
  for (let k = 0; k < 5; k++, t += 33) g.apply(hide(makeFrame(t, {})));
  assert.deepEqual(g.apply(shift(makeFrame(t, {}), 27, 0.09, 0)).jumped, [27]);
});

test("v2: no false flags on smooth fast movement (same cases as v1)", () => {
  for (const fps of [15, 30]) {
    const g = new JointJumpGuard({ adaptive: "v2" });
    for (let t = 0; t < 8000; t += 1000 / fps) {
      const v = 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / 1400);
      assert.deepEqual(g.apply(makeFrame(t, { abdL: 150 * v, abdR: 150 * v, kneeFlex: 90 * v })).jumped, [], `fps ${fps} t ${t}`);
    }
  }
});

test("v2 marks frame.suspect; the tracker bridges suspect-only gaps without an interruption (option on only)", () => {
  const def = getExercise("squat")!;
  for (const grace of [0, 1000]) {
    const g = new JointJumpGuard({ adaptive: "v2" });
    const tr = new ExerciseTracker(def, grace ? { suspectGraceMs: grace } : {});
    let interruptions = 0, t = 0;
    for (; t < 3000; t += 33) for (const e of tr.update(g.apply(makeFrame(t, { kneeFlex: 10 })).frame)) if (e.type === "visibility" && !e.ok) interruptions++;
    for (let k = 0; k < 18; k++, t += 33) {
      const r = g.apply(shift(makeFrame(t, { kneeFlex: 10 }), 25, 0.08, 0.03));
      assert.deepEqual(r.frame.suspect, [25]);
      for (const e of tr.update(r.frame)) if (e.type === "visibility" && !e.ok) interruptions++;
    }
    assert.equal(interruptions, grace ? 0 : 1, `grace ${grace}`);
  }
});

test("v2 KNOWN LIMITATION: a steady sideways knee error with normal segment lengths is accepted after EARLY_MS", () => {
  const g = new JointJumpGuard({ adaptive: "v2" });
  let t = 0;
  for (; t <= 400; t += 33) g.apply(makeFrame(t, { kneeFlex: 20 }));
  const out: number[][] = [];
  // Sideways shift: thigh and shank lengths change only ~7%, under the 20% signature.
  for (let k = 0; k < 18; k++, t += 33) out.push(g.apply(shift(makeFrame(t, { kneeFlex: 20 }), 25, 0.07, 0)).jumped);
  assert.ok(out[0]!.includes(25), "onset caught");
  assert.ok(!out.at(-1)!.includes(25), "then the wrong knee is accepted as movement (documented limitation)");
  assert.ok(out.at(-1)!.includes(27), "...and the correct ankle is then judged against it (side effect, documented)");
});

// ---- Phase 4 (P4.1): time-aware guard, JointJumpGuard({ adaptive: true }) ----
const v3 = () => new JointJumpGuard({ adaptive: true });
const warm = (g: JointJumpGuard, until: number, dt = 33, opts = {}) => { let t = 0; for (; t <= until; t += dt) g.apply(makeFrame(t, opts)); return t; };

test("v3: a confident step error is suspect, hidden, never learnt; the reverse step on return releases it", () => {
  const g = v3();
  let t = warm(g, 500);
  const during: number[][] = [];
  for (let k = 0; k < 12; k++, t += 33) during.push(g.apply(shift(makeFrame(t, {}), 25, 0.0, 0.07)).jumped);
  assert.ok(during.every((j) => j.includes(25)), JSON.stringify(during));
  assert.deepEqual(g.apply(makeFrame(t, {})).jumped, [], "returned");
  assert.ok((g.transitions.returned ?? 0) >= 1);
});

test("v3: a steady offset is NOT released for being steady (stationary hold proves nothing)", () => {
  const g = v3();
  let t = warm(g, 500);
  let last: number[] = [];
  for (let k = 0; k < 25; k++, t += 33) last = g.apply(shift(makeFrame(t, {}), 25, 0.07, 0)).jumped; // ~800 ms < HOLD_MS
  assert.ok(last.includes(25), "still suspect after 800 ms of a steady wrong position");
});

test("v3: tolerance follows elapsed time: smooth fast movement at 10, 15, 20 fps and irregular intervals is not flagged", () => {
  for (const dts of [[100], [66], [50], [33, 67, 100, 33, 50]]) {
    const g = v3();
    let t = 0, k = 0;
    while (t < 8000) {
      const v = 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / 1400);
      assert.deepEqual(g.apply(makeFrame(t, { abdL: 150 * v, abdR: 150 * v, kneeFlex: 90 * v })).jumped, [], `dts ${dts} t ${t}`);
      t += dts[k++ % dts.length]!;
    }
  }
});

test("v3: duplicate and out-of-order timestamps change no state; a long freeze resets instead of judging", () => {
  const g = v3();
  let t = warm(g, 500);
  const bad = shift(makeFrame(t, {}), 15, 0.1, 0);
  assert.deepEqual(g.apply(bad).jumped, [15]);
  assert.deepEqual(g.apply({ ...bad }).jumped, [15], "duplicate repeats the decision");
  assert.deepEqual(g.apply(makeFrame(t - 50, {})).jumped, [15], "out-of-order frame: previous decision repeated, nothing learnt");
  t += 33;
  assert.deepEqual(g.apply(shift(makeFrame(t, {}), 15, 0.1, 0)).jumped, [15], "still suspect: out-of-order frame did not release it");
  assert.deepEqual(g.apply(shift(makeFrame(t + 900, {}), 15, 0.1, 0)).jumped, [], "after a 900 ms freeze nothing can be judged");
  assert.ok((g.transitions["gap-reset"] ?? 0) >= 1 && (g.transitions["timing-skip"] ?? 0) >= 2);
});

test("v3: at 5 fps the tolerance is wide (200 ms gaps): moderate errors pass, only gross jumps are flagged", () => {
  const g = v3();
  let t = warm(g, 1000, 200);
  assert.deepEqual(g.apply(shift(makeFrame(t, {}), 25, 0.07, 0)).jumped, [], "0.34 torso: cannot be told from movement in 200 ms");
  const h = v3();
  const u = warm(h, 1000, 200);
  assert.deepEqual(h.apply(shift(makeFrame(u, {}), 25, 0.25, 0)).jumped, [25], "1.2 torso in 200 ms from rest: flagged");
});

test("v3: an implausible torso frame is skipped: no judgement, no learning", () => {
  const g = v3();
  let t = warm(g, 500);
  const f = makeFrame(t, {});
  const squashed = { ...f, image: f.image.map((p, i) => (i === 23 || i === 24 ? { ...p, y: p.y - 0.12 } : p)) };
  assert.deepEqual(g.apply(squashed).jumped, []);
  assert.ok((g.transitions["torso-skip"] ?? 0) >= 1);
  t += 33;
  assert.deepEqual(g.apply(makeFrame(t, {})).jumped, [], "normal frame after the glitch is fine");
});

test("v3: independent confirmation releases a suspect joint only while fresh; stale confirmations expire", () => {
  const g = v3();
  let t = warm(g, 500);
  g.apply(shift(makeFrame(t, {}), 15, 0.1, 0)); t += 33;
  g.confirm([15], t - 400); // stale
  assert.deepEqual(g.apply(shift(makeFrame(t, {}), 15, 0.1, 0)).jumped, [15]); t += 33;
  g.confirm([15], t);
  assert.deepEqual(g.apply(shift(makeFrame(t, {}), 15, 0.1, 0)).jumped, [], "fresh confirmation releases");
});

test("v3: cascade: an elbow error does not flag the correct wrist on return", () => {
  const g = v3();
  let t = warm(g, 500, 33, { abdL: 60 });
  for (let k = 0; k < 8; k++, t += 33) { const j = g.apply(shift(makeFrame(t, { abdL: 60 }), 13, 0.07, 0.04)).jumped; assert.ok(j.includes(13) && !j.includes(15), JSON.stringify(j)); }
  assert.deepEqual(g.apply(makeFrame(t, { abdL: 60 })).jumped, []);
});

test("v3: when the parent's state changes during a hold, the child is re-judged in the new reference (no 1 s hold of a correct wrist)", () => {
  const g = v3();
  let t = 0;
  const pose = (tt: number) => makeFrame(tt, { abdL: 40 + 60 * Math.min(1, tt / 3000) }); // arm rising
  for (; t <= 600; t += 33) g.apply(pose(t));
  for (let k = 0; k < 8; k++, t += 33) {
    let f = shift(pose(t), 13, 0.07, 0.04); // elbow misplaced
    if (k >= 1) f = shift(f, 15, 0.08, 0); // wrist glitch while the elbow is suspect (judged vs shoulder), ends with it
    g.apply(f);
  }
  let wristHidden = 0;
  for (let k = 0; k < 20; k++, t += 33) if (g.apply(pose(t)).jumped.includes(15)) wristHidden++;
  assert.ok(wristHidden <= 2, `correct wrist hidden ${wristHidden} frames after the elbow returned`);
});

// ---- Phase 5 (P5.1): secondary-assisted holds ----
test("assisted: a confirmation of a frame INSIDE the hold releases it; one from before the hold does not", () => {
  for (const [srcOffset, released] of [[+33, true], [-66, false]] as const) {
    const g = new JointJumpGuard({ adaptive: true, secondaryAssisted: true });
    let t = warm(g, 500);
    const onset = t;
    g.apply(shift(makeFrame(t, {}), 15, 0.1, 0)); t += 33;
    g.apply(shift(makeFrame(t, {}), 15, 0.1, 0)); t += 33;
    g.confirmAt([15], onset + srcOffset);
    const j = g.apply(shift(makeFrame(t, {}), 15, 0.1, 0)).jumped;
    assert.equal(!j.includes(15), released, `source offset ${srcOffset}`);
  }
});
test("assisted: without a confirmation a steady error stays held (no geometric early release)", () => {
  const g = new JointJumpGuard({ adaptive: true, secondaryAssisted: true });
  let t = warm(g, 500), last: number[] = [];
  for (let k = 0; k < 20; k++, t += 33) last = g.apply(shift(makeFrame(t, {}), 15, 0.1, 0)).jumped;
  assert.ok(last.includes(15));
});
