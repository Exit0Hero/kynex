import {test} from "node:test";
import assert from "node:assert/strict";
import {visibleJoint,drawCoachJoints} from "./coach-overlay.ts";
test("only confidently visible in-frame points can render",()=>{
 const p={x:.5,y:.5,visibility:.9,presence:.9};
 assert.equal(visibleJoint(p),true);
 for(const change of [{x:1.01},{y:-.01},{visibility:.59},{presence:.59},{visibility:NaN},{presence:Infinity},{x:NaN},{visibility:undefined}]) assert.equal(visibleJoint({...p,...change}),false);
 assert.equal(visibleJoint({x:.5,y:.5,visibility:.9}),true);
});

test("cropped joints stay hidden but disagreement alone does not erase a visible primary joint",()=>{
 const p={x:.5,y:.5,visibility:.9,presence:.9};
 const smooth=Array.from({length:33},(_,i)=>({...p,x:i/34}));
 const raw=smooth.map(q=>({...q}));
 raw[27]!.y=1.02;
 const arcs:number[]=[];
 const noop=()=>{};
 const ctx={save:noop,restore:noop,setLineDash:noop,beginPath:noop,moveTo:noop,lineTo:noop,stroke:noop,fill:noop,arc:(x:number)=>arcs.push(x)} as unknown as CanvasRenderingContext2D;
 drawCoachJoints(ctx,smooth,raw,q=>q,300,"good",[],{t:0,agreed:0,compared:1,disagreed:1,status:"compared",points:[{id:13,point:smooth[13]!,state:"disagreed"}]});
 assert.ok(!arcs.includes(smooth[27]!.x));
 assert.ok(arcs.includes(smooth[13]!.x));
 assert.ok(arcs.includes(smooth[11]!.x));
});

test("frame-aligned consensus corrects the visual joint without modifying input",()=>{
 const p={x:.5,y:.5,visibility:.9,presence:.9};
 const raw=Array.from({length:33},(_,i)=>({...p,x:i/34}));
 const smooth=raw.map(q=>({...q}));smooth[13]!.x+=.005;
 const arcs:number[]=[];const noop=()=>{};
 const ctx={save:noop,restore:noop,setLineDash:noop,beginPath:noop,moveTo:noop,lineTo:noop,stroke:noop,fill:noop,arc:(x:number)=>arcs.push(x)} as unknown as CanvasRenderingContext2D;
 const original=smooth[13]!.x;
 drawCoachJoints(ctx,smooth,raw,q=>q,300,"good",[],{t:0,agreed:1,compared:1,disagreed:0,status:"compared",points:[{id:13,point:{x:raw[13]!.x+.004,y:raw[13]!.y},state:"agreed",independent:true}]});
 assert.ok(arcs.some(x=>Math.abs(x-original-.004)<1e-9));assert.equal(smooth[13]!.x,original);
 arcs.length=0;
 drawCoachJoints(ctx,smooth,raw,q=>q,300,"good",[],{t:0,agreed:1,compared:1,disagreed:0,status:"compared",points:[{id:13,point:{x:raw[13]!.x+.004,y:raw[13]!.y},state:"agreed",independent:false}]});
 assert.ok(arcs.includes(original));
});
