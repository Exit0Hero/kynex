import {test} from "node:test";
import assert from "node:assert/strict";
import {researchDrawJoint} from "./research-display.ts";
const pose=(t=1,visibility=.9)=>({t,aspect:4/3,image:Array.from({length:33},()=>({x:.5,y:.5,z:0,visibility,presence:.9})),world:[]});
test("same-frame observed smoothed point used normally",()=>{const p=pose(), d=pose();d.image[25]!.x=.48;assert.equal(researchDrawJoint(d,p,p,25)?.point,d.image[25]);});
test("hidden smoother point falls back only to reliable checked native point",()=>{const p=pose(),d=pose();d.image[25]!.visibility=0;const r=researchDrawJoint(d,p,p,25);assert.equal(r?.point,p.image[25]);assert.equal(r?.nativeFallback,true);});
test("guard rejection, changed coordinate and occlusion cannot be restored",()=>{const p=pose(),q=pose();q.image[25]!.visibility=0;assert.equal(researchDrawJoint(p,q,p,25),null);q.image[25]!.visibility=.9;q.image[25]!.x=.6;assert.equal(researchDrawJoint(p,q,p,25),null);p.image[25]!.presence=.1;assert.equal(researchDrawJoint(p,p,p,25),null);});
test("stale or missing primary, off-frame and missing joint withheld",()=>{const p=pose();assert.equal(researchDrawJoint(p,p,pose(2),25),null);assert.equal(researchDrawJoint(p,p,null,25),null);p.image[25]!.x=1.2;assert.equal(researchDrawJoint(p,p,p,25),null);assert.equal(researchDrawJoint(p,p,p,33),null);});
test("low visibility can preserve an already drawable point but never recover a hidden smoother",()=>{const p=pose(1,.4),d=pose(1,.4);assert.equal(researchDrawJoint(d,p,p,25)?.nativeFallback,false);d.image[25]!.visibility=0;assert.equal(researchDrawJoint(d,p,p,25),null);});
test("stale display point is not used; native fallback has same capture only",()=>{const p=pose(2),d=pose(1);assert.equal(researchDrawJoint(d,p,p,25)?.nativeFallback,true);});
test("fast reach limits trailing only with strong matching evidence, without changing measurements",()=>{
  for(const i of [0,7,8,11,12,13,14,15,16,23,24,25,26,27,28,31,32]){
    const p=pose(),d=pose();
    d.image[i]!.x=.2;
    const shown=researchDrawJoint(d,p,p,i)!;
    assert.ok(Math.abs(shown.point.x-([15,16,27,28].includes(i)?.4925:.4775))<1e-6);
    assert.equal(p.image[i]!.x,.5);
    assert.equal(d.image[i]!.x,.2);
    p.image[i]!.visibility=.4;
    assert.equal(researchDrawJoint(d,p,p,i)?.point.x,.2);
  }
});
