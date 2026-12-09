import {test} from "node:test";
import assert from "node:assert/strict";
import {liveState,sessionProgress,type SessionView} from "./session-view.ts";
const base:SessionView={camera:"running",phase:"live",guide:"pip",review:false,levelOk:true,placed:true,seen:true,status:"ready"};
test("camera, review and rest override stale movement state",()=>{
 assert.equal(liveState({...base,camera:"error",status:"active"}),"unavailable");
 assert.equal(liveState({...base,camera:"loading"}),"starting");
 assert.equal(liveState({...base,review:true,status:"active"}),"review");
 assert.equal(liveState({...base,phase:"rest",status:"active"}),"rest");
});
test("guide, phone level, visibility and calibration never show tracking ready",()=>{
 assert.equal(liveState({...base,guide:"big",status:"active"}),"guide");
 assert.equal(liveState({...base,levelOk:false,status:"active"}),"level");
 assert.equal(liveState({...base,placed:false,status:"active"}),"position");
 assert.equal(liveState({...base,seen:false,status:"active"}),"position");
 assert.equal(liveState({...base,status:"wrong-view"}),"position");
 assert.equal(liveState({...base,status:"calibrating"}),"calibrate");
});
test("ready, active and hold are distinct",()=>{
 assert.equal(liveState(base),"ready");
 assert.equal(liveState({...base,status:"active"}),"moving");
 assert.equal(liveState({...base,status:"holding"}),"holding");
});
test("set progress counts completed sets across unilateral rounds",()=>{
 assert.deepEqual(sessionProgress(0,1,3,2,false),{current:1,total:6,completed:0,fraction:0});
 assert.deepEqual(sessionProgress(0,3,3,2,true),{current:3,total:6,completed:3,fraction:.5});
 assert.deepEqual(sessionProgress(1,1,3,2,false),{current:4,total:6,completed:3,fraction:.5});
 assert.deepEqual(sessionProgress(1,3,3,2,true),{current:6,total:6,completed:6,fraction:1});
});
