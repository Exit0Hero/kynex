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
// A: patient ends far from poster (various), poster stays
for(const end of [.75,.8,.9,.95]){const g=setup();const o=run(g,t=>[person(t,Math.min(end,.2+.75*(t-4000)/3000),.5,.3,"patient"),poster(t)],4000,30000);
 console.log("A end",end,"patient",cnt(o,"patient"),"poster",cnt(o,"poster"),"first-after-pass",JSON.stringify(summ(o.slice(-60))));}
// B: patient ends at .8 near poster, poster then disappears at 10s, patient stays: liveness
{const g=setup();const o=run(g,t=>[person(t,Math.min(.8,.2+.6*(t-4000)/3000),.5,.3,"patient"),...(t<10000?[poster(t)]:[])],4000,40000);
 const f=o.filter(x=>x.t>=10000&&x.who==="patient")[0];console.log("B poster vanishes, patient stays near spot: relock at",f?.t,"cnt",cnt(o,"patient"),JSON.stringify(summ(o.slice(-30))));}
// C: patient leaves frame (alone w/ poster) then returns into the poster's own spot after poster gone
{const g=setup();const o=run(g,t=>t<6000?[poster(t)]:t<8000?[]:[person(t,.6,.5,.3,"patient")],4000,30000);
 const f=o.find(x=>x.who==="patient");console.log("C patient returns at poster spot after poster gone; relock",f?.t,JSON.stringify(summ(o.slice(-30))));}
// C2: same, patient returns at poster spot while poster gone, scale .2 (same)
{const g=setup();const o=run(g,t=>t<6000?[poster(t)]:t<8000?[]:[person(t,.6,.5,.2,"patient")],4000,30000);
 const f=o.find(x=>x.who==="patient");console.log("C2 same scale; relock",f?.t,JSON.stringify(summ(o.slice(-30))));}
// D: two posters
{const g=mk();const p2=(t:number)=>person(t,.85,.3,.15,"poster2");run(g,t=>[person(t,.2,.5,.3,"patient"),...(t>=1500?[poster(t),p2(t)]:[])],0,4000);
 const o=run(g,t=>[person(t,Math.min(.45,.2+.5*(t-4000)/3000),.5,.3,"patient"),poster(t),p2(t)],4000,14000);
 console.log("D two posters patient",cnt(o,"patient"),"posters",cnt(o,"poster")+cnt(o,"poster2"),JSON.stringify(summ(o.slice(-30))));
 const g2=mk();run(g2,t=>[person(t,.2,.5,.3,"patient"),...(t>=1500?[poster(t),p2(t)]:[])],0,4000);
 const o2=run(g2,t=>[person(t,.2+.65*Math.min(1,(t-4000)/6000),.5,.3,"patient"),poster(t),p2(t)],4000,24000);
 console.log("D2 walks past both",cnt(o2,"patient"),"posters",cnt(o2,"poster")+cnt(o2,"poster2"));}
// E: TV figure jitter within area, patient walks past it
{const g=mk();const tv=(t:number)=>person(t,.6+.04*Math.sin(t/300),.5+.03*Math.cos(t/250),.2,"tv");run(g,t=>[person(t,.2,.5,.3,"patient"),...(t>=1500?[tv(t)]:[])],0,4000);
 const o=run(g,t=>[person(t,Math.min(.9,.2+.7*(t-4000)/3000),.5,.3,"patient"),tv(t)],4000,20000);
 console.log("E tv jitter, patient passes",cnt(o,"patient"),"tv",cnt(o,"tv"),JSON.stringify(summ(o.slice(-30))));}
// F: patient passes a standing-still person (bystander seen while patient kept)
{const g=mk();const b=(t:number)=>person(t,.6,.5,.3,"bystander");run(g,t=>[person(t,.2,.5,.3,"patient"),...(t>=1500?[b(t)]:[])],0,4000);
 const o=run(g,t=>[person(t,Math.min(.9,.2+.7*(t-4000)/3000),.5,.3,"patient"),b(t)],4000,20000);
 console.log("F pass standing person",cnt(o,"patient"),"bystander",cnt(o,"bystander"),JSON.stringify(summ(o.slice(-30))));}
// G: patient walks past poster, poster size x2 and x0.5 in front (overlapping heavily)
for(const ps of [.1,.6]){const g=mk();const p=(t:number)=>person(t,.6,.5,ps,"poster");run(g,t=>[person(t,.2,.5,.3,"patient"),...(t>=1500?[p(t)]:[])],0,4000);
 const o=run(g,t=>[person(t,Math.min(.95,.2+.75*(t-4000)/3000),.5,.3,"patient"),p(t)],4000,20000);
 console.log("G poster scale",ps,"patient",cnt(o,"patient"),"poster",cnt(o,"poster"),JSON.stringify(summ(o.slice(-30))));}
