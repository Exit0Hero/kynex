import { test } from "node:test";
import assert from "node:assert/strict";
import { AdaptiveTier, TIER_CONFIG } from "./tiers.ts";

test("adaptive tier: decides from measured numbers with hysteresis (two agreeing evaluations)", () => {
  const a = new AdaptiveTier();
  const slow = { fps: 9, inferP95Ms: 140, longTaskShare: 0.8, heapUsedRatio: 0.3 };
  assert.equal(a.update(slow), null, "one bad window is not enough");
  assert.equal(a.update(slow), "low");
  assert.equal(a.update({ fps: 14, inferP95Ms: 80, longTaskShare: 0.5, heapUsedRatio: 0.3 }), null);
  assert.equal(a.update({ fps: 30, inferP95Ms: 30, longTaskShare: 0.1, heapUsedRatio: 0.3 }), null, "a different proposal resets the pending change");
  assert.equal(a.update({ fps: 30, inferP95Ms: 30, longTaskShare: 0.1, heapUsedRatio: 0.3 }), "high");
  assert.equal(new AdaptiveTier().propose({ fps: 30, inferP95Ms: 30, longTaskShare: 0.1, heapUsedRatio: 0.9 }), "low", "memory pressure wins");
  assert.ok(TIER_CONFIG.low.regionalScale > TIER_CONFIG.standard.regionalScale && TIER_CONFIG.high.regionalScale < 1);
});
