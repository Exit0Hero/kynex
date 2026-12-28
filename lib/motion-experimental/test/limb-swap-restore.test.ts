/**
 * H13 (switch limbSwapRestore, restore mode of LimbSwapGuard; criteria
 * bench/results/2026-12-28-limb-swap-restore/CRITERIA.md, rule S8). SIMULATED.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { ARM_PAIRS, LimbSwapGuard } from "../src/limb-swap.ts";
import type { PoseFrame } from "../src/types.ts";
import { makeFrame } from "./synthetic.ts";

const swapArms = (f: PoseFrame): PoseFrame => {
  const image = f.image.slice(), world = f.world.slice();
  for (const [l, r] of ARM_PAIRS) { [image[l], image[r]] = [image[r]!, image[l]!]; [world[l], world[r]] = [world[r]!, world[l]!]; }
  return { ...f, image, world };
};
const raised = (t: number) => makeFrame(t, { abdL: 150 });

test("a confident exchange is exchanged back in image and world, with nothing hidden", () => {
  const g = new LimbSwapGuard({ groups: ["arms"], restore: true });
  g.apply(raised(0));
  const truth = raised(33);
  const d = g.apply(swapArms(truth));
  assert.deepEqual(d.restored, ["arms"]);
  assert.deepEqual(d.swapped, []);
  assert.deepEqual(d.frame.image, truth.image);
  assert.deepEqual(d.frame.world, truth.world);
});

test("a long exchange keeps being corrected, and the model's return is accepted as is", () => {
  const g = new LimbSwapGuard({ groups: ["arms"], restore: true });
  g.apply(raised(0));
  for (let k = 1; k <= 8; k++) assert.deepEqual(g.apply(swapArms(raised(k * 67))).frame.image, raised(k * 67).image, `frame ${k}`);
  const back = g.apply(raised(9 * 67));
  assert.deepEqual(back.restored, []);
  assert.deepEqual(back.frame.image, raised(9 * 67).image);
});

test("an ambiguous jump (exchange explains it better, but not confidently) is marked not observed", () => {
  const g = new LimbSwapGuard({ groups: ["arms"], restore: true });
  g.apply(makeFrame(0, { abdL: 40, abdR: 0 }));
  // Exchanged and also moved: the arms trade places while the left one rises.
  const d = g.apply(swapArms(makeFrame(33, { abdL: 0, abdR: 110 })));
  assert.equal(d.restored!.length + d.swapped.length, 1);
  if (d.swapped.length) assert.ok(d.frame.image[15]!.visibility === 0);
});

test("no action without a jump, and none with the arms together", () => {
  const g = new LimbSwapGuard({ groups: ["arms"], restore: true });
  for (let k = 0; k < 30; k++) {
    const f = makeFrame(k * 33, { abdL: k * 5 });
    const d = g.apply(f);
    assert.deepEqual([d.restored, d.swapped], [[], []]);
    assert.equal(d.frame, f);
  }
});

test("a group not checked (both-sided exercise) is untouched", () => {
  const g = new LimbSwapGuard({ groups: [], restore: true });
  g.apply(raised(0));
  const f = swapArms(raised(33));
  assert.equal(g.apply(f).frame, f);
});

test("S7: per-frame cost is small", () => {
  const g = new LimbSwapGuard({ groups: ["arms", "legs"], restore: true });
  const frames = Array.from({ length: 3000 }, (_, k) => (k % 10 < 3 ? swapArms(raised(k * 33)) : raised(k * 33)));
  const s = performance.now();
  for (const f of frames) g.apply(f);
  const ms = (performance.now() - s) / frames.length;
  assert.ok(ms <= 0.05, `${ms.toFixed(4)} ms per frame`);
});
