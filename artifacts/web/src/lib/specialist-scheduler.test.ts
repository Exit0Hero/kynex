import {test} from "node:test";
import assert from "node:assert/strict";
import {SpecialistScheduler,type SpecialistState} from "./specialist-scheduler.ts";
const all:SpecialistState[]=["multi","body","face"].map(kind=>({kind:kind as SpecialistState["kind"],ready:true,busy:false}));
function step(s:SpecialistScheduler,t:number,states=all,cost=25){const a=s.admit(t,states);s.observePrimary(t,cost);return a;}
function warm(s:SpecialistScheduler,states=all){for(let i=0;i<12;i++)assert.equal(step(s,i*33,states),null);}
test("warm-up and fair rotation",()=>{
 const s=new SpecialistScheduler();warm(s);assert.deepEqual([396,429,462,495].map(t=>step(s,t)),["multi","body","face","multi"]);
});
test("one outstanding specialist blocks every other model",()=>{
 const s=new SpecialistScheduler();warm(s);for(let i=0;i<3;i++)assert.equal(step(s,396+i*33,all.map((a,j)=>({...a,busy:i===j}))),null);
 assert.equal(step(s,495),"multi");
});
test("a 20 fps stream never starts optional models",()=>{
 const s=new SpecialistScheduler();for(let i=0;i<100;i++)assert.equal(step(s,i*50),null);
});
test("fast cadence alone is insufficient if primary processing exceeds budget",()=>{
 const s=new SpecialistScheduler();for(let i=0;i<100;i++)assert.equal(step(s,i*33,all,45),null);
});
test("severe gap suspends optional work until cooldown and warm-up",()=>{
 const s=new SpecialistScheduler();warm(s);assert.equal(step(s,396),"multi");assert.equal(step(s,500),null);
 for(let t=533;t<2500;t+=33)assert.equal(step(s,t),null);
 assert.equal(step(s,2513),"body");
});
test("severe processing time suspends optional work even with fast timestamps",()=>{
 const s=new SpecialistScheduler();warm(s);assert.equal(step(s,396,all,90),"multi");
 for(let t=429;t<2396;t+=33)assert.equal(step(s,t),null);
 assert.equal(step(s,2410),"body");
});
test("missing measurements cannot authorize model work",()=>{
 const s=new SpecialistScheduler();for(let i=0;i<100;i++)assert.equal(s.admit(i*33,all),null);
});
test("cold starts obey the same health and busy rules",()=>{
 const s=new SpecialistScheduler();const cold=all.map(a=>({...a,cold:true}));warm(s,cold);assert.equal(step(s,396,cold),"multi");
 assert.equal(step(s,429,cold.map(a=>({...a,busy:a.kind==="multi"}))),null);assert.equal(step(s,462,cold),"body");
});
test("invalid timestamps and stale or repeated observations are ignored",()=>{
 const s=new SpecialistScheduler();const states=all.map(a=>({...a,ready:a.kind==="face"}));warm(s,states);
 assert.equal(s.admit(NaN,states),null);assert.equal(s.admit(396,states),"face");s.observePrimary(396,25);s.observePrimary(396,100);s.observePrimary(363,100);
 assert.equal(s.admit(396,states),null);assert.equal(step(s,429,states),"face");
});
