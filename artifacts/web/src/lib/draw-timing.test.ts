import {test} from "node:test";
import assert from "node:assert/strict";
import {drawTiming} from "./draw-timing.ts";
const base={t0:100,capture:80,captureSource:"captureTime",inferMs:30};
test("trace the actual analysed frame to drawing and distinguish model cost",()=>{
  assert.deepEqual(drawTiming(base,150),{inference:30,inferToDraw:50,captureToDraw:70,receiveToDraw:null});
});
test("receive time is not reported as capture time",()=>{
  assert.deepEqual(drawTiming({...base,captureSource:"receiveTime"},150),{inference:30,inferToDraw:50,captureToDraw:null,receiveToDraw:70});
});
test("unknown, future or invalid timestamps never turn into latency samples",()=>{
  for(const capture of [null,NaN,-1,101,Infinity])assert.equal(drawTiming({...base,capture},150).captureToDraw,null);
  assert.equal(drawTiming({...base,captureSource:null},150).captureToDraw,null);
  assert.equal(drawTiming({...base,t0:200},150).inferToDraw,null);
  assert.equal(drawTiming({...base,inferMs:-1},150).inference,null);
});
