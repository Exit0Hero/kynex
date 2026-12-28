/**
 * In the right place (28 Dec 2026): the app works out by itself that the person is properly in the picture, with no
 * distance in metres. One signal (snapshot.place.ok, the "placement" event) and, when it is not right, one reason.
 * SIMULATED: made-up bodies; these test the logic, not real cameras or rooms.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { getExercise } from "../src/exercises/index.ts";
import { placeText, type PlaceReason } from "../src/framing.ts";
import { VoiceCoach } from "../src/coach.ts";
import { ExerciseTracker, framingFor, type TrackerEvent } from "../src/tracker.ts";
import type { PoseFrame } from "../src/types.ts";
import { makeFrame, run } from "./synthetic.ts";

type Shape = (f: PoseFrame) => PoseFrame;
/** Nearer or further: the body grows or shrinks about the middle of the picture. */
const scale = (k: number): Shape => (f) => ({ ...f, image: f.image.map((p) => ({ ...p, x: 0.5 + (p.x - 0.5) * k, y: 0.63 + (p.y - 0.63) * k })) });
const shift = (dx: number, dy: number): Shape => (f) => ({ ...f, image: f.image.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy })) });
/** Lying along the floor: the standing body turned a quarter turn in the picture. */
const lying: Shape = (f) => ({
  ...f,
  image: f.image.map((p) => ({ ...p, x: 0.5 + (p.y - 0.63), y: 0.6 + (p.x - 0.5) })),
  world: f.world.map((p) => ({ ...p, x: p.y, y: p.x })),
});
function watch(id: string, frames: PoseFrame[]) {
  const def = getExercise(id)!;
  const tr = new ExerciseTracker(def, { placement: true, framing: framingFor(def) });
  const events: (TrackerEvent & { at: number })[] = [];
  const reasons = new Set<PlaceReason>();
  let placedAt: number | null = null;
  for (const f of frames) {
    for (const e of tr.update(f)) events.push({ ...e, at: f.t });
    const s = tr.snapshot();
    if (s.place?.reason) reasons.add(s.place.reason);
    if (s.place?.ok && placedAt === null) placedAt = f.t;
  }
  return { tr, events, reasons: [...reasons], placedAt, snap: tr.snapshot() };
}
const still = (ms: number, turn = 0, shape: Shape = (f) => f) => run(ms, () => ({ turn })).map(shape);

test("standing still in the picture: in place after about a second, with no reason shown", () => {
  const { placedAt, reasons, snap, events } = watch("squat", still(3000));
  assert.ok(placedAt !== null && placedAt >= 900 && placedAt <= 1300, `in place at ${placedAt} ms`);
  assert.deepEqual(reasons, []);
  assert.deepEqual(snap.place, { ok: true, reason: null, parts: [] });
  assert.equal(events.filter((e) => e.type === "placement" && e.ok).length, 1);
});

test("a tall person near the phone (head out at the top) and a short person further back are both in place", () => {
  assert.ok(watch("squat", still(3000, 0, scale(1.12))).placedAt !== null, "tall and near: the head is not needed");
  assert.ok(watch("squat", still(3000, 0, scale(0.6))).placedAt !== null, "short or further back");
});

test("too far: never in place, and the one reason is to come closer", () => {
  const { placedAt, reasons, events } = watch("squat", still(4000, 0, scale(0.3)));
  assert.equal(placedAt, null);
  assert.deepEqual(reasons, ["too-far"]);
  assert.deepEqual(events.filter((e) => e.type === "place-reason").map((e) => (e as { reason: string }).reason), ["too-far"]);
});

test("too close: the body runs out at the top and the bottom, and the reason is to step back", () => {
  const { placedAt, reasons, snap } = watch("squat", still(4000, 0, scale(2.4)));
  assert.equal(placedAt, null);
  assert.deepEqual(reasons, ["too-close"]);
  assert.ok(snap.place!.parts.length > 0);
  assert.match(placeText("too-close", snap.framing ?? null).en, /a little close/);
});

test("feet cut off at the bottom, or half out at the side: the reason names what helps", () => {
  const feet = watch("squat", still(4000, 0, shift(0, 0.2)));
  assert.deepEqual(feet.reasons, ["not-in-view"]);
  assert.match(placeText("not-in-view", feet.snap.framing ?? null).en, /feet.*phone a little lower/);
  const half = watch("squat", still(4000, 0, shift(0.45, 0)));
  assert.equal(half.placedAt, null);
  assert.deepEqual(half.reasons, ["not-in-view"]);
  assert.match(placeText("not-in-view", half.snap.framing ?? null).en, /to your (left|right)/);
});

test("the right way round: a side-on exercise asks to turn sideways, a facing one to face the camera", () => {
  const front = watch("sit-to-stand", still(4000, 0));
  assert.equal(front.placedAt, null);
  assert.deepEqual(front.reasons, ["turn-side"]);
  assert.ok(watch("sit-to-stand", still(3000, 90)).placedAt !== null, "side-on: in place");
  const side = watch("squat", still(4000, 90));
  assert.equal(side.placedAt, null);
  assert.deepEqual(side.reasons, ["face-camera"]);
});

test("sitting for a neck exercise: only the shoulders are needed, and it can still be too far", () => {
  // Hips and legs below the bottom of the picture (a chair close to a table-top phone).
  assert.ok(watch("neck-rotation", still(3000, 0, (f) => shift(0, 0.35)(scale(1.3)(f)))).placedAt !== null);
  assert.deepEqual(watch("neck-rotation", still(4000, 0, scale(0.25))).reasons, ["too-far"]);
});

test("lying for a floor exercise: in place lying side-on; standing up is 'get into position'", () => {
  assert.ok(watch("glute-bridge", still(3000, 90, lying)).placedAt !== null, "lying, side-on");
  const standing = watch("glute-bridge", still(4000, 90));
  assert.equal(standing.placedAt, null);
  assert.deepEqual(standing.reasons, ["get-in-position"]);
});

test("someone walking in is not in place until they have stopped for a moment", () => {
  // Fully in view the whole time: walks across the picture for 3 s, then stands still.
  const frames = run(6000, () => ({})).map((f) => shift(f.t < 3000 ? -0.3 + (0.3 * f.t) / 3000 : 0, 0)(f));
  const { placedAt, reasons } = watch("squat", frames);
  assert.ok(reasons.includes("hold-still"), `reasons: ${reasons.join(",")}`);
  assert.ok(placedAt !== null && placedAt >= 3000 && placedAt <= 4500, `in place at ${placedAt} ms, after stopping`);
});

test("starting to squat on the spot does not stop the green: up and down is not walking", () => {
  const { placedAt } = watch("squat", run(4000, (t) => ({ kneeFlex: 45 - 45 * Math.cos((t / 2000) * 2 * Math.PI) })));
  assert.ok(placedAt !== null && placedAt <= 1300);
});

test("once in place the green does not flicker: a step back or a small drift keeps it", () => {
  // In place, then the body is a little small for 2 s (as if a step back), then drifts a little.
  const frames = run(8000, () => ({})).map((f) => (f.t > 2500 && f.t < 4500 ? scale(0.4)(f) : f.t >= 4500 ? shift(0.03 * Math.sin(f.t / 300), 0)(f) : f));
  const { events } = watch("squat", frames);
  assert.deepEqual(events.filter((e) => e.type === "placement").map((e) => (e as { ok: boolean }).ok), [true]);
});

test("no reason ever speaks of metres, and each has Hindi", () => {
  for (const r of ["too-close", "not-in-view", "too-far", "turn-side", "face-camera", "get-in-position", "hold-still"] as const) {
    const line = placeText(r, null);
    assert.doesNotMatch(line.en + line.hi, /metre|meter|मीटर|\d\s?m\b/i, r);
    assert.ok(/[ऀ-ॿ]/.test(line.hi), r);
  }
});

test("the coach says the reason (a line not recorded yet is not chosen)", async () => {
  const { AWAITING_CLIPS } = await import("../src/coach.ts");
  const c = new VoiceCoach();
  c.hear([{ type: "place-reason", reason: "turn-side" }], 0, () => 0);
  assert.equal(c.take(0, false)?.text.en, "Could you turn a little sideways to the camera?");
  const far = new VoiceCoach();
  far.hear([{ type: "place-reason", reason: "too-far" }], 0, () => 0);
  const line = placeText("too-far", null).en;
  assert.equal(far.take(0, false)?.text.en, AWAITING_CLIPS.has(line) ? undefined : line);
});
