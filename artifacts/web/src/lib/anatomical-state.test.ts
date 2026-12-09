import {test} from "node:test";
import assert from "node:assert/strict";
import {anatomicalSnapshot,alignedDistal,type DistalSample} from "./anatomical-state.ts";
import type {Frame} from "./regional-core.ts";
import type {Consensus} from "./multi-model.ts";
import type {FusionFrame} from "./regional-fusion.ts";
const p=(x:number,y:number)=>({x,y,z:0,visibility:.95});
function frame(t=1000):Frame{
 const image=Array.from({length:33},()=>p(.5,.5));
 for(const [i,x,y] of [[0,.5,.12],[7,.46,.15],[8,.54,.15],[11,.4,.3],[12,.6,.3],[13,.3,.42],[14,.7,.42],[15,.25,.55],[16,.75,.55],[17,.23,.59],[19,.25,.61],[21,.27,.59],[23,.43,.6],[24,.57,.6],[25,.43,.75],[26,.57,.75],[27,.43,.9],[28,.57,.9],[29,.43,.93],[30,.57,.93],[31,.40,.95],[32,.60,.95]])image[i!]=p(x!,y!);
 return {t,aspect:1,image,world:[]};
}
function agree(f:Frame,dx=.003,dispute=false):Consensus{return {t:f.t,status:"compared",agreed:dispute?0:1,compared:1,disagreed:dispute?1:0,points:[{id:13,point:{x:f.image[13]!.x+dx,y:f.image[13]!.y},state:dispute?"disagreed":"agreed",independent:!dispute}]};}
function crop(f:Frame,dx=.004):FusionFrame{return {t:f.t,matched:1,blended:1,rejected:0,points:[{id:13,point:{x:f.image[13]!.x+dx,y:f.image[13]!.y},source:"blended"}]};}
const get=(s:ReturnType<typeof anatomicalSnapshot>,id:number)=>s.points.find(p=>p.id===id);
test("one correction per joint, independent evidence takes precedence over crop",()=>{
 const f=frame(),before=JSON.stringify(f);
 const s=anatomicalSnapshot(f,agree(f),crop(f),null);
 assert.equal(get(s,13)?.source,"independent-pose");assert.ok(Math.abs(get(s,13)!.point.x-.303)<1e-9);
 assert.equal(JSON.stringify(f),before);assert.equal(s.clinicalValidated,false);
 assert.equal(get(anatomicalSnapshot(f,null,crop(f),null),13)?.source,"regional-crop");
});
test("disagreement, stale evidence and invisible joints cannot corrupt primary geometry",()=>{
 const f=frame();const s=anatomicalSnapshot(f,agree(f,.01,true),crop(f),null);
 assert.equal(get(s,13)?.source,"primary");assert.equal(get(s,13)?.disputed,true);
 const old=frame(999);assert.equal(get(anatomicalSnapshot(f,agree(old),crop(old),null),13)?.source,"primary");
 f.image[13]!.visibility=0;assert.equal(get(anatomicalSnapshot(f,agree(f),crop(f),null),13),undefined);
});
test("joint correction capped and short-edge distortion reverts candidate",()=>{
 const f=frame();f.image[13]=p(.39,.31);
 const c=agree(f,-.1);assert.equal(get(anatomicalSnapshot(f,c,null,null),13)?.source,"primary");
 const g=frame();const q=get(anatomicalSnapshot(g,agree(g,.2),null,null),13)!;
 assert.ok(Math.abs(q.point.x-q.primary.x)<=.3*.025+1e-8);
});
test("distal evidence retains its source timestamp, expires and rejects local motion",()=>{
 const f=frame();const sample:DistalSample={source:f,evidence:{source:"hand",t:f.t,side:"left",wristAngle:170,fingerBend:5,pinchRatio:1,footAxis:null,ankleAngle:null,clinicalValidated:false}};
 assert.equal(alignedDistal(frame(1100),sample),true);
 const s=anatomicalSnapshot(frame(1100),null,null,null,[sample]);assert.equal(s.distal[0]?.t,1000);
 assert.equal(alignedDistal(frame(1181),sample),false);assert.equal(alignedDistal(frame(999),sample),false);
 const changed=frame(1100);changed.image[19]!.x+=.05;assert.equal(alignedDistal(changed,sample),false);
 changed.image[19]!.x-=.05;changed.aspect=1.2;assert.equal(alignedDistal(changed,sample),false);
});
