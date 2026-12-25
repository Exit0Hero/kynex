import { test } from "node:test";
import assert from "node:assert/strict";
import type { PoseFrame } from "@kynex/motion";
import { HybridGate, patientRegion, HY_BACKSTOP_MS, HY_DEAD_MS, HY_LOAD_MS, type PersonBox } from "./hybrid-gate.ts";

const readyGate = () => { const g = new HybridGate(); g.ready(); return g; };

// A standing person whose 33 points fill x 0.4-0.6, y 0.1-0.9 (torso centre about 0.5, 0.42).
const person = (t: number, dx = 0): PoseFrame => ({
  t, aspect: 9 / 16, world: [],
  image: Array.from({ length: 33 }, (_, i) => ({ x: 0.4 + dx + (i % 5) * 0.05, y: 0.1 + (i / 32) * 0.8, z: 0, visibility: 0.9 })),
});
const patientBox: PersonBox = [0.38, 0.06, 0.62, 0.94, 0.8];
const otherBox: PersonBox = [0.05, 0.1, 0.25, 0.9, 0.8];
const ok = { needsVerification: false };

/** Feed detector results every 100 ms up to t, all with the given boxes; two-person frames every 100 ms until `twoUntil`. */
function warm(g: HybridGate, until: number, boxes: PersonBox[], twoUntil = until) {
  for (let t = 0; t <= until; t += 100) { g.accepted(person(t)); g.detector({ t, boxes }); if (t <= twoUntil) g.ranTwo(t); }
}

test("HY-u1 the default is two-person: nothing is known at the start", () => {
  const g = readyGate();
  assert.equal(g.decide(0, ok), "two");
});

test("HY-u2 one patient box for over a second, firm lock, no doubt: one-person", () => {
  const g = readyGate();
  warm(g, 1500, [patientBox]);
  g.decide(0, { ...ok, needsVerification: true }); // a doubt at t = 0 starts the quiet time
  assert.equal(g.decide(1500, ok), "one");
  assert.equal(g.lastReason, "one");
});

test("HY-u3 a second box anywhere, even far away and small, forces two-person (G3)", () => {
  const g = readyGate();
  warm(g, 1500, [patientBox]);
  assert.equal(g.decide(1500, ok), "one");
  g.detector({ t: 1600, boxes: [patientBox, [0.9, 0.5, 0.95, 0.6, 0.31]] });
  assert.equal(g.decide(1600, ok), "two");
  assert.equal(g.lastReason, "several");
});

test("HY-u4 a faint box below the detector's usual 0.40 still counts (score 0.30)", () => {
  const g = readyGate();
  warm(g, 1500, [patientBox, [0.7, 0.1, 0.9, 0.9, 0.32]]);
  assert.equal(g.decide(1500, ok), "two");
});

test("HY-u5 the one box must be the patient: a box elsewhere is never taken as the patient (G4)", () => {
  const g = readyGate();
  warm(g, 1500, [otherBox]);
  assert.equal(g.decide(1500, ok), "two");
  assert.equal(g.lastReason, "not-patient");
});

test("HY-u6 the detector cannot pick a person: a larger, closer box over the patient is still 'not the patient'", () => {
  // A newcomer box that contains the patient's torso but is far bigger fails the overlap test.
  const g = readyGate();
  warm(g, 1500, [[0.0, 0.0, 1.0, 1.0, 0.95]]);
  assert.equal(g.decide(1500, ok), "two");
  assert.equal(g.lastReason, "not-patient");
});

test("HY-u7 any guard doubt forces two-person, then a quiet second before one-person again (G1, G6)", () => {
  const g = readyGate();
  warm(g, 3000, [patientBox]);
  assert.equal(g.decide(1500, { ...ok, needsVerification: true }), "two");
  assert.equal(g.decide(2000, ok), "two");
  assert.equal(g.lastReason, "quiet");
  assert.equal(g.decide(2600, ok), "one");
});

test("HY-u8 a refused one-person frame is a doubt", () => {
  const g = readyGate();
  warm(g, 1500, [patientBox]);
  assert.equal(g.decide(1500, ok), "one");
  g.refused(1550);
  for (let t = 1600; t <= 2600; t += 100) { g.accepted(person(t)); g.detector({ t, boxes: [patientBox] }); g.ranTwo(t); }
  assert.equal(g.decide(1600, ok), "two");
  assert.equal(g.decide(2600, ok), "one");
});

test("HY-u9 stale detector (over 400 ms) forces two-person; silent for 2 s falls back for the session", () => {
  const g = readyGate();
  warm(g, 1500, [patientBox]);
  assert.equal(g.decide(1950, ok), "two");
  assert.equal(g.lastReason, "stale");
  assert.equal(g.decide(1500 + HY_DEAD_MS + 1, ok), "two");
  assert.equal(g.fallen, true);
  g.detector({ t: 4000, boxes: [patientBox] });
  assert.equal(g.decide(4000, ok), "two"); // never recovers within the session
});

test("HY-u10 a detector that never answers falls back after 2 s", () => {
  const g = readyGate();
  g.decide(0, ok);
  assert.equal(g.decide(HY_DEAD_MS + 1, ok), "two");
  assert.equal(g.fallen, true);
});

test("HY-u11 backstop: one-person never runs longer than 2 s without a two-person frame (G5)", () => {
  const g = readyGate();
  warm(g, 1500, [patientBox]);
  const feed = (to: number) => { for (let t = 1600; t <= to; t += 100) { g.accepted(person(t)); g.detector({ t, boxes: [patientBox] }); } };
  feed(1500 + HY_BACKSTOP_MS - 100);
  assert.equal(g.decide(1500 + HY_BACKSTOP_MS - 100, ok), "one");
  feed(1500 + HY_BACKSTOP_MS + 100);
  assert.equal(g.decide(1500 + HY_BACKSTOP_MS + 100, ok), "two");
  assert.equal(g.lastReason, "backstop");
  g.ranTwo(1500 + HY_BACKSTOP_MS + 100);
  feed(1500 + HY_BACKSTOP_MS + 200);
  assert.equal(g.decide(1500 + HY_BACKSTOP_MS + 200, ok), "one"); // the backstop itself is not a doubt
});

test("HY-u12 no box at all (patient gone or detector miss) forces two-person", () => {
  const g = readyGate();
  warm(g, 1500, []);
  assert.equal(g.decide(1500, ok), "two");
  assert.equal(g.lastReason, "no-box");
});

test("HY-u13 a failed detector is permanent and never returns one-person", () => {
  const g = readyGate();
  warm(g, 1500, [patientBox]);
  g.fail("load");
  assert.equal(g.decide(1500, ok), "two");
  assert.equal(g.lastReason, "fallen:load");
});

test("HY-u14 patientRegion needs a seen body and returns a box around it", () => {
  assert.equal(patientRegion(null), null);
  const r = patientRegion(person(0))!;
  assert.ok(r.box[0] < 0.4 && r.box[2] > 0.6 && r.torso[0] > 0.4 && r.torso[0] < 0.6);
});

test("HY-u15 attempt 2: each box is compared with the patient's pose from its own moment, not the current pose", () => {
  // The patient moves right by 0.3 over the second (a fast movement); each box follows the pose of its own frame.
  const g = readyGate();
  for (let t = 0; t <= 1500; t += 100) {
    const dx = (t / 1500) * 0.3;
    g.accepted(person(t, dx));
    g.detector({ t, boxes: [[0.38 + dx, 0.06, 0.62 + dx, 0.94, 0.8]] });
    g.ranTwo(t);
  }
  assert.equal(g.decide(1500, ok), "one");
});

test("HY-u16 attempt 2: a box with no accepted pose within 150 ms of its frame is doubt", () => {
  const g = readyGate();
  for (let t = 0; t <= 1500; t += 100) { if (t < 900) g.accepted(person(t)); g.detector({ t, boxes: [patientBox] }); g.ranTwo(t); }
  assert.equal(g.decide(1500, ok), "two");
  assert.equal(g.lastReason, "no-patient");
});

test("HY-u17: a slow-loading detector is not silent; the silence clock starts when it is ready", () => {
  const g = new HybridGate();
  for (let t = 0; t <= 6000; t += 100) assert.equal(g.decide(t, { needsVerification: false }), "two");
  assert.equal(g.fallen, false); assert.equal(g.lastReason, "loading");
  g.ready();
  assert.equal(g.decide(6100, { needsVerification: false }), "two"); assert.equal(g.fallen, false);
  assert.equal(g.decide(6100 + HY_DEAD_MS + 100, { needsVerification: false }), "two"); assert.equal(g.fallenWhy, "silent");
});

test("HY-u18: a detector that never loads falls back for the session after HY_LOAD_MS", () => {
  const g = new HybridGate();
  g.decide(0, { needsVerification: false });
  assert.equal(g.decide(HY_LOAD_MS + 100, { needsVerification: false }), "two"); assert.equal(g.fallenWhy, "load-timeout");
  g.ready(); assert.equal(g.decide(HY_LOAD_MS + 200, { needsVerification: false }), "two");
});
