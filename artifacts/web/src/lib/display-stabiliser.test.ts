import { test } from "node:test";
import assert from "node:assert/strict";
import { DisplayStabiliser } from "./display-stabiliser.ts";
import type { PoseFrame } from "@kynex/motion-experimental";
import { makeFrame } from "../../../../lib/motion-experimental/test/synthetic.ts";

const W = 960, H = 1280;
function frame(t: number, kneeFlex = 0): PoseFrame {
  return { ...makeFrame(t, { turn: 90, kneeFlex }), aspect: W / H };
}
const px = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot((a.x - b.x) * W, (a.y - b.y) * H);

test("a one-frame spike on a knee is held near its track and the point returns at once", () => {
  const st = new DisplayStabiliser();
  for (let t = 0; t < 600; t += 70) st.apply(frame(t));
  const clean = frame(630);
  const spiked = structuredClone(clean);
  spiked.image[25] = { ...spiked.image[25]!, x: spiked.image[25]!.x + 0.2 };
  const out = st.apply(spiked);
  assert.ok(px(out.image[25]!, clean.image[25]!) < 10, "spike not drawn");
  assert.ok(px(st.apply(frame(700)).image[25]!, frame(700).image[25]!) < 5);
});

test("a position that persists is accepted after one frame, never hidden longer", () => {
  const st = new DisplayStabiliser({ stretch: false });
  for (let t = 0; t < 600; t += 70) st.apply(frame(t));
  const moved = (t: number) => { const f = frame(t); f.image[27] = { ...f.image[27]!, x: f.image[27]!.x + 0.15 }; return f; };
  st.apply(moved(630));
  const second = st.apply(moved(700));
  assert.ok(px(second.image[27]!, moved(700).image[27]!) < 2);
});

test("a left/right leg label exchange is undone in the drawing and red joints follow it", () => {
  const st = new DisplayStabiliser();
  for (let t = 0; t < 600; t += 70) st.apply(frame(t, 40));
  const clean = frame(630, 40);
  const swapped = structuredClone(clean);
  for (const [l, r] of [[25, 26], [27, 28], [29, 30], [31, 32]] as const) { const x = swapped.image[l]!; swapped.image[l] = swapped.image[r]!; swapped.image[r] = x; }
  // Side-on, the legs overlap; make the exchange visible by separating them.
  const sep = (f: PoseFrame) => { for (const j of [26, 28, 30, 32]) f.image[j] = { ...f.image[j]!, x: f.image[j]!.x + 0.12 }; return f; };
  const st2 = new DisplayStabiliser();
  for (let t = 0; t < 600; t += 70) st2.apply(sep(frame(t, 40)));
  const ref = sep(frame(630, 40));
  const ex = structuredClone(ref);
  for (const [l, r] of [[25, 26], [27, 28], [29, 30], [31, 32]] as const) { const x = ex.image[l]!; ex.image[l] = ex.image[r]!; ex.image[r] = x; }
  const out = st2.apply(ex);
  assert.ok(px(out.image[25]!, ref.image[25]!) < 5 && px(out.image[28]!, ref.image[28]!) < 5, "labels restored");
  assert.equal(st2.drawnJoint(25), 26);
  assert.equal(st2.drawnJoint(11), 11);
  assert.ok(swapped);
});

test("the input frame is never changed and hidden joints pass through untouched", () => {
  const st = new DisplayStabiliser();
  const f = frame(0);
  f.image[15] = { ...f.image[15]!, visibility: 0.1 };
  const before = structuredClone(f);
  const out = st.apply(f);
  assert.deepEqual(f, before);
  assert.deepEqual(out.image[15], f.image[15]);
});

test("a gap of more than half a second starts afresh (no hold across a pose loss)", () => {
  const st = new DisplayStabiliser();
  for (let t = 0; t < 600; t += 70) st.apply(frame(t));
  const far = frame(1400);
  far.image[25] = { ...far.image[25]!, x: far.image[25]!.x + 0.2 };
  assert.ok(px(st.apply(far).image[25]!, far.image[25]!) < 1);
});

test("whole-body movement in one frame is drawn at once, not held", () => {
  const st = new DisplayStabiliser();
  for (let t = 0; t < 600; t += 70) st.apply(frame(t));
  const shifted = frame(630);
  shifted.image = shifted.image.map((p) => ({ ...p, x: p.x + 0.2 }));
  const out = st.apply(shifted);
  for (const j of [13, 25, 27]) assert.ok(px(out.image[j]!, shifted.image[j]!) < 1);
});
