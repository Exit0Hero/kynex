import { SubjectContinuity } from "file:///D:/dev/kynex-wt/reacq/artifacts/web/src/lib/subject-continuity.ts";
type F = any;
function person(t:number,cx:number,cy:number,scale:number,who:string,body=1,opt:any={}):F{
  const image=Array.from({length:33},()=>({x:cx,y:cy,z:0,visibility:.9,presence:.9}));
  const world=Array.from({length:33},()=>({x:0,y:0,z:0,visibility:.9}));
  const hw=scale*.34,hh=scale*.24;
  const pts=[[11,-hw,-scale/2],[12,hw,-scale/2],[23,-hh,scale/2],[24,hh,scale/2]] as const;
  for(const [i,dx,dy] of pts){image[i]={x:cx+dx,y:cy+dy,z:0,visibility:.9,presence:.9};const m=.48*body/scale;world[i]={x:dx*m,y:dy*m,z:0,visibility:.9};}
  if(opt.lowVisWorld){world[12].visibility=.05;}
  if(opt.nanWorld){world[11].x=NaN;}
  return {t,aspect:1,image,world,who};
}
const STEP=66;
function run(g:SubjectContinuity,seq:(t:number)=>F[],from:number,to:number){const o:{t:number,who:string|null,r:string|null}[]=[];for(let t=from;t<to;t+=STEP){const s=g.select(seq(t)) as F|null;o.push({t,who:s?s.who:null,r:g.lastReason});}return o;}
const lock=(g:SubjectContinuity,until=3000,opt:any={})=>run(g,t=>[person(t,.5,.5,.3,"patient",1,opt)],0,until);
const first=(o:any[],w:string)=>o.find(x=>x.who===w)?.t ?? null;
const cnt=(o:any[],w:string)=>o.filter(x=>x.who===w).length;
const mk=()=>new SubjectContinuity({multiple:"continuity"});
const summ=(o:any[])=>{const c:any={};for(const x of o){const k=(x.who??"-")+":"+x.r;c[k]=(c[k]||0)+1}return c};
const poster=(t:number)=>person(t,.6,.5,.2,"poster");
const setup=()=>{const g=mk();run(g,t=>[person(t,.2,.5,.3,"patient"),...(t>=1500?[poster(t)]:[])],0,4000);return g;};
// X1: patient gone; poster missed by detector for dg ms then alone
for(const dg of [1500,2100,3000,6000]){const g=setup();
 const o=run(g,t=>(t>=6000&&t<6000+dg)?[]:[poster(t)],4000,20000);
 console.log("X1 poster missed",dg,"ms then alone: poster delivered",cnt(o,"poster"),"first",first(o,"poster"));}
// X1b: poster missed while patient present then reappears, patient leaves afterwards
{const g=setup();
 run(g,t=>(t>=4000&&t<7000)?[person(t,.2,.5,.3,"patient")]:[person(t,.2,.5,.3,"patient"),poster(t)],4000,9000);
 const o=run(g,t=>[poster(t)],9000,20000);console.log("X1b poster relearned then patient gone: poster delivered",cnt(o,"poster"));}
// X1c: poster present from lock but missed (never learned: appears only while patient absent)
{const g=mk();run(g,t=>[person(t,.2,.5,.3,"patient")],0,4000);const o=run(g,t=>t<5000?[]:[poster(t)],4000,15000);console.log("X1c unseen-before poster alone after loss: delivered",cnt(o,"poster"),"(expected as new person, documented)");}
// X2: intruder walks through poster spot while patient gone
for(const jit of [0,.05]){const g=setup();const tv=(t:number)=>person(t,.6+jit*Math.sin(t/300),.5,.2,"poster");
 const o=run(g,t=>[tv(t),person(t,.1+.8*Math.min(1,(t-4000)/6000),.5,.3,"intruder")],4000,30000);
 console.log("X2 jit",jit,"intruder walks past poster, patient gone: poster",cnt(o,"poster"),"intruder",cnt(o,"intruder"));}
// X3: patient present, intruder walks near patient with poster
{const g=setup();const o=run(g,t=>[person(t,.2,.5,.3,"patient"),poster(t),person(t,.95-.6*Math.min(1,(t-4000)/6000),.3,.3,"intruder")],4000,20000);
 console.log("X3 patient stationary, intruder walks past poster toward patient: intruder",cnt(o,"intruder"),"patient",cnt(o,"patient"),"n",o.length);}
// X4: patient stationary, intruder swaps in (patient leaves, intruder enters patient's spot) with poster
{const g=setup();const o=run(g,t=>t<6000?[person(t,.2,.5,.3,"patient"),poster(t)]:[poster(t),person(t,.2,.5,.3,"intruder")],4000,16000);
 console.log("X4 instant swap in place with poster",cnt(o,"intruder"));}
