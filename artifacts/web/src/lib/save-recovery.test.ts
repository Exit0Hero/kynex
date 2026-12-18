import assert from "node:assert/strict";
import {test} from "node:test";
import {checkpoint,recover,sendResult,type Draft} from "./save-recovery.ts";

test("offline before commit and response lost after commit retry the same payload once",async()=>{
  for(const after of [false,true]){
    let attempts=0;
    const ids=new Set<string>();
    const saved=await sendResult(async()=>{
      attempts++;
      if(after||attempts===2) ids.add("attempt");
      if(attempts===1) throw Error("offline");
      return {status:200,id:"attempt"};
    });
    assert.equal(saved.id,"attempt");
    assert.equal(attempts,2);
    assert.equal(ids.size,1);
  }
  let calls=0;
  await sendResult(async()=>{calls++;return {status:400}});
  assert.equal(calls,1);
  await assert.rejects(sendResult(async()=>{throw Error("offline")}));
});

test("same-tab recovery isolates sessions, strips media and tolerates quota failure",()=>{
  const values=new Map<string,string>();
  const draft={id:"id",at:Date.now(),out:{result:{track:"private",repsFull:10},video:{blob:"private"}}} as unknown as Draft;
  Object.defineProperty(globalThis,"sessionStorage",{configurable:true,value:{
    getItem:(k:string)=>values.get(k),removeItem:(k:string)=>values.delete(k),
    setItem:(k:string,v:string)=>values.set(k,v)}});
  assert.ok(checkpoint("s","item",draft));
  assert.equal(recover("s","item")?.out.result.repsFull,10);
  assert.equal(recover("other","item"),null);
  assert.ok(![...values.values()].join("").includes("private"));
  checkpoint("s","item",null);
  assert.equal(recover("s","item"),null);
  Object.defineProperty(globalThis,"sessionStorage",{configurable:true,get(){throw Error("blocked")}});
  assert.equal(checkpoint("s","item",draft),false);
  assert.equal(recover("s","item"),null);
  Reflect.deleteProperty(globalThis,"sessionStorage");
});
