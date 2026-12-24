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

test("AP2: an empty one-person result is a first miss (as with two people); the check then resumes the lock", () => {
  const sc = strong();
  assert.equal(sc.selectPrimaryOnly([]), null);
  assert.equal(sc.lastReason, "verify:missing");
  assert.equal(sc.needsVerification, true);
  assert.equal(sc.selectPrimaryOnly([frame(250)]), null); // still waiting for the check
  assert.ok(sc.select([frame(300)])); // the two-person check resumes the lock after one miss, with no recovery wait
});

test("AP2b: a several-person one-person result is withheld, the lock is kept and a check forced", () => {
  const sc = strong();
  assert.equal(sc.selectPrimaryOnly([frame(200), frame(200, .3)]), null);
  assert.equal(sc.lastReason, "verify:several");
  assert.ok(sc.select([frame(250)]));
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

test("AP6 (attempt 2): a sudden change of picture shape is a different body: rejected, lock interrupted, check forced", () => {
  const sc = strong();
  // Same place, torso 30 % longer in the picture: the one-person model has slid onto someone else.
  const f = frame(200);
  f.image[23] = { ...f.image[23]!, y: .69 }; f.image[24] = { ...f.image[24]!, y: .69 };
  f.world = f.image.map((p) => ({ ...p }));
  assert.equal(sc.selectPrimaryOnly([f]), null);
  assert.equal(sc.lastReason, "verify:shape");
  assert.equal(sc.needsVerification, true);
  assert.equal(sc.select([frame(250)]), null); // interrupted: the two-person path must recover, not just continue
});

test("AP7 (attempt 2): a slow turn (small shape change per frame) stays on one-person frames", () => {
  const sc = strong();
  for (let i = 0; i < 6; i++) {
    const f = frame(200 + i * 50);
    const w = .05 - i * .004; // shoulders narrowing as the patient turns
    f.image[11] = { ...f.image[11]!, x: .5 - w }; f.image[12] = { ...f.image[12]!, x: .5 + w };
    f.world = f.image.map((p) => ({ ...p }));
    assert.ok(sc.selectPrimaryOnly([f]), `frame ${i}`);
  }
});
