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
const hide=(f:any,ids:number[])=>{for(const i of ids){f.world[i].visibility=.05;}return f;};
for(const [name,ids] of [["torso only (shoulder 12 hidden... both shoulders)",[11,12]],["shoulder only (hips hidden)",[23,24]],["one side only",[12,24]]] as const)
 for(const body of [1,.6,1.6]){
  const g=mk();run(g,t=>[person(t,.5,.5,.3,"patient")],0,3000);
  const o=run(g,t=>t<3600?[]:[hide(person(t,.08,.5,.3,"x",body),ids as any)],3000,9000);
  console.log(name,"body",body,"locked",first(o,"x")===null?null:first(o,"x")!-3600,"ratios",JSON.stringify(g.lastRatios));
 }
// C3 poster gone, patient returns elsewhere
{const poster=(t:number)=>person(t,.6,.5,.2,"poster");const g=mk();run(g,t=>[person(t,.2,.5,.3,"patient"),...(t>=1500?[poster(t)]:[])],0,4000);
 const o=run(g,t=>t<6000?[poster(t)]:t<8000?[]:[person(t,.1,.5,.3,"patient")],4000,20000);console.log("C3 poster gone, patient elsewhere",first(o,"patient"));}
