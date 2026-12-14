// Adaptive person inference, Stage 2 (docs/camera-evidence/2026-12-14_adaptive-person-inference-criteria.md):
// one-person frames are primary-only evidence; doubt forces a two-person check and never changes the lock.
import assert from "node:assert/strict";
import { test } from "node:test";
import { SubjectContinuity } from "./subject-continuity.ts";

function frame(t: number, dx = 0, s = 1) {
  const image = Array.from({ length: 33 }, () => ({ x: .5 + dx, y: .5, z: 0, visibility: .9, presence: .9 }));
  image[11] = { ...image[11]!, x: .45 * s + dx, y: .3 }; image[12] = { ...image[12]!, x: .55 * s + dx, y: .3 };
  image[23] = { ...image[23]!, x: .47 * s + dx, y: .6 * s }; image[24] = { ...image[24]!, x: .53 * s + dx, y: .6 * s };
  return { t, aspect: 4 / 3, image, world: image.map((p) => ({ ...p })) };
}
const strong = () => { const sc = new SubjectContinuity({ multiple: "continuity" }); for (let i = 0; i < 4; i++) sc.select([frame(i * 50)]); return sc; };

test("AP1: a fresh lock needs two-person checks; a strong lock allows one-person frames", () => {
  const sc = new SubjectContinuity({ multiple: "continuity" });
  assert.equal(sc.needsVerification, true);
  assert.equal(sc.selectPrimaryOnly([frame(0)]), null); // never acquires from a one-person frame
  for (let i = 0; i < 4; i++) sc.select([frame(i * 50)]);
  assert.equal(sc.needsVerification, false);
  assert.ok(sc.selectPrimaryOnly([frame(200, .002)]));
  assert.equal(sc.lastReason, "continuous-single");
});

test("AP2: an empty or several-person one-person result is not evidence of absence: withheld, lock kept, check forced", () => {
  const sc = strong();
  assert.equal(sc.selectPrimaryOnly([]), null);
  assert.equal(sc.lastReason, "verify:missing");
  assert.equal(sc.needsVerification, true);
  assert.equal(sc.selectPrimaryOnly([frame(250)]), null); // still waiting for the check
  assert.ok(sc.select([frame(300)])); // the two-person check resumes the lock with no recovery wait
  assert.equal(sc.lastReason, "continuous");
});

test("AP3: a jump in position (newcomer elsewhere) is withheld and forces a check", () => {
  const sc = strong();
  assert.equal(sc.selectPrimaryOnly([frame(200, .3)]), null);
  assert.equal(sc.lastReason, "verify:outside-gate");
  assert.equal(sc.needsVerification, true);
});

test("AP4: a frame gap beyond the short-gap limit forces a check", () => {
  const sc = strong();
  assert.equal(sc.selectPrimaryOnly([frame(150 + 400)]), null);
  assert.equal(sc.lastReason, "verify:gap");
});

test("AP5: after any two-person interruption the one-person path stays closed until the lock is strong again", () => {
  const sc = strong();
  sc.select([]); sc.select([]); // interrupted
  assert.equal(sc.needsVerification, true);
  assert.equal(sc.selectPrimaryOnly([frame(300)]), null);
});
