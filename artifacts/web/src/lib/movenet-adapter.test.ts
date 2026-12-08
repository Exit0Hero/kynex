import {test} from "node:test";
import assert from "node:assert/strict";
import {decodeMoveNet,letterbox,COCO_TO_MEDIAPIPE,SecondarySchedule} from "./movenet-adapter.ts";
test("COCO mapping and landscape padding are exact",()=>{
 const b=letterbox(640,480,192);assert.deepEqual(b,{size:192,x:0,y:24,width:192,height:144});
 const v=new Float32Array(51);for(let i=0;i<17;i++){v[i*3]=.5;v[i*3+1]=.25;v[i*3+2]=.9;}
 const p=decodeMoveNet(v,b);assert.equal(p.length,33);
 for(const i of COCO_TO_MEDIAPIPE){assert.equal(p[i]!.x,.25);assert.equal(p[i]!.y,.5);assert.ok(Number.isNaN(p[i]!.z));}
 assert.equal(p[31]!.visibility,0);assert.ok(Number.isNaN(p[31]!.x));
});
test("portrait padding, invalid scores and malformed shapes are rejected",()=>{
 const b=letterbox(480,640,256);assert.equal(b.x,32);const v=new Float32Array(51);v.fill(.5);v[1]=0;v[5]=NaN;
 const p=decodeMoveNet(v,b);assert.equal(p[0]!.visibility,0);assert.equal(p[2]!.visibility,0);assert.equal(p[5]!.x,.5);
 assert.throws(()=>decodeMoveNet([0,0,0],b));assert.throws(()=>letterbox(0,10,192));
});
test("alternate independent verifier and Lite; escalate with cooldown only",()=>{
 const s=new SecondarySchedule(),a=["lite","lightning","thunder"] as const;
 assert.equal(s.choose(a,0),"lightning");assert.equal(s.choose(a,800),"lite");
 s.observe("lightning",3,3);assert.equal(s.choose(a,1600),"lightning");
 s.observe("lightning",8,2);assert.equal(s.choose(a,2400),"thunder");
 s.observe("lightning",8,4);assert.equal(s.choose(a,3200),"lightning");
 assert.equal(s.choose(a,4000),"lite");assert.equal(s.choose(a,12400),"thunder");
 s.reset();assert.equal(s.choose(["lite"],0),"lite");assert.equal(s.choose([],0),null);
});
test("Heavy is on-demand after disputed Thunder, not a routine model or queued cooldown task",()=>{
 const s=new SecondarySchedule(),a=["lite","lightning","thunder","heavy"] as const;
 assert.equal(s.choose(a,0),"lightning");
 s.observe("lightning",8,3);
 assert.equal(s.choose(a,800),"thunder");
 s.observe("thunder",8,1);assert.notEqual(s.choose(a,1600),"heavy");
 s.observe("thunder",8,3);assert.equal(s.choose(a,2400),"heavy");
 s.observe("thunder",8,3);assert.notEqual(s.choose(a,3200),"heavy");
 assert.notEqual(s.choose(a,33000),"heavy");
 s.observe("thunder",8,3);assert.equal(s.choose(a,34000),"heavy");
 s.observe("thunder",8,3);s.clearEvidence();
 assert.notEqual(s.choose(a,65000),"heavy");
 assert.equal(new SecondarySchedule().choose(["heavy"],0),null);
});
