import test from "node:test";
import assert from "node:assert/strict";
import { pumpLiveFrames, type LiveCapturePorts } from "./live-capture.ts";
function fixture() {
  let now = 0; const frames: number[] = [], released: number[] = [], offered: number[] = [];
  const abort = new AbortController();
  const ports: LiveCapturePorts<number> = {
    now: () => now, sleep: async ms => { now += ms; },
    capture: async (frameId,t) => { offered.push(t); return { frameId,t,image:frameId,width:640,height:480 }; },
    submit: f => { frames.push(f.frameId); }, release: i => released.push(i),
  };
  return { ports, abort, frames, released, offered, advance: (ms:number) => { now += ms; } };
}
test("bounded capture preserves strictly increasing frame ids and times", async () => {
  const f = fixture();
  assert.equal(await pumpLiveFrames(f.ports,f.abort.signal,400,100),4);
  assert.deepEqual(f.frames,[0,1,2,3]); assert.deepEqual(f.offered,[0,100,200,300]);
});
test("abort before start makes no capture", async () => {
  const f=fixture(); f.abort.abort();
  assert.equal(await pumpLiveFrames(f.ports,f.abort.signal,400,100),0); assert.deepEqual(f.offered,[]);
});
test("late bitmap after abort is released, never submitted", async () => {
  const f=fixture(), original=f.ports.capture;
  f.ports.capture=async (id,t)=>{const frame=await original(id,t);f.abort.abort();return frame;};
  assert.equal(await pumpLiveFrames(f.ports,f.abort.signal,400,100),0); assert.deepEqual(f.released,[0]);
});
test("slow capture skips elapsed intervals instead of bursting", async () => {
  const f=fixture(), original=f.ports.capture;
  f.ports.capture=async (id,t)=>{f.advance(160);return original(id,t);};
  assert.equal(await pumpLiveFrames(f.ports,f.abort.signal,500,100),3);
  assert.deepEqual(f.offered,[0,160,320,480]); assert.deepEqual(f.released,[3]);
});
test("missing frame is not submitted or allocated an id", async () => {
  const f=fixture(), original=f.ports.capture; let n=0;
  f.ports.capture=async (id,t)=> ++n===1?null:original(id,t);
  assert.equal(await pumpLiveFrames(f.ports,f.abort.signal,300,100),2);
  assert.deepEqual(f.frames,[0,1]);assert.deepEqual(f.offered,[100,200]);
});
test("invalid capture settings fail", async()=>{
  const f=fixture();
  await assert.rejects(pumpLiveFrames(f.ports,f.abort.signal,0,100),/Invalid/);
});
