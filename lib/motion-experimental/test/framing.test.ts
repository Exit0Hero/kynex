/** Fix 2.2 framing (CAMERA_ROADMAP.md G1-G9 at unit level). Synthetic poses: nose y 0.24, shoulders 0.34, ankles 0.93. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { getExercise } from "../src/exercises/index.ts";
import { PoseSmoother } from "../src/filters.ts";
import { countingPoints, formPoints, framingIssue, framingText, PRESENCE_MIN } from "../src/framing.ts";
import { LM } from "../src/landmarks.ts";
import { ExerciseTracker, inBox, type TrackerEvent } from "../src/tracker.ts";
import type { PoseFrame } from "../src/types.ts";
import { makeFrame, run, wave } from "./synthetic.ts";

const squat = getExercise("squat")!;
const move = (f: PoseFrame, dx: number, dy: number): PoseFrame => ({ ...f, image: f.image.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy })) });
const absent = (f: PoseFrame, ids: number[]): PoseFrame => ({ ...f, image: f.image.map((p, i) => (ids.includes(i) ? { ...p, presence: 0.02 } : { ...p, presence: 0.99 })) });
const LEGS = [LM.leftKnee, LM.rightKnee, LM.leftAnkle, LM.rightAnkle];

function feed(id: string, frames: PoseFrame[]) {
  const def = getExercise(id)!;
  const tr = new ExerciseTracker(def, { placement: true, framing: id === "squat" ? "full" : "upper" });
  const events: (TrackerEvent & { at: number })[] = [];
  for (const f of frames) for (const e of tr.update(f)) events.push({ ...e, at: f.t });
  return { tr, events, result: tr.finish() };
}
const placements = (ev: { type: string; at: number; ok?: boolean }[]) => ev.filter((e) => e.type === "placement").map((e) => [e.ok, e.at] as const);
const squats = (ms: number, fps = 30) => run(ms, (t) => ({ kneeFlex: wave(t % 2000, 0, 90, 2000) }), fps);

/* ------------------------------ G1: exercise-specific framing ------------------------------ */

test("G1: squat counts with the head cut off at the top (P2-F1 geometry); the old box never placed", () => {
  const frames = squats(10000).map((f) => move(f, 0, -0.27)); // nose -0.03, shoulders 0.07, ankles 0.66
  assert.equal(inBox(frames[0]!, "standing", 0, "full"), false, "pre-2.2 box test fails on this geometry");
  const { result, events } = feed("squat", frames);
  assert.deepEqual(placements(events).map(([ok]) => ok), [true]);
  assert.ok(result.reps.filter((r) => r.full).length >= 3, `reps ${result.reps.length}`);
});

test("G1: counting landmarks per exercise; the head is never one; form-only landmarks are kept apart", () => {
  const sq = countingPoints(squat, "full");
  assert.ok(!sq.includes(LM.nose));
  assert.deepEqual([...sq].sort((a, b) => a - b), [11, 12, 23, 24, 25, 26, 27, 28]);
  const abd = getExercise("shoulder-abduction")!;
  assert.deepEqual([...countingPoints(abd, "upper")].sort((a, b) => a - b), [11, 12, 23, 24]);
  for (const def of [squat, abd]) {
    const c = countingPoints(def, def.id === "squat" ? "full" : "upper");
    assert.ok(formPoints(def, c).every((i) => !c.includes(i)));
  }
});

/* ------------------------------ G5: classification ------------------------------ */

test("G5: each framing state is classified, with the edge it is out at", () => {
  const f = makeFrame(0);
  const pts = countingPoints(squat, "full");
  const at = (g: PoseFrame) => framingIssue(g, pts, "standing", "front");
  assert.equal(at(f), null, "in place");
  assert.equal(at(move(f, 0, -0.27)), null, "head cut only: in place for a squat");
  assert.deepEqual(at(move(f, 0, 0.2))?.edges, ["bottom"], "feet below the picture");
  assert.deepEqual(at(move(f, 0, -0.42))?.edges, ["top"], "shoulders above the picture");
  assert.deepEqual(at(move(f, -0.55, 0))?.edges, ["left"]);
  assert.deepEqual(at(move(f, 0.55, 0))?.edges, ["right"]);
  const close: PoseFrame = { ...f, image: f.image.map((p) => ({ ...p, y: 0.5 + (p.y - 0.5) * 3.5 })) };
  assert.deepEqual(at(close)?.edges, ["top", "bottom"], "too close");
  const side = framingIssue(absent(f, LEGS), pts, "standing", "side");
  assert.deepEqual(side?.edges, ["bottom"], "legs inside the picture but scored absent (side-on crop)");
  assert.deepEqual([...side!.missing].sort(), [...LEGS].sort());
  assert.equal(framingIssue(absent(f, []), pts, "standing", "side"), null, "presence 0.99 everywhere: in place");
  assert.ok(PRESENCE_MIN === 0.5);
});

test("G5/G9: resuming is never stricter than staying (no lock-out just over the edge)", () => {
  // In place, then off to the side for 3 s, then back with the shoulders 0.02 above the box top (inside the slack).
  const frames = squats(16000).map((f) => (f.t >= 5000 && f.t < 8000 ? move(f, 0.7, 0) : f.t >= 8000 ? move(f, 0, -0.34) : f));
  const { events } = feed("squat", frames);
  const p = placements(events);
  assert.deepEqual(p.map(([ok]) => ok), [true, false, true], JSON.stringify(p));
  assert.ok(p[2]![1] - 8000 <= 1500, `resumed ${p[2]![1] - 8000} ms after returning`);
});

/* ------------------------------ G2/G6: crop and occlusion ------------------------------ */

test("G2: side-on legs scored absent pause counting within 1 s; restored, it resumes within 1.5 s", () => {
  const frames = squats(16000).map((f) => (f.t >= 6000 && f.t < 10000 ? absent(f, LEGS) : absent(f, [])));
  const { events, result } = feed("squat", frames);
  const p = placements(events);
  assert.deepEqual(p.map(([ok]) => ok), [true, false, true], JSON.stringify(p));
  assert.ok(p[1]![1] - 6000 <= 1000, `warned after ${p[1]![1] - 6000} ms`);
  assert.ok(p[2]![1] - 10000 <= 1500, `resumed after ${p[2]![1] - 10000} ms`);
  const pause = events.find((e) => e.type === "placement" && !e.ok) as { issue?: { edges: string[] } };
  assert.deepEqual(pause.issue?.edges, ["bottom"]);
  assert.ok(result.reps.every((r) => r.endMs < 6000 || r.startMs >= 10000), "no rep while cropped");
});

test("G6: a dropout shorter than 0.6 s does not pause; a longer absence does and recovers", () => {
  const short = squats(10000).map((f) => (f.t >= 5000 && f.t < 5400 ? absent(f, LEGS) : absent(f, [])));
  assert.deepEqual(placements(feed("squat", short).events).map(([ok]) => ok), [true]);
  const long = squats(14000).map((f) => (f.t >= 5000 && f.t < 8000 ? absent(f, LEGS) : absent(f, [])));
  assert.deepEqual(placements(feed("squat", long).events).map(([ok]) => ok), [true, false, true]);
});

/* ------------------------------ G8: frame rate ------------------------------ */

test("G8: pause and resume times match within 0.2 s at 15 and 30 fps", () => {
  const scenario = (fps: number) =>
    placements(feed("squat", squats(16000, fps).map((f) => (f.t >= 6000 && f.t < 10000 ? move(f, 0, 0.2) : f))).events);
  const a = scenario(15);
  const b = scenario(30);
  assert.deepEqual(a.map(([ok]) => ok), [true, false, true]);
  assert.deepEqual(b.map(([ok]) => ok), [true, false, true]);
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(a[i]![1] - b[i]![1]) <= 200, `${a[i]![1]} vs ${b[i]![1]}`);
});

/* ------------------------------ G7: guidance ------------------------------ */

test("G7: guidance names the part and the way to move, in English and Hindi", () => {
  const pts = countingPoints(squat, "full");
  const f = makeFrame(0);
  const text = (g: PoseFrame, view: "front" | "side" = "front") => framingText(framingIssue(g, pts, "standing", view)!);
  const feet = text(move(f, 0, 0.2));
  assert.match(feet.en, /feet/);
  assert.match(feet.en, /Step back, or put the phone a little lower/);
  assert.match(text(move(f, 0, -0.42)).en, /cut off at the top.*higher/);
  // Image left is the person's right when facing the camera.
  assert.match(text(move(f, -0.55, 0)).en, /to your left/);
  assert.match(text(move(f, 0.55, 0)).en, /to your right/);
  assert.match(text(move(f, -0.55, 0), "side").en, /middle of the box/);
  const close: PoseFrame = { ...f, image: f.image.map((p) => ({ ...p, y: 0.5 + (p.y - 0.5) * 3.5 })) };
  assert.match(text(close).en, /too close/);
  for (const g of [move(f, 0, 0.2), move(f, 0, -0.42), move(f, -0.55, 0), close]) {
    const t = text(g);
    assert.ok(t.hi.length > 10 && /[ऀ-ॿ]/.test(t.hi), "Hindi text");
    assert.ok(!/box: counting is paused|Step back into the box/.test(t.en), "not the generic line");
  }
});

test("G7: while waiting, guidance is repeated only when what is out changes, after it lasts a second", () => {
  // Starts with the feet out for 4 s, then the person drifts off to the right for 4 s.
  const frames = squats(8000).map((f) => (f.t < 4000 ? move(f, 0, 0.2) : move(f, 0.55, 0)));
  const fr = feed("squat", frames).events.filter((e) => e.type === "framing") as unknown as { at: number; issue: { edges: string[] } }[];
  assert.deepEqual(fr.map((e) => e.issue.edges.join()), ["bottom", "right"]);
  assert.ok(fr[0]!.at >= 1000 && fr[1]!.at - 4000 >= 1000);
});

/* ------------------------------ 2.2 attempt 2: presence survives smoothing ------------------------------ */

test("G2: presence reaches framing through the PoseSmoother (side-on crop is seen on smoothed frames)", () => {
  const sm = new PoseSmoother();
  const raw = squats(16000).map((f) => (f.t >= 6000 && f.t < 10000 ? absent(f, LEGS) : absent(f, [])));
  const smoothed = raw.map((f) => sm.apply(f));
  assert.equal(smoothed[200]!.image[LM.leftAnkle]!.presence, 0.02);
  const p = placements(feed("squat", smoothed).events);
  assert.deepEqual(p.map(([ok]) => ok), [true, false, true], JSON.stringify(p));
  assert.ok(p[1]![1] - 6000 <= 1000, `warned after ${p[1]![1] - 6000} ms`);
});

/* ------------------------------ D-FB-2: exercise-specific wording ------------------------------ */

test("D-FB-2: set-up wording names the counting landmarks, not the whole body, for upright exercises", async () => {
  const { framingLabel, framingInstruction } = await import("../src/framing.ts");
  assert.equal(framingLabel(squat, "full").en, "Shoulders to feet in the box");
  assert.equal(framingLabel(getExercise("shoulder-abduction")!, "upper").en, "Shoulders and hips in the box");
  for (const id of ["squat", "shoulder-abduction", "shoulder-flexion"]) {
    const def = getExercise(id)!;
    const f = id === "squat" ? "full" : "upper";
    assert.doesNotMatch(framingLabel(def, f).en + framingInstruction(def, f).en, /whole body|head to|fully inside/i, id);
    assert.ok(/[ऀ-ॿ]/.test(framingLabel(def, f).hi) && /[ऀ-ॿ]/.test(framingInstruction(def, f).hi), `${id} Hindi`);
  }
  const bridge = getExercise("glute-bridge")!;
  assert.equal(framingLabel(bridge, "full").en, "Whole body in the box", "floor exercises keep head to feet");
});

test("physical frame edges cannot be widened by placement slack", () => {
  const f=makeFrame(0), pts=countingPoints(squat,"full");
  const cropped={...f,image:f.image.map((p,i)=>i===LM.leftAnkle?{...p,y:1.01,presence:.99}:p)};
  assert.deepEqual(framingIssue(cropped,pts,"standing","front")?.edges,["bottom"]);
  const invalid={...f,image:f.image.map((p,i)=>i===LM.leftAnkle?{...p,y:NaN}:p)};
  assert.ok(framingIssue(invalid,pts,"standing","front")?.missing.includes(LM.leftAnkle));
});
