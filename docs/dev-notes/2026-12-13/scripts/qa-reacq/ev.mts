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
const cont=()=>new SubjectContinuity({multiple:"continuity"});
const log=(k:string,v:any)=>console.log(k.padEnd(48),JSON.stringify(v));

// event-rate: count select() calls where reason changed or >=1s elapsed (what pose.ts logs)
let s=7;const r=()=>((s=(s*1103515245+12345)%2147483648)/2147483648);
const g=cont();lock(g);let last:string|null=null,lastT=-1e9,ev=0,n=0,maxLen=0;
for(let t=3000;t<33000;t+=STEP){const alt=Math.floor(t/STEP)%2===0; const c=alt?[person(t,.08,.5,.3,"g")]:[]; g.select(c as never); n++;
 if(g.lastReason!==last||t-lastT>=1000){ev++;last=g.lastReason;lastT=t;maxLen=Math.max(maxLen,JSON.stringify({n:c.length,reason:g.lastReason,c:g.lastCandidates}).length);}}
console.log({frames:n,events:ev,maxLen, perSec:(ev/30).toFixed(1)});
const g2=cont();lock(g2);last=null;lastT=-1e9;ev=0;n=0;
for(let t=3000;t<33000;t+=STEP){const c=[person(t,.5,.5,.3,"p"),...(Math.floor(t/STEP)%3===0?[person(t,r(),r(),.2,"g")]:[])]; g2.select(c as never); n++;
 if(g2.lastReason!==last||t-lastT>=1000){ev++;last=g2.lastReason;lastT=t;}}
console.log({frames:n,events:ev});
console.log(JSON.stringify(g.lastCandidates));
