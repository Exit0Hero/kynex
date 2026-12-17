import assert from "node:assert/strict";
import test from "node:test";
import { prepareRecordedCapture } from "./capture-readiness.ts";
function fixture(fail = false, drop = false) {
  const stats = { submitted: 0, processed: 0, delivered: 0, superseded: 0, stale: 0, errors: 0, maxConcurrent: 0 };
  const original = { image: { id: "original" }, frameId: 0, t: 67 };
  const clone = { id: "clone" };
  const events: string[] = [];
  const runner = {
    stats,
    submit(f: typeof original) {
      assert.equal(f.image, clone); assert.equal(f.t, 67);
      events.push("submit"); stats.submitted++; stats.processed++;
      if (!drop) stats.delivered++;
      if (fail) stats.errors++;
      stats.maxConcurrent = 1;
    },
    async flush() { events.push("flush"); },
    async setExercise(id: string) { assert.equal(id, "squat"); events.push("reset"); },
  };
  return { runner, original, clone, events };
}
test("preflight clones original, awaits completion and resets evidence accounting", async () => {
  const f = fixture();
  const prior = { ...f.runner.stats };
  await prepareRecordedCapture(f.runner, "squat", f.original, async () => f.clone);
  assert.deepEqual(f.events, ["submit", "flush", "reset"]);
  assert.deepEqual(f.runner.stats, prior);
  assert.equal(f.original.image.id, "original");
});
test("inference failure is reported, not erased", async () => {
  const f = fixture(true);
  await assert.rejects(prepareRecordedCapture(f.runner, "squat", f.original, async () => f.clone), /preflight failed/);
  assert.equal(f.runner.stats.errors, 1);
  assert.deepEqual(f.events, ["submit", "flush"]);
});
test("missing delivery cannot mark readiness", async () => {
  const f = fixture(false, true);
  await assert.rejects(prepareRecordedCapture(f.runner, "squat", f.original, async () => f.clone), /preflight failed/);
});
test("clone failure leaves original and counters untouched", async () => {
  const f = fixture();
  await assert.rejects(prepareRecordedCapture(f.runner, "squat", f.original, async () => { throw Error("clone failed"); }), /clone failed/);
  assert.deepEqual(f.events, []); assert.equal(f.runner.stats.submitted, 0);
});
