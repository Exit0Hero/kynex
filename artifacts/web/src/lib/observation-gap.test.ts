import assert from "node:assert/strict";
import { test } from "node:test";
import { VoiceCoach } from "@kynex/motion-experimental";
import { interruptObservation } from "./observation-gap.ts";

const line = { en: "Correction", hi: "सुधार" };
test("a withheld observation interrupts both hold timing and a queued correction", () => {
  const coach = new VoiceCoach();
  let misses = 0;
  const tracker = { miss() { misses++; } };
  for (const kind of ["tip", "count"] as const) {
    assert.equal(coach.offer(kind, line, 100, true), true);
    assert.equal(coach.take(110, true), null); // queued behind an earlier line
    interruptObservation(tracker, coach);
    assert.equal(coach.take(120, false), null);
  }
  assert.equal(misses, 2);
});

test("a gap preserves count deduplication, setup guidance and milestones", () => {
  const coach = new VoiceCoach();
  const rep = { type: "rep", rep: { faults: [] } } as unknown as Parameters<VoiceCoach["hear"]>[0][number];
  coach.hear([rep], 100, () => 2);
  interruptObservation(null, coach);
  assert.equal(coach.takeCount(), 2);
  coach.hear([rep], 110, () => 2);
  assert.equal(coach.takeCount(), null);
  for (const kind of ["setup", "milestone"] as const) {
    const c = new VoiceCoach();
    assert.ok(c.offer(kind, line, 200));
    interruptObservation(null, c);
    assert.equal(c.take(201, false)?.kind, kind);
  }
  assert.doesNotThrow(() => interruptObservation({}, {}));
});
