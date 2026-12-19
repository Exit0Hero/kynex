import { test } from "node:test";
import assert from "node:assert/strict";
import { RecoveryFollower } from "./camera-recovery.ts";

test("V3: a restart is reported once as a drop, and its first running stream once as the recovery", () => {
  const f = new RecoveryFollower();
  assert.equal(f.stream(), false, "the first stream of the exercise is not a recovery");
  assert.equal(f.reconnects(0), false);
  assert.equal(f.reconnects(1), true);
  assert.equal(f.reconnects(1), false, "the same count again (a re-render) is not a new drop");
  assert.equal(f.stream(), true);
  assert.equal(f.stream(), false, "only once");
  assert.equal(f.reconnects(2), true);
  assert.equal(f.stream(), true);
});
test("V3: a restart that never reaches a running stream is never reported as recovered", () => {
  const f = new RecoveryFollower();
  f.reconnects(1);
  assert.equal(f.reconnects(1), false);
  // no stream() call: the screen shows the camera error; nothing more is recorded
});
