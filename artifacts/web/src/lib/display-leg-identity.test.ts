import { test } from "node:test";
import assert from "node:assert/strict";
import { LegIdentity, MAX_EXCHANGE_MS } from "./display-leg-identity.ts";
import type { PoseFrame } from "@kynex/motion-experimental";
import { makeFrame } from "../../../../lib/motion-experimental/test/synthetic.ts";

const LEGS: [number, number][] = [[25, 26], [27, 28], [29, 30], [31, 32]];
const W = 960, H = 1280;
/** Side-on lunge-like pose with the legs clearly apart (the far leg moved back). */
function sideApart(t: number): PoseFrame {
  const f = { ...makeFrame(t, { turn: 90, kneeFlex: 30 }), aspect: W / H };
  for (const j of [26, 28, 30, 32]) f.image[j] = { ...f.image[j]!, x: f.image[j]!.x + 0.12 };
  return f;
}
const exchange = (f: PoseFrame): PoseFrame => {
  const g = structuredClone(f);
  for (const [l, r] of LEGS) { const x = g.image[l]!; g.image[l] = g.image[r]!; g.image[r] = x; }
  return g;
};
const near = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot((a.x - b.x) * W, (a.y - b.y) * H) < 1;

test("a sudden exchange of the model's leg labels is undone, and undone again when the model flips back", () => {
  const li = new LegIdentity();
  for (let t = 0; t < 600; t += 70) li.apply(sideApart(t));
  const out = li.apply(exchange(sideApart(630)));
  assert.ok(li.exchanged);
  assert.ok(near(out.image[25]!, sideApart(630).image[25]!));
  assert.equal(li.drawnJoint(25), 26);
  li.apply(exchange(sideApart(700)));
  assert.ok(li.exchanged, "the model stays flipped: the drawing keeps correcting");
  const back = li.apply(sideApart(770));
  assert.ok(!li.exchanged, "the model flips back: so does the drawing");
  assert.ok(near(back.image[25]!, sideApart(770).image[25]!));
});

test("the flaw of attempt 2 cannot recur: steady model labels are never exchanged", () => {
  const li = new LegIdentity();
  for (let t = 0; t < 5000; t += 70) { const f = sideApart(t); assert.deepEqual(li.apply(f), f); }
  assert.equal(li.stats.jumps, 0);
});

test("withheld rather than invented: low confidence or overlapping legs use the model's labels", () => {
  const li = new LegIdentity();
  for (let t = 0; t < 600; t += 70) li.apply(sideApart(t));
  li.apply(exchange(sideApart(630)));
  assert.ok(li.exchanged);
  const dim = exchange(sideApart(700));
  dim.image[27] = { ...dim.image[27]!, visibility: 0.2 };
  assert.deepEqual(li.apply(dim), dim);
  assert.ok(!li.exchanged);
  const li2 = new LegIdentity();
  for (let t = 0; t < 600; t += 70) li2.apply(sideApart(t));
  li2.apply(exchange(sideApart(630)));
  const together = { ...makeFrame(700, { turn: 90 }), aspect: W / H };
  assert.deepEqual(li2.apply(together), together);
  assert.ok(!li2.exchanged);
});

test("front view: an exchange that would join each knee to the other hip is refused", () => {
  const li = new LegIdentity();
  const front = (t: number) => ({ ...makeFrame(t, { kneeFlex: 30 }), aspect: W / H });
  // The model starts with crossed labels and then corrects itself: following that jump would cross the drawing.
  for (let t = 0; t < 600; t += 70) li.apply(exchange(front(t)));
  const f = front(630);
  assert.deepEqual(li.apply(f), f, "the model's own (anatomical) labels are kept");
  assert.ok(!li.exchanged);
  assert.ok(li.stats.anchored >= 1);
});

test("no exchange outlives MAX_EXCHANGE_MS without fresh evidence; gaps start afresh", () => {
  const li = new LegIdentity();
  for (let t = 0; t < 600; t += 70) li.apply(sideApart(t));
  let t = 630;
  li.apply(exchange(sideApart(t)));
  for (; t < 630 + MAX_EXCHANGE_MS + 200; t += 70) li.apply(exchange(sideApart(t)));
  assert.ok(!li.exchanged);
  const li2 = new LegIdentity();
  for (let u = 0; u < 600; u += 70) li2.apply(sideApart(u));
  li2.apply(exchange(sideApart(630)));
  li2.apply(sideApart(1500));
  assert.ok(!li2.exchanged);
});

test("the input frame is never changed", () => {
  const li = new LegIdentity();
  for (let t = 0; t < 600; t += 70) li.apply(sideApart(t));
  const f = exchange(sideApart(630));
  const before = structuredClone(f);
  li.apply(f);
  assert.deepEqual(f, before);
});
