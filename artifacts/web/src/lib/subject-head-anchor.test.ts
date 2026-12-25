// Head-and-shoulders anchor (23 Dec 2026 investigation, off by default; bench/results/2026-12-23-neck-head-framing).
import assert from "node:assert/strict";
import { test } from "node:test";
import { SubjectContinuity } from "./subject-continuity.ts";

/** A chest-up person, proportions as in the neck recordings: shoulder width 0.2 of the picture, nose 0.15 above the
 * shoulders; nose and shoulders in the picture, hips below it (unseen). */
function chestUp(t: number, dx = 0) {
  const image = Array.from({ length: 33 }, () => ({ x: .5 + dx, y: .5, z: 0, visibility: .9, presence: .9 }));
  for (const [i, x, y] of [[0, .5, .55], [11, .4, .7], [12, .6, .7]] as const) image[i] = { x: x + dx, y, z: 0, visibility: .9, presence: .9 };
  for (const i of [23, 24]) image[i] = { x: .5 + dx, y: 1.4, z: 0, visibility: .05, presence: .1 };
  return { t, aspect: 4 / 3, image, world: image.map((p) => ({ ...p })) };
}

test("default (torso) anchor still refuses a chest-up person: nothing changes unless asked", () => {
  assert.equal(new SubjectContinuity().select([chestUp(0)]), null);
});

test("head-shoulders anchor accepts a chest-up person and follows them", () => {
  const g = new SubjectContinuity({ anchor: "head-shoulders" }), a = chestUp(0), b = chestUp(33, .02);
  assert.equal(g.select([a]), a);
  assert.equal(g.select([b]), b);
});

test("head-shoulders anchor still refuses two people at acquisition", () => {
  const g = new SubjectContinuity({ anchor: "head-shoulders", multiple: "continuity" });
  assert.equal(g.select([chestUp(0, -.3), chestUp(0, .3)]), null);
});

test("head-shoulders anchor: a stranger elsewhere in the picture does not take over a locked patient", () => {
  const g = new SubjectContinuity({ anchor: "head-shoulders", multiple: "continuity" });
  const p = chestUp(0);
  assert.equal(g.select([p]), p);
  // As with the torso anchor ("a distant replacement cannot extend or move the lock"): refused while the lock is live
  // (MAX_GAP_MS, 1 s). After that, a lone person is re-acquired with readiness required, as before.
  for (let t = 33; t < 1000; t += 33) assert.equal(g.select([chestUp(t, .4)]), null, `t=${t}`);
});

test("head-shoulders anchor needs the nose and both shoulders", () => {
  const g = new SubjectContinuity({ anchor: "head-shoulders" }), a = chestUp(0);
  a.image[12]!.visibility = 0;
  assert.equal(g.select([a]), null);
});
