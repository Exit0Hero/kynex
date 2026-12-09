import {test} from "node:test";
import assert from "node:assert/strict";
import {decodeRTM,subjectCrop,projectRTM,normalizeRTM,WHOLEBODY_REGIONS} from "./rtm-adapter.ts";
import {SecondarySchedule} from "./movenet-adapter.ts";
import type {Frame} from "./regional-core.ts";
function axes(n:number){
 const x=new Float32Array(n*384),y=new Float32Array(n*512);
 for(let i=0;i<n;i++){x[i*384+192]=.9;y[i*512+256]=.8;}
 return [{dims:[1,n,384],data:x},{dims:[1,n,512],data:y}];
}
const roi={x:.2,y:.1,width:.6,height:.8};
test("SimCC uses shape not output order and maps into original camera coordinates",()=>{
 const p=decodeRTM("rtmpose",axes(17).reverse(),roi);
 assert.equal(p.length,17);assert.ok(Math.abs(p[0]!.x-.5)<1e-8);assert.ok(Math.abs(p[0]!.y-.5)<1e-8);
 assert.ok(Math.abs(p[0]!.response-.8)<1e-6);
 const b=projectRTM(p);assert.equal(b.length,33);assert.ok(Number.isNaN(b[11]!.z));assert.equal(b[31]!.visibility,0);
});
test("133-point layout retained, no invented non-body joints",()=>{
 const p=decodeRTM("rtmw",axes(133),roi);
 assert.equal(p.length,133);
 assert.deepEqual(Object.values(WHOLEBODY_REGIONS).map(([a,b])=>b-a),[17,6,68,21,21]);
 assert.equal(projectRTM(p).filter(p=>p.visibility!>0).length,17);
});
test("wrong shapes, NaN, empty axes, and padded offscreen coordinates are rejected",()=>{
 assert.throws(()=>decodeRTM("rtmw",axes(17),roi));
 const a=axes(17);a[0]!.data[0]=NaN;a[1]!.data.fill(0,512,1024);
 const p=decodeRTM("rtmpose",a,roi);assert.equal(p[0],null);assert.equal(p[1],null);
 assert.ok(decodeRTM("rtmpose",axes(17),{x:-1,y:0,width:.5,height:1}).every(p=>p===null));
});
test("subject ROI preserves pixel aspect and requires reliable torso",()=>{
 const image=Array.from({length:33},()=>({x:.5,y:.5,z:0,visibility:.9}));
 image[11]!.x=.4;image[12]!.x=.6;image[11]!.y=image[12]!.y=.3;
 image[23]!.y=image[24]!.y=.6;image[0]!.y=.1;image[27]!.y=image[28]!.y=.9;
 const f:Frame={t:0,aspect:4/3,image,world:[]};const r=subjectCrop(f)!;
 assert.ok(r&&Math.abs(r.width*f.aspect/r.height-.75)<1e-9);
 image[11]!.visibility=0;assert.equal(subjectCrop(f),null);
});
test("RGB normalization uses planar float32 channels",()=>{
 const n=192*256;const rgba=new Uint8Array(n*4);rgba[0]=255;rgba[1]=128;rgba[2]=0;
 const x=normalizeRTM(rgba);assert.equal(x.length,n*3);
 assert.ok(Math.abs(x[0]!-(255-123.675)/58.395)<1e-6);
 assert.ok(Math.abs(x[n]!-(128-116.28)/57.12)<1e-6);
 assert.ok(Math.abs(x[n*2]!+103.53/57.375)<1e-6);
});
test("RTM verification and whole-body sampling are rate limited, existing models remain available",()=>{
 const s=new SecondarySchedule(),a=["rtmpose","rtmw","lightning","lite"] as const;
 assert.equal(s.choose(a,0),"rtmpose");s.observe("rtmpose",10,0);
 assert.equal(s.choose(a,800),"rtmw");assert.equal(s.choose(a,1600),"lightning");
 assert.equal(s.choose(a,8000),"rtmpose");s.observe("rtmpose",10,3);
 assert.notEqual(s.choose(a,8800),"rtmw");
 assert.equal(s.choose(a,32000),"rtmpose");s.observe("rtmpose",10,0);
 assert.equal(s.choose(a,32800),"rtmw");
 s.clearEvidence();assert.notEqual(s.choose(a,64000),"rtmw");
});
