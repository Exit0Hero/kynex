import {test} from "node:test";
import assert from "node:assert/strict";
import {MovementEvidenceSession} from "./movement-evidence.ts";
import {MotionCycle,SQUAT_CYCLE} from "./motion-cycle.ts";
import type {Frame,Point} from "./regional-core.ts";
const p=(x:number,y:number):Point=>({x,y,z:0,visibility:.99,presence:.99});
function f(t:number,drop=0,foot=0):Frame{
 const image=Array.from({length:33},()=>p(.5,.5));
 image[11]=p(.4,.2+drop);image[12]=p(.6,.2+drop);
 image[23]=p(.43,.48+drop);image[24]=p(.57,.48+drop);
 image[25]=p(.42,.69+drop/2);image[26]=p(.58,.69+drop/2);
 image[27]=p(.4+foot,.92);image[28]=p(.6+foot,.92);
 return {t,aspect:1,image,world:[]};
}
function base(s:MovementEvidenceSession){for(let t=0;t<=1100;t+=100)s.update(f(t));}
function cycle(s:MovementEvidenceSession,t=1200){let out=s.update(f(t));for(let i=1;i<=10;i++)out=s.update(f(t+i*100,.13*Math.sin(Math.PI*i/10)));return out;}
test("stable reference followed by complete projected cycle counts once",()=>{const s=new MovementEvidenceSession("squat");base(s);assert.equal(cycle(s).cycles,1);});
test("tracking gap cannot complete a partial cycle",()=>{const s=new MovementEvidenceSession("squat");base(s);s.update(f(1200,.1));s.update(f(1300,.13));assert.equal(s.update(f(2000)).phase,"reference");assert.equal(s.update(f(2100)).cycles,0);});
test("foot movement resets reference; cropped joints and disputed joints fail closed",()=>{
 const s=new MovementEvidenceSession("squat");base(s);assert.equal(s.update(f(1200,.1,.08)).phase,"reference");
 const a=f(1300);a.image[27]!.y=1.01;assert.equal(s.update(a).phase,"unavailable");
 const b=f(1400);assert.equal(s.update(b,{t:b.t,status:"compared",agreed:0,compared:1,disagreed:1,points:[{id:25,point:b.image[25]!,state:"disagreed"}]}).verification,"disputed");
});
test("incomplete cycle, missing reference and unsupported exercises never invent a rep",()=>{const s=new MovementEvidenceSession("squat");base(s);for(let i=1;i<=10;i++)s.update(f(1100+i*100,.045*Math.sin(Math.PI*i/10)));assert.equal(s.update(f(2200)).cycles,0);assert.equal(new MovementEvidenceSession("neck-rotation").update(f(0)).phase,"unsupported");});
test("intermittent specialist disagreement does not interrupt valid projected squat evidence",()=>{
 const s=new MovementEvidenceSession("squat");base(s);
 s.update(f(1200));let out=s.update(f(1300));
 for(let i=1;i<=10;i++){
  const a=f(1300+i*100,.13*Math.sin(Math.PI*i/10));
  out=s.update(a,i===5?{t:a.t,status:"compared",agreed:0,compared:1,disagreed:1,points:[{id:25,point:a.image[25]!,state:"disagreed"}]}:null);
  if(i===5){assert.equal(out.verification,"disputed");assert.notEqual(out.depth,null);}
 }
 assert.equal(out.cycles,1);
});
test("shared phase engine completes a projected squat despite intermittent secondary disagreement",()=>{
 const s=new MovementEvidenceSession("squat"),c=new MotionCycle(SQUAT_CYCLE);
 const step=(t:number,drop=0,dispute=false)=>{
  const a=f(t,drop);
  const e=s.update(a,dispute?{t,status:"compared",agreed:0,compared:1,disagreed:1,points:[{id:25,point:a.image[25]!,state:"disagreed"}]}:null);
  return c.update({t,aspect:a.aspect,value:e.depth,verification:e.verification,compensation:null});
 };
 for(let t=0;t<=1400;t+=100)step(t);
 for(let i=1;i<=12;i++)step(1400+i*100,.16*Math.sin(Math.PI*i/12),i===6);
 for(let t=2700;t<=2900;t+=100)step(t);
 const out=step(3000);assert.equal(out.total,1);assert.equal(out.lastCycle!.disputed,1);
});
