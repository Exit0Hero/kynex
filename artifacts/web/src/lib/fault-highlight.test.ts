import assert from "node:assert/strict";
import { test } from "node:test";
import { FaultHighlight, HOLD_MS, MIN_ON_MS, liveFaults, type LiveFault } from "./fault-highlight.ts";

const lean: LiveFault = { id: "leaning-forward", severity: "minor", joints: [11, 12, 23, 24], cue: { en: "Keep your chest up", hi: "छाती ऊपर रखिए" } };
const knee: LiveFault = { id: "knee-valgus", severity: "major", joints: [25, 27], cue: { en: "Knees out", hi: "घुटने बाहर" } };

test("red while the fault lasts, then green again after the short hold", () => {
  const h = new FaultHighlight();
  assert.deepEqual(h.update(0, []).joints, []);
  assert.deepEqual(h.update(100, [lean]).joints, lean.joints);
  assert.equal(h.update(900, [lean]).fault?.id, "leaning-forward");
  assert.equal(h.update(900 + HOLD_MS - 50, []).fault?.id, "leaning-forward", "held briefly");
  assert.equal(h.update(900 + HOLD_MS + 50, []).fault, null, "corrected: back to green");
});

test("a one-frame fault does not blink off immediately, and a gap of one frame does not restart it", () => {
  const h = new FaultHighlight();
  h.update(0, [lean]);
  assert.equal(h.update(40, []).fault?.id, "leaning-forward");
  assert.equal(h.update(80, [lean]).fault?.id, "leaning-forward");
  assert.equal(h.update(MIN_ON_MS + HOLD_MS + 100, []).fault, null);
});

test("a major fault is preferred; switching faults waits for the minimum time", () => {
  const h = new FaultHighlight();
  assert.equal(h.update(0, [lean, knee]).fault?.id, "knee-valgus");
  const h2 = new FaultHighlight();
  h2.update(0, [lean]);
  assert.equal(h2.update(100, [knee]).fault?.id, "leaning-forward", "no flip-flop");
  assert.equal(h2.update(MIN_ON_MS + HOLD_MS + 10, [knee]).fault?.id, "knee-valgus");
});

test("only faults with joints from the engine are shown (the original engine gives none)", () => {
  const rule = { id: "leaning-forward", severity: "minor" as const, cue: lean.cue };
  assert.deepEqual(liveFaults({ activeFaults: [rule] }), []);
  assert.deepEqual(liveFaults({ activeFaults: [rule], faultJoints: { "leaning-forward": [11, 23] } }).map((f) => f.joints), [[11, 23]]);
  assert.deepEqual(liveFaults({ activeFaults: [rule], faultJoints: {} }), []);
});
