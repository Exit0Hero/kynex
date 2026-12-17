import assert from "node:assert/strict";
import { test } from "node:test";
import { EXERCISES, getExercise } from "../src/exercises/index.ts";
import { ExerciseTracker, type TrackerEvent } from "../src/tracker.ts";
import { run, wave } from "./synthetic.ts";
import { LM } from "../src/landmarks.ts";
import { HOLD_CUE } from "../src/tracker.ts";

function feed(id: string, frames: ReturnType<typeof run>, opts = {}) {
  const def = getExercise(id);
  assert.ok(def, `exercise ${id} exists`);
  const tr = new ExerciseTracker(def!, opts);
  const events: TrackerEvent[] = [];
  for (const f of frames) events.push(...tr.update(f));
  return { tr, events, result: tr.finish() };
}

test("catalogue has 36 uniquely-identified exercises with complete content", () => {
  assert.equal(EXERCISES.length, 36);
  assert.equal(new Set(EXERCISES.map((e) => e.id)).size, 36);
  for (const e of EXERCISES) {
    assert.ok(e.name.en && e.name.hi, `${e.id} name`);
    assert.ok(e.steps.length > 0, `${e.id} steps`);
    assert.ok(e.reps || e.hold, `${e.id} has a counting rule`);
    assert.ok(e.dose.sets >= 1, `${e.id} dose`);
    assert.ok((e.dose.reps ?? 0) > 0 || (e.dose.holdSeconds ?? 0) > 0, `${e.id} reps or hold`);
  }
});

test("shoulder abduction counts full reps on the moving arm only", () => {
  // Left arm 20 -> 160 degrees, 3 cycles of 2 s.
  const frames = run(6000, (t) => ({ abdL: wave(t, 20, 160, 2000), abdR: 15 }));
  const { result } = feed("shoulder-abduction", frames);
  const left = result.reps.filter((r) => r.side === "left");
  const right = result.reps.filter((r) => r.side === "right");
  assert.equal(left.length, 3);
  assert.ok(left.every((r) => r.full));
  assert.equal(right.length, 0);
  assert.ok(Math.abs((result.best.left ?? 0) - 160) < 3, `best ${result.best.left}`);
});

test("a rep of about half the range counts and is marked as short of the range (near-misses count, 18 Dec 2026)", () => {
  const frames = run(4000, (t) => ({ abdL: wave(t, 20, 95, 2000) }));
  const { result, events } = feed("shoulder-abduction", frames);
  const left = result.reps.filter((r) => r.side === "left");
  assert.equal(left.length, 2);
  assert.ok(left.every((r) => r.full && r.shortOfRange), "counted, and told it fell short");
  assert.ok(!events.some((e) => e.type === "partial"));
  const all = feed("shoulder-abduction", run(4000, (t) => ({ abdL: wave(t, 20, 150, 2000) })));
  assert.ok(all.result.reps.every((r) => r.full && !r.shortOfRange), "a full-range rep is not marked");
});

test("squat depth is measured from both knees and counted bilaterally", () => {
  // Knee flexion 5 -> 85 degrees => knee angle 175 -> 95.
  const frames = run(6000, (t) => ({ kneeFlex: wave(t, 5, 85, 3000) }));
  const { result } = feed("squat", frames);
  assert.equal(result.reps.length, 2);
  assert.ok(result.reps.every((r) => r.full && r.side === null));
  assert.ok(Math.abs(result.reps[0]!.peak - 95) < 4, `peak ${result.reps[0]!.peak}`);
});

test("noise below the start threshold does not count reps", () => {
  const frames = run(5000, (t) => ({ abdL: wave(t, 20, 45, 1000) }));
  const { result } = feed("shoulder-abduction", frames);
  assert.equal(result.reps.length, 0);
});

test("single-leg balance completes a 30 s hold and reports sway", () => {
  const frames = run(32000, (t) => ({ liftR: t > 500 ? 0.1 : 0 }));
  const { result, events } = feed("single-leg-stance", frames, { side: "right" });
  assert.ok(events.some((e) => e.type === "hold-complete"));
  const done = result.holds.find((h) => h.completed);
  assert.ok(done);
  if (!done) return;
  assert.ok(done.seconds >= 30);
  assert.ok(Math.abs(done.best - 10) < 1.5, `foot lift ${done.best} cm`);
  assert.ok((done.secondary.sway ?? 99) < 0.5, "a perfectly still body has ~0 sway");
});

test("neck rotation captures a baseline then counts each side", () => {
  const frames = run(1600 + 8000, (t) => {
    if (t < 1600) return { headYaw: 0 };
    const tt = t - 1600;
    // left turn, right turn, left turn, right turn
    const cycle = Math.floor(tt / 2000);
    const dir = cycle % 2 === 0 ? 1 : -1;
    return { headYaw: dir * wave(tt % 2000, 0, 70, 2000) };
  });
  const { result, events } = feed("neck-rotation", frames);
  assert.ok(events.some((e) => e.type === "baseline-ready"));
  const l = result.reps.filter((r) => r.side === "left").length;
  const r = result.reps.filter((r) => r.side === "right").length;
  assert.equal(l + r, 4);
  assert.equal(l, 2);
  assert.equal(r, 2);
});

test("neck rotation: a start reading taken while the head is turned is thrown away", () => {
  // Phone test 22 Nov 2026: the patient was still looking aside when tracking began, the
  // "straight ahead" reading was taken at ~35 degrees, and one side could never count.
  const frames = run(1600 + 1600 + 8000, (t) => {
    if (t < 1600) return { headYaw: 35 }; // looking aside
    if (t < 3200) return { headYaw: 0 }; // now looking straight at the phone
    const tt = t - 3200;
    const dir = Math.floor(tt / 2000) % 2 === 0 ? 1 : -1;
    return { headYaw: dir * wave(tt % 2000, 0, 55, 2000) };
  });
  const { result, events } = feed("neck-rotation", frames);
  assert.ok(events.some((e) => e.type === "baseline-retry"), "asks the person to hold still facing forward");
  assert.equal(result.reps.filter((r) => r.side === "left" && r.full).length, 2);
  assert.equal(result.reps.filter((r) => r.side === "right" && r.full).length, 2);
});

test("a start reading taken while moving is thrown away", () => {
  const frames = run(1600 + 1600 + 4000, (t) => {
    if (t < 1600) return { headYaw: wave(t, -15, 15, 800) }; // fidgeting
    if (t < 3200) return { headYaw: 0 };
    const tt = t - 3200;
    const dir = Math.floor(tt / 2000) % 2 === 0 ? 1 : -1;
    return { headYaw: dir * wave(tt % 2000, 0, 55, 2000) };
  });
  const { result, events } = feed("neck-rotation", frames);
  assert.ok(events.some((e) => e.type === "baseline-retry"));
  assert.equal(result.reps.filter((r) => r.full).length, 2);
});

test("neck rotation: shoulders that stay still are not flagged", () => {
  const frames = run(1600 + 4000, (t) => ({ headYaw: t < 1600 ? 0 : wave(t - 1600, 0, 55, 2000), turn: 22 }));
  const { result } = feed("neck-rotation", frames);
  assert.ok(result.reps.length > 0);
  assert.ok(result.reps.every((r) => !r.faults.includes("shoulders-turning")), "a slightly angled seat is not a fault");
});

/** Turn only the shoulders about the vertical axis by `deg(t)` degrees (the head stays where the frame put it). */
function turnShoulders(frames: ReturnType<typeof run>, deg: (t: number) => number) {
  return frames.map((f) => {
    const a = (deg(f.t) * Math.PI) / 180;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const world = f.world.map((p, i) => (i === LM.leftShoulder || i === LM.rightShoulder ? { ...p, x: p.x * c + p.z * s, z: -p.x * s + p.z * c } : p));
    return { ...f, world };
  });
}

test("neck rotation: a chair at an angle to the phone is not a fault (measured from how the person sat)", () => {
  // Shoulders sit 35 degrees from the phone the whole time (the old fixed 30 degree limit failed this), head turns 55.
  const base = run(1600 + 8000, (t) => {
    if (t < 1600) return { headYaw: 0 };
    const tt = t - 1600;
    const dir = Math.floor(tt / 2000) % 2 === 0 ? 1 : -1;
    return { headYaw: dir * wave(tt % 2000, 0, 55, 2000) };
  });
  const { result } = feed("neck-rotation", turnShoulders(base, () => 35));
  assert.ok(result.reps.filter((r) => r.full).length >= 3, `full ${result.reps.filter((r) => r.full).length}`);
  assert.ok(result.reps.every((r) => !r.faults.includes("shoulders-turning")), "no fault from the seat angle");
});

test("neck rotation: shoulders that follow the head are noted, and the turn still counts", () => {
  const base = run(1600 + 8000, (t) => {
    if (t < 1600) return { headYaw: 0 };
    const tt = t - 1600;
    const dir = Math.floor(tt / 2000) % 2 === 0 ? 1 : -1;
    return { headYaw: dir * wave(tt % 2000, 0, 55, 2000) };
  });
  const frames = turnShoulders(base, (t) => (t < 1600 ? 0 : (wave((t - 1600) % 2000, 0, 55, 2000) * 0.9) * (Math.floor((t - 1600) / 2000) % 2 === 0 ? 1 : -1)));
  const { result } = feed("neck-rotation", frames);
  assert.ok(result.reps.some((r) => r.faults.includes("shoulders-turning")), "the correction is named");
  assert.ok(result.reps.filter((r) => r.full).length >= 3, "the turns still count");
});

test("neck rotation: one turn to one side is half a rep, left and right together make one", () => {
  const oneSide = run(1600 + 2200, (t) => ({ headYaw: t < 1600 ? 0 : wave(t - 1600, 0, 60, 2000) }));
  const half = feed("neck-rotation", oneSide).tr.snapshot();
  assert.equal(half.reps.fullLeft + half.reps.fullRight, 1, "one side only");
  assert.equal(Math.min(half.reps.fullLeft, half.reps.fullRight), 0, "no completed left-and-right rep yet");
  const both = run(1600 + 4400, (t) => {
    if (t < 1600) return { headYaw: 0 };
    const tt = t - 1600;
    return { headYaw: (tt < 2200 ? 1 : -1) * wave(tt % 2200, 0, 60, 2200) };
  });
  const done = feed("neck-rotation", both).tr.snapshot();
  assert.equal(Math.min(done.reps.fullLeft, done.reps.fullRight), 1, "left then right = one rep");
});

test("an exercise that does not track the hips needs only the shoulders in the picture (neck rotation, hips cut off)", () => {
  // Still for 3.2 s first: placing takes 1 s, then the start reading takes 1.5 s.
  const frames = run(3200 + 6000, (t) => (t < 3200 ? { headYaw: 0 } : { headYaw: (Math.floor((t - 3200) / 2000) % 2 === 0 ? 1 : -1) * wave((t - 3200) % 2000, 0, 55, 2000) })).map((f) => ({
    ...f,
    image: f.image.map((p, i) => (i >= 23 ? { ...p, y: 1.3 } : p)), // hips, knees and feet below the picture
  }));
  const { events, result } = feed("neck-rotation", frames, { placement: true, framing: "upper" });
  assert.ok(events.some((e) => e.type === "placement" && e.ok), "placed with the hips out of the picture");
  assert.ok(result.reps.filter((r) => r.full).length >= 2, "the turns count");
});

test("tracking pauses when required landmarks are not visible", () => {
  const frames = run(2000, (t) => ({ abdL: wave(t, 20, 160, 2000) })).map((f) => ({
    ...f,
    image: f.image.map((p) => ({ ...p, visibility: 0.1 })),
  }));
  const { result, tr } = feed("shoulder-abduction", frames);
  assert.equal(result.reps.length, 0);
  assert.equal(tr.snapshot().status, "not-visible");
});

test("a side-on exercise done facing the camera pauses with a wrong-view status", () => {
  const frames = run(3000, () => ({ turn: 0 }));
  const { result, tr } = feed("chin-tuck", frames);
  assert.equal(tr.snapshot().status, "wrong-view");
  assert.equal(result.reps.length, 0);
});

test("a facing exercise done side-on pauses, and resumes when the person turns back", () => {
  const side = run(2000, () => ({ turn: 85 }));
  const { tr } = feed("shoulder-abduction", side);
  assert.equal(tr.snapshot().status, "wrong-view");
  const back = run(6000, (t) => ({ abdL: wave(t, 20, 160, 2000) })).map((f) => ({ ...f, t: f.t + 2100 }));
  for (const f of back) tr.update(f);
  assert.notEqual(tr.snapshot().status, "wrong-view");
  assert.ok(tr.finish().reps.length >= 2);
});

test("tracking pauses and names the joints when part of the body is off-screen", () => {
  const frames = run(1500, () => ({})).map((f) => ({
    ...f,
    image: f.image.map((p, i) => (i === 27 || i === 28 ? { ...p, y: 1.2 } : p)),
  }));
  const { tr } = feed("squat", frames);
  const s = tr.snapshot();
  assert.equal(s.status, "not-visible");
  assert.deepEqual([...s.missing].sort(), [27, 28]);
});

/* ---------------- M5c: the box, complete reps, timer reset (23 Nov 2026 phone tests) ---------------- */

/** Moves the person sideways in the picture (e.g. out of the box) for frames where `when` is true. */
function shifted(frames: ReturnType<typeof run>, dx: number, when: (t: number) => boolean) {
  return frames.map((f) => (when(f.t) ? { ...f, image: f.image.map((p) => ({ ...p, x: p.x + dx })) } : f));
}

test("box: reps done before the person is in the box don't count; counting starts once in place", () => {
  // 4 squats outside the box (shifted off to the side), then 4 inside it.
  const frames = shifted(
    run(16000, (t) => ({ kneeFlex: wave(t % 2000, 0, 90, 2000) })),
    0.7,
    (t) => t < 8000,
  );
  const { result, events } = feed("squat", frames, { placement: true });
  assert.ok(events.some((e) => e.type === "placement" && e.ok));
  const full = result.reps.filter((r) => r.full).length;
  assert.ok(full >= 2 && full <= 4, `only reps inside the box count (got ${full})`);
  assert.ok(result.reps.every((r) => r.startMs >= 8000), "nothing counted while outside the box");
});

test("box: stepping out pauses counting and says so; coming back resumes", () => {
  const frames = shifted(
    run(20000, (t) => ({ kneeFlex: wave(t % 2000, 0, 90, 2000) })),
    0.7,
    (t) => t >= 8000 && t < 12000,
  );
  const { result, events } = feed("squat", frames, { placement: true });
  const placements = events.filter((e) => e.type === "placement").map((e) => (e as { ok: boolean }).ok);
  assert.deepEqual(placements, [true, false, true]);
  assert.ok(result.reps.every((r) => r.endMs < 8000 || r.startMs >= 12000), "no rep counted while out of the box");
});

test("without the placement option, behaviour is unchanged (always in place)", () => {
  const frames = run(8000, (t) => ({ kneeFlex: wave(t % 2000, 0, 90, 2000) }));
  const { tr, events } = feed("squat", frames);
  assert.ok(!events.some((e) => e.type === "placement"));
  assert.equal(tr.snapshot().placed, true);
});

test("balance: a foot touching down before the target pauses the timer; it carries on and never restarts", () => {
  // Lift for 3 s, put the foot down for 1 s, lift again: the 3 s already held count, so the 30 s is reached at about 31.5 s.
  const frames = run(36000, (t) => ({ liftR: (t > 500 && t < 3500) || t > 4500 ? 0.1 : 0 }));
  const { events, result } = feed("single-leg-stance", frames, { side: "right" });
  assert.ok(!events.some((e) => (e.type as string) === "hold-broken"), "nothing is ever reported as restarted");
  const done = result.holds.find((h) => h.completed);
  assert.ok(done && done.seconds >= 30, "the hold completes");
  assert.ok(done!.endMs < 33000, `the 3 s already held were kept (done at ${done!.endMs} ms, a restart would finish after 34500)`);
});

test("movements under half of the range are ignored and do not enter the snapshot's totals", () => {
  const frames = run(8000, (t) => ({ kneeFlex: wave(t % 2000, 0, t < 4000 ? 90 : 40, 2000) }));
  const { tr } = feed("squat", frames);
  const s = tr.snapshot();
  assert.ok(s.reps.full >= 1 && s.reps.full === s.reps.total, `full ${s.reps.full} of ${s.reps.total}: under half the range is ignored, not recorded`);
});

// Shrug: shoulders lift and hold for 1.1 s per cycle, after 2 s at rest.
function shrugFrames(hipY: number, hipShiftX: number) {
  const lift = (t: number) => {
    if (t < 2000) return 0;
    const u = (t - 2000) % 2500;
    return u < 400 ? (u / 400) * 0.08 : u < 1500 ? 0.08 : u < 1900 ? ((1900 - u) / 400) * 0.08 : 0;
  };
  return run(2000 + 2500 * 3, () => ({})).map((f) => {
    const image = f.image.map((p) => ({ ...p }));
    for (const i of [LM.leftShoulder, LM.rightShoulder]) image[i]!.y -= lift(f.t);
    for (const i of [LM.leftHip, LM.rightHip]) {
      image[i]!.y = hipY;
      image[i]!.x += hipShiftX;
    }
    return { ...f, image };
  });
}

test("a rep with a form fault still counts and carries the correction (head's rule, 17 Dec 2026)", () => {
  // Hips in view and clearly to one side: every rep leans. "If it's done, it's done": the reps count.
  const { events, result } = feed("shoulder-shrug", shrugFrames(0.55, 0.2));
  assert.ok(result.reps.length >= 2, `reps ${result.reps.length}`);
  assert.equal(result.reps.filter((r) => r.full).length, result.reps.length, "every rep counts");
  assert.ok(result.reps.every((r) => r.faults.includes("trunk-side-lean")), "the correction is kept on the rep");
  assert.ok(result.reps.every((r) => r.quality < 100), "the report still shows the form was not perfect");
  assert.ok(events.some((e) => e.type === "rep" && e.rep.faults.includes("trunk-side-lean")), "the counted rep names the correction");
  assert.ok(!events.some((e) => e.type === "partial"), "nothing asks for the rep again");
});

test("a form rule is skipped when the body points it needs are off-screen (close-up shrug)", () => {
  // Phone close to the face: hips below the picture. Their guessed positions must not give a lean fault.
  const { events, result } = feed("shoulder-shrug", shrugFrames(1.1, 0.2));
  assert.ok(!events.some((e) => e.type === "fault" && e.fault.id === "trunk-side-lean"), "no lean fault from hidden hips");
  assert.ok(result.reps.filter((r) => r.full).length >= 2, `full ${result.reps.filter((r) => r.full).length}`);
});

test("FA1: a form check whose body points are off-screen is recorded as not assessed, not as passed", () => {
  const close = feed("shoulder-shrug", shrugFrames(1.1, 0.2)).result.reps;
  assert.ok(close.length >= 2 && close.every((r) => r.unassessed?.includes("trunk-side-lean")), JSON.stringify(close.map((r) => r.unassessed)));
  const normal = feed("shoulder-shrug", shrugFrames(0.55, 0)).result.reps;
  assert.ok(normal.length >= 2 && normal.every((r) => (r.unassessed ?? []).length === 0), JSON.stringify(normal.map((r) => r.unassessed)));
});

test("every form rule lists the body points it needs", () => {
  for (const e of EXERCISES) for (const f of e.faults) assert.ok(f.uses || f.measure, `${e.id}: ${f.id} has no uses`);
});

// Shrug with a sideways lean only between `from` and `to` ms of each 2.5 s cycle (0 = start of the lift).
function shrugWobble(from: number, to: number) {
  const base = shrugFrames(0.55, 0);
  const lean = shrugFrames(0.55, 0.2);
  return base.map((f, i) => {
    const u = (f.t - 2000) % 2500;
    return f.t >= 2000 && u >= from && u < to ? lean[i]! : f;
  });
}

test("persistence gate: a 300 ms wobble at the top doesn't fail the rep", () => {
  const { result } = feed("shoulder-shrug", shrugWobble(600, 900));
  assert.ok(result.reps.length >= 2, `reps ${result.reps.length}`);
  assert.ok(result.reps.every((r) => r.full && r.faults.length === 0), `faults ${JSON.stringify(result.reps.map((r) => r.faults))}`);
});

test("judged at the peak: a fault held at the top of the movement is noted on the rep, which still counts", () => {
  const { result } = feed("shoulder-shrug", shrugWobble(500, 1400));
  assert.ok(result.reps.length >= 2, `reps ${result.reps.length}`);
  assert.ok(result.reps.every((r) => r.full && r.faults.includes("trunk-side-lean")));
});

test("judged at the peak: a short lean on the way down, after the top, is not even noted", () => {
  const { result } = feed("shoulder-shrug", shrugWobble(1450, 1950));
  assert.ok(result.reps.length >= 2, `reps ${result.reps.length}`);
  assert.ok(result.reps.every((r) => r.full && r.faults.length === 0), `faults ${JSON.stringify(result.reps.map((r) => r.faults))}`);
});

/* ---------------- 4 Dec 2026: head-to-hips framing for upper-body exercises ---------------- */

test("framing: upper-body exercises need head to hips; leg exercises need the whole body", async () => {
  const { framingFor } = await import("../src/tracker.ts");
  assert.equal(framingFor(getExercise("shoulder-abduction")!), "upper");
  assert.equal(framingFor(getExercise("squat")!), "full");
});

test("framing: with head-to-hips framing, feet out of the picture still count; full framing waits", () => {
  // Knees and feet below the bottom of the picture (phone close to the person).
  const frames = run(8000, (t) => ({ abdL: wave(t, 20, 160, 2000), abdR: 15 })).map((f) => ({
    ...f,
    image: f.image.map((p, i) => (i >= 25 ? { ...p, y: 1.25 } : p)),
  }));
  const upper = feed("shoulder-abduction", frames, { placement: true, framing: "upper" });
  assert.ok(upper.events.some((e) => e.type === "placement" && e.ok), "placed with head to hips in view");
  assert.ok(upper.result.reps.filter((r) => r.full).length >= 2, "reps counted");
  const full = feed("shoulder-abduction", frames, { placement: true, framing: "full" });
  assert.ok(!full.events.some((e) => e.type === "placement" && e.ok), "full framing never places without the feet");
});

test("the rep rule: from half of the range it counts, a rep short of the whole range is marked, under half is ignored (18 Dec 2026)", () => {
  const at = (flex: number) => feed("squat", run(8000, (t) => ({ kneeFlex: wave(t % 2000, 0, flex, 2000) })));
  const ignored = at(40);
  assert.equal(ignored.result.reps.length, 0, "under half of the range: nothing recorded");
  assert.ok(!ignored.events.some((e) => e.type === "partial" || e.type === "rep"), "and no message");
  const near = at(52);
  assert.ok(near.result.reps.length >= 2 && near.result.reps.every((r) => r.full && r.shortOfRange), "about half: counted, marked short of the range");
  assert.ok(!near.events.some((e) => e.type === "partial"));
  const all = at(90);
  assert.ok(all.result.reps.length >= 2 && all.result.reps.every((r) => r.full && !r.shortOfRange), "the whole range: counted, not marked");
});
