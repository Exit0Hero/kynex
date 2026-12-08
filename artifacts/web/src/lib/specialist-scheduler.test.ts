import {test} from "node:test";
import assert from "node:assert/strict";
import {SpecialistScheduler,type SpecialistState} from "./specialist-scheduler.ts";
const all:SpecialistState[]=["multi","body","face"].map(kind=>({kind:kind as SpecialistState["kind"],ready:true,busy:false}));
test("all specialist types share one admission, fairly rotated",()=>{
 const s=new SpecialistScheduler();
 assert.deepEqual([0,33,66,99].map(t=>s.admit(t,all)),["multi","body","face","multi"]);
});
test("one outstanding specialist blocks every other specialist",()=>{
 const s=new SpecialistScheduler();
 for(const kind of ["multi","body","face"]){
  assert.equal(s.admit(kind==="multi"?0:kind==="body"?33:66,all.map(a=>({...a,busy:a.kind===kind}))),null);
 }
 assert.equal(s.admit(99,all),"multi");
});
test("slow primary stream pauses specialists; clean cadence recovers",()=>{
 const s=new SpecialistScheduler();
 for(const t of [0,100,200])s.admit(t,all);
 assert.equal(s.admit(300,all),null);
 for(let t=333;t<2300;t+=33)assert.equal(s.admit(t,all),null);
 assert.notEqual(s.admit(2300,all),null);
});
test("missing or unready models are skipped; invalid or duplicate time never admits",()=>{
 const s=new SpecialistScheduler();
 const states=all.map(a=>({...a,ready:a.kind==="face"}));
 assert.equal(s.admit(NaN,states),null);
 assert.equal(s.admit(0,states),"face");
 assert.equal(s.admit(0,states),null);
 assert.equal(s.admit(33,states),"face");
});
test("cold model loads wait for stable primary cadence and share the busy lock",()=>{
 const s=new SpecialistScheduler();
 const cold=all.map(a=>({...a,cold:true}));
 for(let i=0;i<12;i++)assert.equal(s.admit(i*33,cold),null);
 assert.equal(s.admit(12*33,cold),"multi");
 const loading=cold.map(a=>({...a,busy:a.kind==="multi"}));
 assert.equal(s.admit(13*33,loading),null);
 assert.equal(s.admit(14*33,cold),"body");
});
test("a slow interval resets the cold-start stability streak",()=>{
 const s=new SpecialistScheduler();
 const cold=all.map(a=>({...a,cold:true}));
 for(let i=0;i<10;i++)assert.equal(s.admit(i*33,cold),null);
 assert.equal(s.admit(400,cold),null);
 for(let i=1;i<12;i++)assert.equal(s.admit(400+i*33,cold),null);
 assert.equal(s.admit(400+12*33,cold),"multi");
});
