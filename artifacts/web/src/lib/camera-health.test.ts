import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resetDisplayBetween, canDrawExperimentalPoint, CameraFrameWatch } from './camera-health.ts';
const stamp = (t: number, aspect = 4/3) => ({t, aspect});
test('normal 15/20/30 fps gaps retain filter history', () => {
  for (const fps of [15,20,30]) assert.equal(resetDisplayBetween(stamp(0), stamp(1000/fps)), false);
});
test('reacquisition, invalid time and changed geometry reset display only', () => {
  assert.equal(resetDisplayBetween(null, stamp(0)), false);
  assert.equal(resetDisplayBetween(stamp(0), stamp(499)), false);
  assert.equal(resetDisplayBetween(stamp(0), stamp(500)), true);
  assert.equal(resetDisplayBetween(stamp(100), stamp(100)), true);
  assert.equal(resetDisplayBetween(stamp(100), stamp(90)), true);
  assert.equal(resetDisplayBetween(stamp(100), stamp(NaN)), true);
  assert.equal(resetDisplayBetween(stamp(0), stamp(33, 16/9)), true);
});
test('cropped, uncertain and nonfinite points do not draw', () => {
  const p = {x:0.5,y:0.5,presence:0.8,visibility:0.8};
  assert.equal(canDrawExperimentalPoint(p), true);
  for(const change of [{x:1.01},{y:-0.01},{presence:0},{visibility:0.29},{x:NaN},{presence:NaN}]) assert.equal(canDrawExperimentalPoint({...p,...change}), false);
  assert.equal(canDrawExperimentalPoint(undefined),false);
  assert.equal(canDrawExperimentalPoint({x:0.5,y:0.5}),true);
});
test('camera continues if frames arrive even without a detected body', () => {
  const w = new CameraFrameWatch(0,true);
  for(let t=0;t<=15000;t+=1000){w.frame(t);assert.equal(w.stalled(t+999),false);}
  assert.equal(w.stalled(19999),false); assert.equal(w.stalled(20000),true);
});
test('background time does not cause false camera stalls', () => {
  const w = new CameraFrameWatch(0,true);
  w.visibility(1000,false); assert.equal(w.stalled(60000),false);
  w.visibility(60000,true); assert.equal(w.stalled(64999),false);
  w.visibility(64000,true); assert.equal(w.stalled(65000),true);
});
