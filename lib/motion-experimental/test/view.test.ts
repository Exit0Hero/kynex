import assert from "node:assert/strict";
import { test } from "node:test";
import { ViewTracker, viewOf, viewSupports, frameReliability, VIEW_HOLD_MS } from "../src/view.ts";
import { makeFrame } from "./synthetic.ts";
import type { PoseFrame } from "../src/types.ts";

test("view classes across the body turn, with confidence highest away from boundaries", () => {
  const at = (turn: number) => viewOf(makeFrame(0, { turn }));
  assert.equal(at(0).raw, "front");
  assert.equal(at(45).raw, "diagonal");
  assert.equal(at(85).raw, "side");
  assert.ok(at(0).confidence > at(27).confidence, "near the 30 deg boundary: lower confidence");
});

test("rear: torso seen, face not seen", () => {
  const f = makeFrame(0, {});
  const back: PoseFrame = { ...f, image: f.image.map((p, i) => (i <= 10 ? { ...p, visibility: 0.05 } : p)) };
  assert.equal(viewOf(back).raw, "rear");
});

test("mirrored source suspected when left/right order says rear but the face is clearly seen", () => {
  const f = makeFrame(0, {});
  const mirror: PoseFrame = { ...f, image: f.image.map((p) => ({ ...p, x: 1 - p.x })) };
  assert.equal(viewOf(f).mirroredSuspected, false);
  assert.equal(viewOf(mirror).mirroredSuspected, true);
});

test("camera roll estimated from the torso axis", () => {
  const f = makeFrame(0, {});
  const a = (20 * Math.PI) / 180, cx = 0.5, cy = 0.5;
  const rolled: PoseFrame = { ...f, image: f.image.map((p) => ({ ...p, x: cx + (p.x - cx) * Math.cos(a) - (p.y - cy) * Math.sin(a), y: cy + (p.x - cx) * Math.sin(a) + (p.y - cy) * Math.cos(a) })) };
  assert.ok(Math.abs(viewOf(f).rollDeg!) < 2);
  assert.ok(Math.abs(Math.abs(viewOf(rolled).rollDeg!) - 20) < 2, String(viewOf(rolled).rollDeg));
});

test("hysteresis: flicker around a boundary does not change the committed view; a sustained change does after VIEW_HOLD_MS", () => {
  const v = new ViewTracker();
  let t = 0;
  for (; t < 2000; t += 33) v.update(makeFrame(t, { turn: (Math.floor(t / 33) % 2) ? 26 : 34 }));
  assert.equal(v.changes, 0);
  let last = v.update(makeFrame(t, { turn: 80 }));
  assert.equal(last.view, "changing");
  for (t += 33; t < 2000 + VIEW_HOLD_MS + 100; t += 33) last = v.update(makeFrame(t, { turn: 80 }));
  assert.equal(last.view, "side");
  assert.equal(v.changes, 1);
});

test("measurement suppressed (not substituted) when the required view is unavailable", () => {
  const side = new ViewTracker().update(makeFrame(0, { turn: 85 }));
  const front = new ViewTracker().update(makeFrame(0, {}));
  assert.equal(viewSupports("side", side).supported, true);
  assert.equal(viewSupports("side", front).supported, false);
  assert.match(viewSupports("side", front).reason!, /needs side view/);
  const r = frameReliability(makeFrame(0, {}), [23, 25, 27], front, "side", { verdicts: new Map([[25, "confirmed"], [27, "disputed"]]) });
  assert.equal(r.measurementAvailable, false);
  assert.equal(r.agreement, "mixed", "agreement reported as agreement, not as a confidence score");
  assert.ok(r.reasons.some((x) => /needs side view/.test(x)));
});
