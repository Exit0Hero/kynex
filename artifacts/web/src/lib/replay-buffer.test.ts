import {test} from "node:test";
import assert from "node:assert/strict";
import {ReplayBuffer} from "./replay-buffer.ts";
import type {ReplayFrame} from "./replay.ts";
function frame(t:number):ReplayFrame{return {pose:{t,aspect:1,image:[],world:[]},pic:null};}
function picture(){let closed=0;return {bitmap:{close:()=>{closed++;}} as unknown as ImageBitmap,get closed(){return closed;}};}
const tick=()=>new Promise<void>(resolve=>setTimeout(resolve,0));
test("expired pictures are closed, but review frames stay valid",()=>{
 const b=new ReplayBuffer(100,4),a=frame(0),p=picture();a.pic=p.bitmap;b.record(a);
 const review=b.retainReview();b.record(frame(200));assert.equal(p.closed,0);assert.equal(review[0]!.pic,p.bitmap);
 b.releaseReview();assert.equal(p.closed,1);assert.equal(review[0]!.pic,null);
});
test("only one pending capture; late evicted pictures are closed",async()=>{
 const b=new ReplayBuffer(100,4),a=frame(0),p=picture();b.record(a);
 let resolve!:(v:ImageBitmap)=>void;
 assert.equal(b.capture(a,()=>new Promise(r=>{resolve=r;})),true);
 const c=frame(200);b.record(c);assert.equal(b.capture(c,()=>Promise.resolve(p.bitmap)),false);
 resolve(p.bitmap);await tick();assert.equal(p.closed,1);assert.equal(a.pic,null);
 const q=picture();assert.equal(b.capture(c,()=>Promise.resolve(q.bitmap)),true);await tick();
 assert.equal(c.pic,q.bitmap);b.clear();assert.equal(q.closed,1);
});
test("clear releases review and live pictures once and invalidates pending pictures",async()=>{
 const b=new ReplayBuffer(),a=frame(0),p=picture();a.pic=p.bitmap;b.record(a);b.retainReview();
 const c=frame(10),q=picture();b.record(c);let resolve!:(v:ImageBitmap)=>void;
 b.capture(c,()=>new Promise(r=>{resolve=r;}));b.clear();assert.equal(p.closed,1);
 resolve(q.bitmap);await tick();assert.equal(q.closed,1);assert.equal(b.length,0);
});
test("hard cap and backwards clock release discarded frames",()=>{
 const b=new ReplayBuffer(10000,2),a=frame(0),p=picture();a.pic=p.bitmap;b.record(a);b.record(frame(1));b.record(frame(2));
 assert.equal(b.length,2);assert.equal(p.closed,1);b.record(frame(0));assert.equal(b.length,1);
});
