import assert from "node:assert/strict";
import { test } from "node:test";
import { LimbSwapGuard } from "../src/limb-swap.ts";
import { makeFrame } from "./synthetic.ts";
import type { PoseFrame } from "../src/types.ts";

const ARMS = [[13, 14], [15, 16], [17, 18], [19, 20], [21, 22]] as const;
const LEGS = [[25, 26], [27, 28], [29, 30], [31, 32]] as const;
function swap(f: PoseFrame, pairs: readonly (readonly [number, number])[]): PoseFrame {
  const image = [...f.image], world = [...f.world];
  for (const [a, b] of pairs) { [image[a], image[b]] = [image[b]!, image[a]!]; [world[a], world[b]] = [world[b]!, world[a]!]; }
  return { ...f, image, world };
}

test("a label exchange of the arms is flagged and the arms marked not observed; nothing is moved", () => {
  const g = new LimbSwapGuard();
  g.apply(makeFrame(0, { abdL: 80 }));
  const raw = swap(makeFrame(33, { abdL: 80 }), ARMS);
  const out = g.apply(raw);
  assert.deepEqual(out.swapped, ["arms"]);
  for (const i of [13, 14, 15, 16]) {
    assert.equal(out.frame.image[i]!.visibility, 0);
    assert.equal(out.frame.world[i]!.visibility, 0);
    assert.equal(out.frame.image[i]!.x, raw.image[i]!.x, "coordinates untouched");
  }
  assert.equal(out.frame.image[11]!.visibility, raw.image[11]!.visibility, "shoulders untouched");
  // The model swaps back: accepted against the last trusted reference.
  assert.deepEqual(g.apply(makeFrame(66, { abdL: 80 })).swapped, []);
});

test("leg exchange flagged independently of the arms", () => {
  const g = new LimbSwapGuard();
  g.apply(makeFrame(0, { kneeFlex: 40 }));
  const out = g.apply(swap(makeFrame(33, { kneeFlex: 40 }), LEGS));
  assert.deepEqual(out.swapped, ["legs"]);
});

test("no false flags on real movement: fast arm raises and squats at 10-60 fps", () => {
  for (const fps of [10, 30, 60]) {
    const g = new LimbSwapGuard();
    for (let t = 0; t < 6000; t += 1000 / fps) {
      const ph = (t % 1400) / 1400;
      const v = 0.5 - 0.5 * Math.cos(2 * Math.PI * ph);
      const out = g.apply(makeFrame(t, { abdL: 160 * v, abdR: 160 * (1 - v), kneeFlex: 90 * v }));
      assert.deepEqual(out.swapped, [], `fps ${fps} t ${t}`);
    }
  }
});

test("no decision when the two chains are close together (e.g. side view)", () => {
  const g = new LimbSwapGuard();
  const side = (t: number) => makeFrame(t, { turn: 90 });
  g.apply(side(0));
  assert.deepEqual(g.apply(swap(side(33), LEGS)).swapped, []);
});

test("a stale reference (> 300 ms) is not used", () => {
  const g = new LimbSwapGuard();
  g.apply(makeFrame(0, { abdL: 80 }));
  assert.deepEqual(g.apply(swap(makeFrame(500, { abdL: 80 }), ARMS)).swapped, []);
});

test("attempt 2: a long exchange (533 ms at 15 fps) stays flagged for its whole length, then the swap-back is accepted", () => {
  const g = new LimbSwapGuard();
  const dt = 1000 / 15;
  g.apply(makeFrame(0, { abdL: 80 }));
  for (let k = 1; k <= 8; k++) assert.deepEqual(g.apply(swap(makeFrame(k * dt, { abdL: 80 }), ARMS)).swapped, ["arms"], `frame ${k}`);
  assert.deepEqual(g.apply(makeFrame(9 * dt, { abdL: 80 })).swapped, []);
});

test("attempt 2: groups not requested are never checked (both-sided exercises)", () => {
  const g = new LimbSwapGuard({ groups: [] });
  g.apply(makeFrame(0, { abdL: 80 }));
  assert.deepEqual(g.apply(swap(makeFrame(33, { abdL: 80 }), ARMS)).swapped, []);
});
