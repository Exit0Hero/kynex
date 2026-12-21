import { test } from "node:test";
import assert from "node:assert/strict";
import { sessionEvidence, SessionEvidenceWindow, SESSION_WINDOW, POSE_IDS } from "./session-intelligence.ts";
const frame = (t=10) => ({t,aspect:2,image:Array.from({length:33},()=>({x:.5,y:.5,z:0,visibility:1})),world:[]});
test("selected native and checked points agree; no mutation",()=>{
 const a=frame(),b=frame();const original=JSON.stringify(a);
 const f=sessionEvidence(0,0,"squat",10,640,320,a,b);
 assert.equal(f.anatomy[0]?.points.length,33);assert.ok(f.anatomy[0]?.points.every(p=>p.status==="observed"));assert.equal(JSON.stringify(a),original);
});
test("missing, stale or unconfirmed primary withheld",()=>{
 const a=frame();
 for(const [b,w,h] of [[null,640,320],[frame(11),640,320],[a,0,320],[a,320,640]] as const)
   assert.equal(sessionEvidence(0,0,"squat",10,w,h,a,b).anatomy.length,0);
});
test("weak, off-frame, substituted and nonfinite joints withheld",()=>{
 const a=frame(),b=frame();a.image[11]!.visibility=.3;b.image[12]!.x=.6;a.image[13]!.x=NaN;b.image[14]!.y=2;
 const f=sessionEvidence(0,0,"squat",10,640,320,a,b);
 assert.equal(f.anatomy[0]?.points.filter(p=>p.status==="uncertain").length,4);
});
test("window keeps loss explicit; cadence, bounds, context resets",()=>{
 const w=new SessionEvidenceWindow();const add=(t:number,ctx="side",good=true)=>w.add(ctx,"squat",t,640,320,good?frame(t):null,good?frame(t):null);
 assert.equal(add(0)?.length,1);assert.equal(add(50,"side",false),null);
 let report:ReturnType<typeof add>=null;
 for(let t=100;t<=4000;t+=50){const r=add(t);if(r)report=r;}
 assert.equal(report?.length,SESSION_WINDOW);
 const g=report?.[0]?.generation;
 assert.equal(add(4100,"front")?.length,1);assert.notEqual(add(4500,"front")?.[0]?.generation,g);
 assert.equal(add(4400,"front")?.length,1);
});
test("missing callback remains in a continuous context; no bridge",()=>{
 const w=new SessionEvidenceWindow();let report:ReturnType<typeof w.add>=null;
 for(let t=0;t<=1000;t+=100){const a=t===500?null:frame(t);const r=w.add("side","squat",t,640,320,a,a);if(r)report=r;}
 assert.equal(report?.length,11);assert.equal(report?.[5]?.anatomy.length,0);
});

test("all 33 image IDs unique, with separate guard-checked world coordinates",()=>{
 const a=frame(),b=frame();const world=a.image.map(p=>({...p,z:1}));
 const f=sessionEvidence(0,0,"squat",10,640,320,{...a,world},{...b,world:world.map(p=>({...p}))});
 assert.equal(new Set(POSE_IDS).size,33);
 assert.equal(f.anatomy[0]?.points.length,66);
 assert.equal(f.anatomy[0]?.points.filter(p=>p.space==="world-metric-hip-centred"&&p.status==="observed").length,33);
});
test("world output never survives an uncertain image anchor",()=>{
 const a=frame(),b=frame();a.image[11]!.visibility=.1;
 const w=frame().image;const f=sessionEvidence(0,0,"squat",10,640,320,{...a,world:w},{...b,world:w});
 assert.equal(f.anatomy[0]?.points.find(p=>p.id==="body.left_shoulder"&&p.space==="world-metric-hip-centred")?.status,"uncertain");
});
test("explicit suspect flags withhold even unchanged, high-visibility native and world points",()=>{
 const a=frame(),b=frame();const world=a.image.map(p=>({...p,z:1}));
 const native={...a,world,suspect:[11]},checked={...b,world:world.map(p=>({...p})),suspect:[12]};
 const f=sessionEvidence(0,0,"squat",10,640,320,native,checked);
 assert.equal(f.anatomy[0]?.points.filter(p=>p.status==="uncertain").length,4);
});
