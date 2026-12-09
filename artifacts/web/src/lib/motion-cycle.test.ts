import {test} from "node:test";
import assert from "node:assert/strict";
import {MotionCycle,SQUAT_CYCLE,ANGLE_CYCLE,type Verification} from "./motion-cycle.ts";
const sample=(t:number,value:number|null,verification:Verification="primary",compensation:boolean|null=null,aspect=1)=>({t,value,verification,compensation,aspect});
function neutral(s:MotionCycle,t=0){for(let i=0;i<=3;i++)s.update(sample(t+i*50,0));}
function cycle(s:MotionCycle,t:number,amplitude:number,dispute=false){
 let out=s.update(sample(t,0));
 for(let i=1;i<=12;i++)out=s.update(sample(t+i*100,amplitude*Math.sin(Math.PI*i/12),dispute&&i===5?"disputed":i===6?"corroborated":"primary",i===7));
 for(let i=13;i<=16;i++)out=s.update(sample(t+i*100,0));
 return out;
}
test("a complete excursion and settled return counts exactly once",()=>{
 const s=new MotionCycle(SQUAT_CYCLE);neutral(s);const out=cycle(s,200,.2);
 assert.equal(out.total,1);assert.equal(out.positive,1);assert.equal(out.phase,"ready");assert.ok(out.lastCycle!.peak>=.19);
 assert.equal(s.update(sample(1850,0)).total,1);assert.equal(out.clinicalValidated,false);
});
test("positive and negative angular movements are counted separately",()=>{
 const s=new MotionCycle(ANGLE_CYCLE);neutral(s);assert.equal(cycle(s,200,25).total,1);
 const out=cycle(s,1850,-25);assert.equal(out.total,2);assert.equal(out.negative,1);assert.equal(out.lastCycle!.direction,-1);
});
test("partial excursion, one-frame spike and motion without starting reference never count",()=>{
 const s=new MotionCycle(SQUAT_CYCLE);neutral(s);assert.equal(cycle(s,200,.09).total,0);
 s.update(sample(1850,.25));s.update(sample(1900,0));assert.equal(s.update(sample(2050,0)).total,0);
 const u=new MotionCycle(SQUAT_CYCLE);u.update(sample(0,.2));assert.equal(u.update(sample(100,.2)).phase,"reference");
});
test("disagreement annotates the cycle but does not reset valid primary motion",()=>{
 const s=new MotionCycle(ANGLE_CYCLE);neutral(s);const out=cycle(s,200,30,true);
 assert.equal(out.total,1);assert.equal(out.lastCycle!.disputed,1);assert.equal(out.lastCycle!.corroborated,1);assert.equal(out.lastCycle!.compensationObserved,true);
});
test("missing, duplicate, rotated or stalled frames cannot complete partial cycles",()=>{
 for(const bad of [null,sample(400,0),sample(450,0,"primary",null,1.2),sample(900,0)]){
  const s=new MotionCycle(ANGLE_CYCLE);neutral(s);s.update(sample(200,8));s.update(sample(300,20));s.update(sample(400,25));s.update(bad);
  assert.equal(s.update(sample(1000,0)).total,0);
 }
});
test("a completed count survives interruption, but the unfinished movement is discarded",()=>{
 const s=new MotionCycle(ANGLE_CYCLE);neutral(s);cycle(s,200,25);s.update(sample(1850,15));s.update(sample(1950,25));
 assert.equal(s.update(null).total,1);assert.equal(s.update(sample(2000,0)).phase,"reference");s.reset();assert.equal(s.update(null).total,0);
});
test("movement phases progress through initiation, excursion, return and settling",()=>{
 const s=new MotionCycle(ANGLE_CYCLE);neutral(s);
 assert.equal(s.update(sample(200,6)).phase,"initiating");assert.equal(s.update(sample(300,15)).phase,"outbound");
 assert.equal(s.update(sample(400,15)).phase,"turnaround");assert.equal(s.update(sample(500,8)).phase,"returning");
 assert.equal(s.update(sample(600,2)).phase,"settling");
});
test("sign reversal without observing neutral cannot count as a completed cycle",()=>{
 const s=new MotionCycle(ANGLE_CYCLE);neutral(s);s.update(sample(200,8));s.update(sample(300,20));s.update(sample(400,25));
 assert.equal(s.update(sample(500,-20)).phase,"reference");assert.equal(s.update(sample(600,0)).total,0);
});
test("isolated peak spike during otherwise shallow excursion cannot count",()=>{
 const s=new MotionCycle(ANGLE_CYCLE);neutral(s);
 for(const [t,v] of [[200,6],[300,7],[400,7],[500,25],[600,8],[700,6],[800,4],[900,2],[1000,0],[1100,0]])s.update(sample(t!,v!));
 assert.equal(s.update(sample(1200,0)).total,0);
});
test("one extreme spike inside a valid excursion cannot inflate completed peak",()=>{
 const s=new MotionCycle(ANGLE_CYCLE);neutral(s);
 for(const [t,v] of [[200,6],[300,16],[400,20],[500,90],[600,20],[700,16],[800,8],[900,0],[1000,0],[1100,0]])s.update(sample(t!,v!));
 const c=s.update(sample(1200,0)).lastCycle!;assert.equal(c.peak,20);assert.equal(c.compensationObserved,null);assert.equal(c.compensationAssessed,0);
});
test("sparse peak observations do not imply sustained peak evidence",()=>{
 const s=new MotionCycle(ANGLE_CYCLE);neutral(s);
 for(const [t,v] of [[200,6],[300,7],[400,20],[600,20],[700,7],[800,5],[900,0],[1000,0],[1100,0]])s.update(sample(t!,v!));
 assert.equal(s.update(sample(1200,0)).total,0);
});
test("a stable intermediate excursion is holding rather than outbound",()=>{
 const s=new MotionCycle(ANGLE_CYCLE);neutral(s);
 for(const [t,v] of [[200,6],[300,20],[400,20],[500,10]])s.update(sample(t!,v!));
 assert.equal(s.update(sample(600,10)).phase,"holding");
});
test("observed absence is distinct from unassessed compensation",()=>{
 const s=new MotionCycle(ANGLE_CYCLE);neutral(s);
 for(const [t,v] of [[200,6],[300,20],[400,20],[500,20],[600,10],[700,5],[800,0],[900,0],[1000,0]])s.update(sample(t!,v!,"primary",t===400?false:null));
 const c=s.update(sample(1100,0)).lastCycle!;assert.equal(c.compensationObserved,false);assert.equal(c.compensationAssessed,1);
});
