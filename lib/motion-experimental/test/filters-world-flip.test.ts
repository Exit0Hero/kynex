import assert from "node:assert/strict";
import { test } from "node:test";
import { PoseSmoother } from "../src/filters.ts";
import type { PoseFrame, Point3 } from "../src/types.ts";

// Phase 8 anatomical reliability v2: world-flip handling in the experimental PoseSmoother.
// A standing skeleton: world y is down, so shoulders (11, 12) are above (negative y of) hips (23, 24).
function frame(t: number, flip = false, dx = 0): PoseFrame {
  const s = flip ? -1 : 1;
  const world: Point3[] = Array.from({ length: 33 }, (_, i) => ({ x: (i % 5) * 0.05 + dx, y: s * (0.2 + (i % 7) * 0.05), z: 0.01 * i, visibility: 0.99 }));
  for (const [k, x, y] of [[11, -0.18, -0.5], [12, 0.18, -0.5], [23, -0.1, 0], [24, 0.1, 0], [25, -0.1, 0.4], [26, 0.1, 0.4]] as const) world[k] = { x: x + dx, y: s * y, z: 0, visibility: 0.99 };
  const image: Point3[] = Array.from({ length: 33 }, (_, i) => ({ x: 0.3 + (i % 9) * 0.04 + dx, y: 0.2 + (i % 11) * 0.05, z: 0, visibility: 0.99, presence: 0.99 }));
  return { t, aspect: 0.75, image, world };
}

test("a single flipped frame withholds world landmarks only; image is smoothed as usual", () => {
  const a = new PoseSmoother(), b = new PoseSmoother({ worldFlipDeg: 0 });
  for (let i = 0; i < 5; i++) { a.apply(frame(i * 66)); b.apply(frame(i * 66)); }
  const fa = a.apply(frame(330, true)), fb = b.apply(frame(330, true));
  assert.equal(fa.worldFlip, "held");
  assert.ok(fa.world.every((p) => Number.isNaN(p.x) && p.visibility === 0), "world withheld, never invented");
  assert.deepEqual(fa.image, fb.image, "image landmarks identical to the unchanged smoother");
  const next = a.apply(frame(396));
  assert.equal(next.worldFlip, undefined, "flip back to the accepted orientation: no reset");
  assert.ok(Number.isFinite(next.world[25]!.x));
  assert.equal(a.worldHeld, 1);
  assert.equal(a.worldResets, 0);
});

test("a confirmed flip restarts every world filter from the new frame's own coordinates", () => {
  const a = new PoseSmoother();
  for (let i = 0; i < 5; i++) a.apply(frame(i * 66));
  assert.equal(a.apply(frame(330, true)).worldFlip, "held");
  const raw = frame(396, true), out = a.apply(raw);
  assert.equal(out.worldFlip, "reset");
  for (const k of [11, 23, 25]) assert.deepEqual([out.world[k]!.x, out.world[k]!.y, out.world[k]!.z], [raw.world[k]!.x, raw.world[k]!.y, raw.world[k]!.z]);
  // The thigh keeps its raw length (no interpolation through the flip).
  const len = (p: Point3, q: Point3) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
  assert.ok(Math.abs(len(out.world[23]!, out.world[25]!) - 0.4) < 1e-9);
  assert.equal(a.apply(frame(462, true)).worldFlip, undefined, "the new orientation is now the accepted one");
  assert.equal(a.worldResets, 1);
});

test("normal movement and gaps never trigger flip handling", () => {
  const a = new PoseSmoother();
  for (let i = 0; i < 60; i++) assert.equal(a.apply(frame(i * 66, false, 0.3 * Math.sin(i / 3))).worldFlip, undefined);
  // A flipped frame after a gap longer than 250 ms is not compared (the filters already see a gap).
  assert.equal(a.apply(frame(60 * 66 + 400, true)).worldFlip, undefined);
  assert.equal(a.worldHeld + a.worldResets, 0);
});

test("hidden torso disables the comparison; hidden joints stay hidden", () => {
  const a = new PoseSmoother();
  for (let i = 0; i < 3; i++) a.apply(frame(i * 66));
  const f = frame(198, true); f.image[23] = { ...f.image[23]!, visibility: 0.1 };
  const out = a.apply(f);
  assert.equal(out.worldFlip, undefined);
  assert.equal(out.world[23]!.visibility, 0);
  assert.equal(out.image[23]!.visibility, 0);
});

test("worldFlipDeg 0 reproduces the previous smoother exactly", () => {
  const a = new PoseSmoother({ worldFlipDeg: 0 });
  const outs = [frame(0), frame(66), frame(132, true), frame(198)].map((f) => a.apply(f));
  assert.ok(outs.every((o) => o.worldFlip === undefined && Number.isFinite(o.world[25]!.x)));
});

test("keepUnsmoothed withholds the same world landmarks on a held frame", () => {
  const a = new PoseSmoother({ keepUnsmoothed: true });
  for (let i = 0; i < 4; i++) a.apply(frame(i * 66));
  const out = a.apply(frame(264, true));
  assert.equal(out.worldFlip, "held");
  assert.ok(out.unsmoothed!.world.every((p) => Number.isNaN(p.x) && p.visibility === 0));
  assert.ok(out.unsmoothed!.image.every((p) => Number.isFinite(p.x)));
});
