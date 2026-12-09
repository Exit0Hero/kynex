import {test} from "node:test";
import assert from "node:assert/strict";
import {handTarget,handEvidence,wholebodyEvidence,handRelevant} from "./distal-anatomy.ts";
import {SecondarySchedule} from "./movenet-adapter.ts";
import type {Frame,XY} from "./regional-core.ts";
import type {RTMPoint} from "./rtm-adapter.ts";
const point=(x:number,y:number)=>({x,y,z:0,visibility:.95});
function frame():Frame{
 const image=Array.from({length:33},()=>point(.5,.5));
 image[13]=point(.3,.3);image[15]=point(.3,.5);
 image[17]=point(.27,.58);image[19]=point(.29,.61);image[21]=point(.33,.6);
 image[14]=point(.7,.3);image[16]=point(.7,.5);
 image[18]=point(.67,.58);image[20]=point(.69,.61);image[22]=point(.73,.6);
 image[25]=point(.4,.55);image[27]=point(.4,.8);
 image[26]=point(.6,.55);image[28]=point(.6,.8);
 return {t:1234,aspect:1,image,world:[]};
}
function hand():XY[]{
 const p=Array.from({length:21},()=>({x:.3,y:.55}));p[0]={x:.3,y:.5};
 for(const [i,x] of [[1,.26],[5,.275],[9,.3],[13,.325],[17,.35]]){
  for(let j=0;j<4;j++)p[i!+j]={x:x!,y:.55+j*.02};
 }
 return p;
}
const close=(a:number|null,b:number)=>assert.ok(a!==null&&Math.abs(a-b)<1e-6);
test("hand ROI is square in camera pixels and only eligible exercises request it",()=>{
 const f=frame();f.aspect=4/3;const target=handTarget(f,"left")!;
 assert.ok(target);assert.equal(target.side,"left");close(target.crop.width*f.aspect,target.crop.height);
 assert.equal(handRelevant("elbow-flexion"),true);assert.equal(handRelevant("squat"),false);
});
test("cropped, ambiguous, and low-confidence hands do not obtain a target",()=>{
 const f=frame();f.image[16]=point(.31,.51);assert.equal(handTarget(f,"left"),null);
 f.image[16]=point(.7,.5);f.image[17]!.visibility=.1;f.image[19]!.visibility=.1;assert.equal(handTarget(f,"left"),null);
 const edge=frame();edge.image[15]=point(.01,.5);edge.image[17]=point(.01,.58);edge.image[19]=point(.02,.61);edge.image[21]=point(.03,.6);assert.equal(handTarget(edge,"left"),null);
});
test("source-matched hand supplies projected geometry without clinical claims",()=>{
 const e=handEvidence(frame(),"left",hand())!;
 assert.ok(e);assert.equal(e.t,1234);assert.equal(e.clinicalValidated,false);close(e.wristAngle,180);close(e.fingerBend,0);assert.ok(e.pinchRatio!>=0);assert.equal(e.ankleAngle,null);
});
test("wrong wrist, other hand and degenerate palm are rejected; missing finger is not invented",()=>{
 const f=frame(),h=hand();assert.equal(handEvidence(f,"right",h),null);
 f.image[16]=point(.3,.5);assert.equal(handEvidence(f,"left",h),null);
 const short=hand();short[17]=short[5]!;assert.equal(handEvidence(frame(),"left",short),null);
 const missing:Array<XY|null>=hand();missing[7]=null;
 assert.equal(handEvidence(frame(),"left",missing)?.fingerBend,null);
});
test("RTMW foot anatomy uses both toes and heel, rejects wrong-side and low-response observations",()=>{
 const p:Array<RTMPoint|null>=Array(133).fill(null);
 p[17]={x:.4,y:.89,response:.9};p[18]={x:.43,y:.89,response:.9};p[19]={x:.4,y:.81,response:.9};
 hand().forEach((q,i)=>p[91+i]={...q,response:.9});
 const e=wholebodyEvidence(frame(),p);assert.equal(e.length,2);assert.ok(e.every(q=>q.source==="rtmw"&&q.side==="left"&&q.clinicalValidated===false));
 assert.ok(e.some(q=>q.footAxis!==null&&q.ankleAngle!==null));
 p[19]={x:.6,y:.81,response:.9};assert.equal(wholebodyEvidence(frame(),p).length,1);
 p[19]={x:.4,y:.81,response:.2};assert.equal(wholebodyEvidence(frame(),p).length,1);
 assert.deepEqual(wholebodyEvidence(frame(),p.slice(0,17)),[]);
});
test("hand specialist has a cooldown and cannot displace other models continuously",()=>{
 const s=new SecondarySchedule(),a=["hand","lightning","lite"] as const;
 assert.equal(s.choose(a,0),"hand");assert.equal(s.choose(a,800),"lightning");assert.equal(s.choose(a,1600),"lite");assert.notEqual(s.choose(a,3999),"hand");assert.equal(s.choose(a,4000),"hand");
 assert.equal(s.choose(["hand"],4500),null);s.reset();assert.equal(s.choose(a,0),"hand");
});
