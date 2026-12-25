import assert from "node:assert/strict";
import { test } from "node:test";
import { SubjectContinuity } from "./subject-continuity.ts";
function frame(t:number, dx=0) {
  const image=Array.from({length:33},()=>({x:.5+dx,y:.5,z:0,visibility:.9,presence:.9}));
  for(const [i,x,y] of [[11,.45,.3],[12,.55,.3],[23,.45,.6],[24,.55,.6]] as const)
    image[i]={x:x+dx,y,z:0,visibility:.9,presence:.9};
  return {t,aspect:4/3,image,world:image.map(p=>({...p}))};
}
test("one subject follows normal motion",()=>{
  const g=new SubjectContinuity();const a=frame(0),b=frame(33,.05);
  assert.equal(g.select([a]),a);assert.equal(g.select([b]),b);
});
test("multiple subjects are rejected regardless of order and distance",()=>{
  const g=new SubjectContinuity();assert.equal(g.select([frame(0),frame(0,.3)]),null);
  const a=frame(33);assert.equal(g.select([a]),a);
  assert.equal(g.select([frame(66),frame(66,.3)]),null);
  assert.equal(g.select([frame(99,.3),frame(99)]),null);
});
test("recovery requires three consistent observations after ambiguity",()=>{
  const g=new SubjectContinuity();g.select([frame(0)]);g.select([]);
  assert.equal(g.select([frame(33)]),null);assert.equal(g.select([frame(66)]),null);
  const a=frame(99);assert.equal(g.select([a]),a);
});
test("a distant replacement cannot extend or move the lock",()=>{
  const g=new SubjectContinuity();g.select([frame(0)]);
  for(let t=33;t<1000;t+=33)assert.equal(g.select([frame(t,.35)]),null);
  assert.equal(g.select([frame(1000)]),null);
  assert.equal(g.select([frame(1033)]),null);const a=frame(1066);assert.equal(g.select([a]),a);
});
test("side view can use a single observed shoulder and hip",()=>{
  const g=new SubjectContinuity(),a=frame(0);a.image[11]!.visibility=0;a.image[23]!.presence=0;
  assert.equal(g.select([a]),a);
});
test("malformed poses and invalid timestamps are rejected",()=>{
  const g=new SubjectContinuity(),a=frame(0);a.world[15]!.x=NaN;
  assert.equal(g.select([a]),null);
  const b=frame(0);assert.equal(g.select([b]),b);
  assert.equal(g.select([frame(0)]),null);
  const c=frame(33);c.aspect=NaN;assert.equal(g.select([c]),null);
});
test("long gap must reacquire without immediately counting",()=>{
  const g=new SubjectContinuity();g.select([frame(0)]);
  assert.equal(g.select([frame(1100)]),null);
  assert.equal(g.select([frame(1133)]),null);
  const a=frame(1166);assert.equal(g.select([a]),a);
});

test("strict multi-person recovery expires from last accepted frame",()=>{
  const g=new SubjectContinuity({multiple:"continuity",strictRecovery:true});
  g.select([frame(0)]);
  for(const t of [2100,2133,2166,2200]) assert.equal(g.select([frame(t),frame(t,.35)]),null);
});
test("strict reacquisition cannot bridge a missing frame",()=>{
  const g=new SubjectContinuity({multiple:"continuity",strictRecovery:true});
  g.select([frame(0)]);
  assert.equal(g.select([frame(1000,.35)]),null);
  assert.equal(g.select([frame(1500,.35)]),null);
  g.select([]);
  assert.equal(g.select([frame(2000,.35)]),null);
  assert.equal(g.select([frame(2500,.35)]),null);
  const a=frame(3000,.35);assert.equal(g.select([a]),a);assert.equal(g.needsReadiness,true);
});
test("strict mode keeps clearly separated continuous subject and rejects overlap",()=>{
 const g=new SubjectContinuity({multiple:"continuity",strictRecovery:true});
 const a=frame(0);assert.equal(g.select([a]),a);
 const b=frame(33);assert.equal(g.select([frame(33,.35),b]),b);
 assert.equal(g.select([frame(66,.02),frame(66)]),null);
});
test("brief resume (24 Dec 2026 criteria): same lock back within 1.5 s needs no readiness; longer, elsewhere or off still does",()=>{
  const lockThenLose=(g:SubjectContinuity,gapMs:number,dx=0)=>{
    for(let t=0;t<=330;t+=33)g.select([frame(t)]);
    for(let t=363;t<330+gapMs;t+=33)g.select([]);
    const t1=330+gapMs;let out=null;
    for(let k=0;k<3;k++){out=g.select([frame(t1+k*33,dx)]);}
    return out;
  };
  let g=new SubjectContinuity({briefResume:true});
  assert.ok(lockThenLose(g,1100));assert.equal(g.needsReadiness,false);assert.equal(g.briefResumed,true);
  g=new SubjectContinuity({briefResume:true});
  assert.ok(lockThenLose(g,1600));assert.equal(g.needsReadiness,true);assert.equal(g.briefResumed,false);
  g=new SubjectContinuity();
  assert.ok(lockThenLose(g,1100));assert.equal(g.needsReadiness,true,"off by default: unchanged");
  g=new SubjectContinuity({briefResume:true});
  lockThenLose(g,1100,.35);assert.equal(g.briefResumed,false,"a person elsewhere is never a brief resume");
});

// IL attempt 1 (25 Dec 2026, docs/camera-evidence/2026-12-25_identity-p0-investigation.md). Option off by default; unwired.
test("IL off: a second person nearby never sets held", () => {
  const g = new SubjectContinuity({ multiple: "continuity" });
  for (let k = 0; k < 10; k++) g.select([frame(k * 66)]);
  g.select([frame(700), frame(700, 0.12)]);
  assert.equal(g.held, false);
});
test("IL on: someone within 1.5 torso lengths holds; the next single body stays held (occlusion); 1.5 s alone releases with readiness", () => {
  const g = new SubjectContinuity({ multiple: "continuity", identityLock: true });
  for (let k = 0; k < 20; k++) g.select([frame(k * 66)]);
  assert.equal(g.held, false);
  g.select([frame(1400), frame(1400, 0.25)]); // 0.83 torso lengths apart: kept, but near
  assert.equal(g.held, true); assert.equal(g.holdReason, "T1-near");
  g.select([frame(1466)]);
  assert.equal(g.held, true); assert.equal(g.holdReason, "T2-occlusion");
  let released = false;
  for (let t = 2500; t <= 4500; t += 66) { g.select([frame(t)]); if (!g.held) { released = true; assert.equal(g.needsReadiness, true); break; } }
  assert.equal(released, true);
});
