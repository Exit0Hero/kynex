// H1 detector identity hold (experimental, not wired; bench/results/2026-12-28-detector-hold/). DH-1 unit tests.
import assert from "node:assert/strict";
import { test } from "node:test";
import { makeFrame } from "../../../../lib/motion-experimental/test/synthetic.ts";
import { patientRegion } from "./hybrid-gate.ts";
import { DetectorIdentityHold, someoneNear } from "./identity-hold.ts";

const pose = (t: number) => makeFrame(t);
const P = patientRegion(pose(0))!.box;
const h = P[3] - P[1], w = P[2] - P[0];
const self: [number, number, number, number, number] = [P[0], P[1], P[2], P[3], 0.9];
const beside: [number, number, number, number, number] = [P[2] + 0.1 * w, P[1], P[2] + 1.1 * w, P[3], 0.8];

test("a person-sized box beside the patient is someone near; the patient's own box is not", () => {
  assert.equal(someoneNear(P, [self]), false);
  assert.equal(someoneNear(P, [self, beside]), true);
});
test("a small box inside the patient's outline, a small object, and an oversized box around the patient are not", () => {
  assert.equal(someoneNear(P, [self, [P[0] + 0.1 * w, P[1] + 0.5 * h, P[2] - 0.1 * w, P[3], 0.7]]), false);
  assert.equal(someoneNear(P, [self, [P[2], P[3] - 0.2 * h, P[2] + 0.3 * w, P[3], 0.6]]), false);
  assert.equal(someoneNear(P, [[P[0] - w, P[1] - 0.2 * h, P[2] + w, P[3] + 0.1 * h, 0.8]]), false);
});
test("hold while someone is near, release 1.5 s later with readiness; a stale detector never holds", () => {
  const g = new DetectorIdentityHold();
  g.detector({ t: 0, boxes: [self, beside] });
  assert.equal(g.hold(33, pose(33)), true);
  g.detector({ t: 100, boxes: [self] });
  assert.equal(g.hold(1000, pose(1000)), true);
  g.detector({ t: 1500, boxes: [self] });
  assert.equal(g.hold(1600, pose(1600)), false);
  assert.equal(g.needsReadiness, true);
  const s = new DetectorIdentityHold();
  s.detector({ t: 0, boxes: [self, beside] });
  assert.equal(s.hold(1000, pose(1000)), false, "a result older than 400 ms is not acted on");
});
