import { test } from "node:test";
import assert from "node:assert/strict";
import { rangeFeedback, type RangeInput } from "./range-feedback.ts";
const base: RangeInput = {state:"moving",fresh:true,measurable:true,progress:.6,threshold:.85,phase:"out",fault:false,formUnseen:false,laterality:"bilateral"};
test("range indicator uses the tracker fraction and actual threshold",()=>{
 assert.deepEqual(rangeFeedback(base),{fraction:.6,target:.85,phase:"out",status:"moving"});
 assert.equal(rangeFeedback({...base,progress:.8,threshold:.75})?.status,"target");
 assert.equal(rangeFeedback({...base,threshold:undefined})?.target,.85);
});
test("target indication is not a form assessment and does not invent rep completion",()=>{
 assert.equal(rangeFeedback({...base,progress:.95,phase:"peak"})?.status,"target");
 assert.equal(rangeFeedback({...base,progress:.95,fault:true})?.status,"form-review");
 assert.equal(rangeFeedback({...base,progress:.95,formUnseen:true})?.status,"form-unavailable");
});
test("range indicator disappears during calibration, setup, review, rest or camera errors",()=>{
 for(const state of ["starting","unavailable","rest","review","guide","level","position","calibrate","holding"] as const)
  assert.equal(rangeFeedback({...base,state}),null);
 assert.equal(rangeFeedback({...base,fresh:false}),null);
 assert.equal(rangeFeedback({...base,measurable:false}),null);
});
test("ambiguous alternating side and malformed values are not displayed",()=>{
 assert.equal(rangeFeedback({...base,laterality:"alternating"}),null);
 for(const progress of [null,undefined,NaN,Infinity,-.1,1.1]) assert.equal(rangeFeedback({...base,progress}),null);
 for(const threshold of [0,-.1,1.1,NaN]) assert.equal(rangeFeedback({...base,threshold}),null);
});
test("phase labels reflect observed tracker phase without adding movement classifications",()=>{
 assert.equal(rangeFeedback({...base,phase:"return"})?.phase,"return");
 assert.equal(rangeFeedback({...base,state:"ready",phase:"rest",progress:0})?.phase,"ready");
 assert.equal(rangeFeedback({...base,phase:undefined})?.phase,"ready");
});
