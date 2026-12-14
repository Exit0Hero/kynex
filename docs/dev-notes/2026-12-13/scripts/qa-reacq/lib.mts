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
