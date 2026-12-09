import { test } from "node:test";
import assert from "node:assert/strict";
import { compareModels, arbitrateModels } from "./multi-model.ts";
import type { Frame, Point } from "./regional-core.ts";
const p=(x:number,y:number):Point=>({x,y,z:0,visibility:.95,presence:.95});
function frame(t=1000):Frame{
  const image=Array.from({length:33},()=>p(.5,.5));
  image[11]=p(.4,.3);image[12]=p(.6,.3);image[23]=p(.4,.6);image[24]=p(.6,.6);image[13]=p(.3,.45);image[15]=p(.25,.55);
  return {t,aspect:1,image,world:[]};
}
test("agreement is bounded, source-aligned and never mutates primary",()=>{
  const f=frame(), c=f.image.map(q=>({...q}));c[13]!.x+=.01;
  const r=compareModels(f,{source:f,candidates:[c]});
  assert.equal(r.status,"compared");assert.ok(r.agreed>0);
  assert.ok(Math.abs(r.points.find(q=>q.id===13)!.point.x-.3025)<1e-8);assert.equal(f.image[13]!.x,.3);
});
test("stale, ambiguous and unrelated model outputs fall back",()=>{
  const f=frame(), c=f.image;
  assert.equal(compareModels(frame(1251),{source:f,candidates:[c]}).status,"stale");
  assert.equal(compareModels(f,{source:f,candidates:[c,c]}).status,"ambiguous");
  assert.equal(compareModels(f,{source:f,candidates:[c.map(q=>({...q,x:q.x+.25}))]}).status,"unavailable");
});
test("disagreement does not move the primary joint; invisible landmarks are not invented",()=>{
  const f=frame(), c=f.image.map(q=>({...q}));c[13]!.x+=.15;f.image[15]!.visibility=.1;
  const r=compareModels(f,{source:f,candidates:[c]});
  assert.equal(r.points.find(q=>q.id===13)?.state,"disagreed");assert.equal(r.points.find(q=>q.id===13)?.point.x,.3);
  assert.equal(r.points.find(q=>q.id===15),undefined);
});
test("a moving joint and rotated frame cannot reuse stale correction",()=>{
  const f=frame(), next=frame(1100);next.image[13]!.x+=.04;
  assert.equal(compareModels(next,{source:f,candidates:[f.image]}).points.find(q=>q.id===13)?.state,"primary-only");
  assert.equal(compareModels({...next,aspect:1.5},{source:f,candidates:[f.image]}).status,"stale");
});

test("independent agreement is counted once per joint and cannot override disagreement",()=>{
  const f=frame(), lite=f.image.map(q=>({...q})), light=f.image.map(q=>({...q})), thunder=f.image.map(q=>({...q}));
  light[13]!.x+=.15;
  const r=arbitrateModels(f,[{kind:"lite",sample:{source:f,candidates:[lite]}},{kind:"lightning",sample:{source:f,candidates:[light]}},{kind:"thunder",sample:{source:f,candidates:[thunder]}}]);
  assert.equal(r.points.find(q=>q.id===13)?.state,"disagreed");
  assert.equal(r.points.find(q=>q.id===13)?.point.x,.3);
  assert.equal(r.independentAgreed,r.agreed);
  assert.equal(r.models?.length,3);
  assert.equal(r.compared,r.agreed+r.disagreed);
});
test("only current valid observations influence arbitration",()=>{
  const f=frame(), old=frame(600);
  const r=arbitrateModels(f,[{kind:"lightning",sample:{source:old,candidates:[old.image]}},{kind:"lite",sample:{source:f,candidates:[f.image]}}]);
  assert.deepEqual(r.models,["lite"]);assert.equal(r.independentAgreed,0);
  assert.equal(arbitrateModels(f,[]).status,"unavailable");
});
test("Heavy and Lite belong to one family; neither independently corroborates primary pose",()=>{
 const f=frame();
 const a=arbitrateModels(f,[{kind:"heavy",sample:{source:f,candidates:[f.image]}},{kind:"lite",sample:{source:f,candidates:[f.image]}}]);
 assert.equal(a.independentAgreed,0);assert.ok(a.agreed>0);
 assert.ok(a.points.every(p=>p.independent!==true));
 const b=arbitrateModels(f,[{kind:"heavy",sample:{source:f,candidates:[f.image]}},{kind:"lightning",sample:{source:f,candidates:[f.image]}}]);
 assert.equal(b.independentAgreed,b.agreed);
});
