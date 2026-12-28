// Tracking-gap sweep (bench/results/2026-12-28-gap-sweep): no gap may ever add a rep or join one across an identity
// break; with the reacquiredReference switch, no exercise loses more than one rep beyond those the gap hid.
import assert from "node:assert/strict";
import { test } from "node:test";
import { sweep } from "../camera/gap-sweep.ts";

test("gap sweep, default options: G1 and G3 never fail", () => {
  const { cases } = sweep();
  assert.ok(cases.length >= 192);
  assert.deepEqual(cases.filter((c) => !c.g1 || !c.g3), []);
});

test("gap sweep, reacquiredReference on: G1, G2 and G3 never fail", () => {
  process.env.SWEEP_OPTS = JSON.stringify({ reacquiredReference: true });
  try {
    const { cases } = sweep();
    assert.deepEqual(cases.filter((c) => !c.g1 || !c.g2 || !c.g3), []);
  } finally { delete process.env.SWEEP_OPTS; }
});
