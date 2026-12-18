import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_OVERLAY_AGE_MS, OverlayLifetime, OverlayPerformance, overlayFresh, overlaySourceTime } from "./skeleton-overlay.ts";

test("preview age uses the analysed presentation, not processing completion or capture time", () => {
  assert.equal(overlaySourceTime({t0:100,presentation:80,inferMs:50},150),80);
  assert.equal(overlaySourceTime({t0:100,presentation:110,inferMs:50},150),100);
  assert.equal(overlaySourceTime({t0:100,presentation:NaN,inferMs:50},150),100);
  assert.equal(overlaySourceTime({t0:100,presentation:null,inferMs:50},150),100);
  assert.ok(Number.isNaN(overlaySourceTime({t0:160,inferMs:50},150)));
});
test("slow model results cannot put a half-second-old skeleton on the current preview", () => {
  assert.ok(overlayFresh(100,299));
  assert.ok(!overlayFresh(100,300));
  assert.ok(!overlayFresh(100,600));
  assert.ok(!overlayFresh(NaN,600));
  assert.ok(!overlayFresh(600,100));
  const overlay = new OverlayLifetime(MAX_OVERLAY_AGE_MS);
  overlay.mark(100,true); // result arrived at 250, not a new timestamp
  assert.equal(overlay.expire(299),false);
  assert.equal(overlay.expire(300),true);
  assert.equal(overlay.expire(301),false);
  const original = new OverlayLifetime();
  original.mark(100,true);
  assert.equal(original.expire(300),false);
  assert.equal(original.expire(600),true);
});
test("processing p95 and rejected results are measured in a bounded window", () => {
  const monitor = new OverlayPerformance();
  assert.equal(monitor.sample(0,20,19),null);
  assert.equal(monitor.sample(200,300,80),null);
  assert.deepEqual(monitor.sample(500,1020,500),{age:520,inference:500,stale:1,samples:3});
  assert.equal(monitor.sample(1030,1040,9),null);
});
