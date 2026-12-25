import assert from "node:assert/strict";
import { test } from "node:test";
import { CameraContinuity, observedPoint, resetDisplay, workerFrameFresh } from "./camera-continuity.ts";
const stamp = (t: number, aspect = 4/3) => ({t, aspect});
test("normal camera cadence keeps drawing history", () => {
  for (const fps of [15,20,30,60]) assert.equal(resetDisplay(stamp(0), stamp(1000/fps)), false);
});
test("display discontinuities reset drawing history", () => {
  assert.equal(resetDisplay(null, stamp(0)), false);
  for (const t of [0,-1,NaN,500,1000]) assert.equal(resetDisplay(stamp(0), stamp(t)), true);
  assert.equal(resetDisplay(stamp(0), stamp(33,16/9)), true);
});
test("unobserved or invalid landmarks cannot be drawn", () => {
  const p = {x:.5,y:.5,visibility:.9,presence:.9};
  assert.equal(observedPoint(p), true);
  for (const change of [{x:-.01},{y:1.01},{x:NaN},{presence:.49},{visibility:.29},{presence:Infinity}])
    assert.equal(observedPoint({...p,...change}), false);
  assert.equal(observedPoint(undefined), false);
  assert.equal(observedPoint({x:.2,y:.2}), true);
});
test("worker results must match capture geometry and age", () => {
  assert.equal(workerFrameFresh(10,260,4/3,4/3), true);
  assert.equal(workerFrameFresh(10,261,4/3,4/3), false);
  assert.equal(workerFrameFresh(10,9,4/3,4/3), false);
  assert.equal(workerFrameFresh(10,20,4/3,16/9), false);
  assert.equal(workerFrameFresh(10,20,0,0), false);
});
test("camera may deliver frames without detecting any body", () => {
  const c = new CameraContinuity(0,true);
  for(let t=1000;t<=900000;t+=1000){c.frame(t);assert.equal(c.stalled(t+999),false);}
  assert.equal(c.stalled(904999),false);assert.equal(c.stalled(905000),true);
});
test("time in the background does not cause a false stall", () => {
  const c = new CameraContinuity(0,true);
  c.visibility(1000,false);assert.equal(c.stalled(60000),false);
  c.visibility(60000,true);assert.equal(c.stalled(64999),false);
  c.visibility(64000,true);assert.equal(c.stalled(65000),true);
});
test("invalid or out-of-order watchdog frames cannot extend liveness", () => {
  const c = new CameraContinuity(0,true);c.frame(1000);c.frame(NaN);c.frame(500);
  assert.equal(c.stalled(5999),false);assert.equal(c.stalled(6000),true);
});

test("worker age includes queue delay on a valid capture clock", () => {
  assert.equal(workerFrameFresh(1000,1100,1,1,849),false);
  assert.equal(workerFrameFresh(1000,1100,1,1,850),true);
  for (const capture of [null, undefined, NaN, Infinity, -1, 1001]) {
    assert.equal(workerFrameFresh(1000,1100,1,1,capture),true);
    assert.equal(workerFrameFresh(1000,1251,1,1,capture),false);
  }
  assert.equal(workerFrameFresh(1000,999,1,1,850),false);
  assert.equal(workerFrameFresh(NaN,1100,1,1,850),false);
});
test("hidden page skips inference and invalidates in-flight work across return",()=>{
  const watch=new CameraContinuity(0,true);
  const first=watch.visibleEpoch();
  watch.visibility(200,true);
  assert.equal(first,watch.visibleEpoch());
  watch.visibility(400,false);
  assert.equal(watch.visibleEpoch(),null);
  watch.visibility(7000,true);
  assert.notEqual(watch.visibleEpoch(),null);
  assert.notEqual(first,watch.visibleEpoch());
  assert.equal(watch.stalled(7001),false);
});

test("an unavailable optional snapshot does not abort or retry primary tracking", async () => {
  const { optionalSnapshot } = await import("./camera-continuity.ts");
  let attempts = 0, faults = 0;
  assert.equal(optionalSnapshot(() => { attempts++; throw new Error("track changed"); }, () => faults++), null);
  assert.equal(attempts, 1);
  assert.equal(faults, 1);
  const next = {};
  assert.equal(optionalSnapshot(() => next, () => faults++), next);
  assert.equal(faults, 1);
});

test("verification clones the held worker image even if the preview has advanced", async () => {
  const { verificationFrame } = await import("./camera-continuity.ts");
  let live = 0, failures = 0;
  const current = () => { live++; return 2; };
  const failed = () => { failures++; };
  assert.equal(verificationFrame({clone: () => 1}, current, failed), 1);
  assert.equal(verificationFrame({clone() { throw Error("closed"); }}, current, failed), null);
  assert.equal(live, 0);
  assert.equal(failures, 1);
  assert.equal(verificationFrame(null, current, failed), 2);
});
