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

// a
{const g=cont();lock(g);const o=run(g,t=>t<3600?[]:[person(t,.08,.5,.3,"other",1)],3000,8000);log("a similar body alone, locked after ms",{lockedAt:first(o,"other")!-3600});}
// b
for(const b of [.7,1.4,.76,1.32,.74,1.34]){const g=cont();lock(g);const o=run(g,t=>t<3600?[]:[person(t,.08,.5,.3,"other",b)],3000,12000);log(`b body ${b} alone`,{delivered:cnt(o,"other"),last:o[o.length-1].r});}
// b2 patient's own scale/distance change doesn't affect (world dims)
// c: profile not built
for(const n of [5,10,14,16]){const g=cont();run(g,t=>[person(t,.5,.5,.3,"patient")],0,n*STEP);const o=run(g,t=>t<n*STEP+600?[]:[person(t,.08,.5,.3,"other",.6)],n*STEP,n*STEP+6000);log(`c loss after ${n} frames, 0.6x alone`,{lockedAt:first(o,"other")===null?null:first(o,"other")!-(n*STEP+600)});}
// d: intruder in a known distractor's exact spot
{const g=cont();const poster=(t:number)=>person(t,.85,.35,.2,"poster");
 run(g,t=>[person(t,.4,.5,.3,"patient"),...(t>=1500?[poster(t)]:[])],0,4000);
 // patient leaves, poster stays 3 s, poster vanishes (e.g. TV off), intruder steps into same spot
 const o=run(g,t=>t<7000?[poster(t)]:[person(t,.85,.35,.2,"intruder")],4000,13000);
 log("d intruder in poster spot (patient gone)",{delivered:cnt(o,"intruder"),reasons:[...new Set(o.slice(-5).map(x=>x.r))]});
 // patient returns to poster spot after poster gone
 const g2=cont();run(g2,t=>[person(t,.4,.5,.3,"patient"),...(t>=1500?[poster(t)]:[])],0,4000);
 const o2=run(g2,t=>t<5000?[poster(t)]:[person(t,.85,.35,.2,"patient")],4000,13000);
 log("d' patient returns into poster spot (poster gone)",{lockedAt:first(o2,"patient"),last:o2[o2.length-1].r});
 // intruder in poster spot while patient present elsewhere
 const g3=cont();run(g3,t=>[person(t,.4,.5,.3,"patient"),...(t>=1500?[poster(t)]:[])],0,4000);
 const o3=run(g3,t=>[person(t,.4,.5,.3,"patient"),person(t,.85,.35,.2,"intruder")],4000,8000);
 log("d'' intruder at poster spot, patient present",{intruder:cnt(o3,"intruder"),patient:cnt(o3,"patient"),n:o3.length});
}
// e: patient walks through distractor
{const g=cont();const poster=(t:number)=>person(t,.7,.5,.2,"poster");
 run(g,t=>[person(t,.08,.5,.3,"patient"),...(t>=1500?[poster(t)]:[])],0,4000);
 const o=run(g,t=>[person(t,.3+.4*Math.min(1,(t-4000)/6000),.5,.3,"patient"),poster(t)],4000,16000);
 log("e patient walks through poster, then beyond",{patient:cnt(o,"patient"),poster:cnt(o,"poster"),n:o.length,tail:o.slice(-3).map(x=>x.who+":"+x.r)});
 // and patient stops beyond
 const o2=run(g,t=>[person(t,.7+.0,.5,.3,"patient"),poster(t)],16000,22000);
 log("e2 patient stands exactly at poster spot after",{patient:cnt(o2,"patient"),poster:cnt(o2,"poster"),n:o2.length});
}
// f overflow: 8 bystanders over time
{const g=cont();run(g,t=>[person(t,.5,.5,.3,"patient")],0,1500);let T=1500;let leaked=0;
 for(let k=0;k<8;k++){const x=.05+.12*k;const o=run(g,t=>[person(t,.5,.5,.3,"patient"),person(t,x,.15+.05*k,.12,"b"+k)],T,T+1500);T+=1500;leaked+=o.filter(x=>x.who&&x.who!=="patient").length;}
 // now patient leaves; the oldest bystanders alone
 const o=run(g,t=>[person(t,.05,.15,.12,"b0"),person(t,.05+.12,.2,.12,"b1")],T,T+5000);
 log("f 8 bystanders; oldest two (evicted) remain after patient leaves",{leaked,deliveredOldest:o.filter(x=>x.who).length,reasons:[...new Set(o.map(x=>x.r))]});
 const o2=run(g,t=>[person(t,.05,.15,.12,"b0")],T+5000,T+9000);
 log("f2 lone evicted bystander b0 alone 4 s",{delivered:cnt(o2,"b0"),reasons:[...new Set(o2.map(x=>x.r))]});
}
// g second person from start
{const g=cont();const o=run(g,t=>[person(t,.5,.5,.3,"patient"),person(t,.1,.3,.15,"poster")],0,5000);log("g two people from start",{delivered:o.filter(x=>x.who).length,n:o.length,reasons:[...new Set(o.map(x=>x.r))]});}
// h low-visibility world: dims null
{ // profile built with null dims, then loss, 0.6x alone
 const g=cont();lock(g,3000,{lowVisWorld:true});const o=run(g,t=>t<3600?[]:[person(t,.08,.5,.3,"other",.6,{lowVisWorld:true})],3000,9000);
 log("h dims null everywhere (no profile): 0.6x alone",{lockedAt:first(o,"other")});
 // profile built OK (full), return frames have a low-vis shoulder
 const g2=cont();lock(g2);const o2=run(g2,t=>t<3600?[]:[person(t,.08,.5,.3,"patient",1,{lowVisWorld:true})],3000,9000);
 log("h' profile ok, patient returns with dims null",{lockedAt:first(o2,"patient"),last:o2[o2.length-1].r});
 // existing 3-frame recovery path after >=1s gap, dims null
 const g3=cont();lock(g3);const o3=run(g3,t=>t<4500?[]:[person(t,.5,.5,.3,"patient",1,{lowVisWorld:true})],3000,9000);
 log("h'' same place after 1.5 s gap, dims null",{lockedAt:first(o3,"patient"),last:o3[o3.length-1].r});
}
// i
{const g=cont();lock(g);
 const o=run(g,t=>[{...person(t,.5,.5,.3,"patient"),t:3000}],3000,3500); log("i equal timestamps",{delivered:o.filter(x=>x.who).length,reasons:[...new Set(o.map(x=>x.r))]});
 const g2=cont();lock(g2);const o2=run(g2,t=>[{...person(t,.5,.5,.3,"patient"),t:3000-(t-3000)}],3000,3500);log("i non-increasing t",{delivered:o2.filter(x=>x.who).length});
 const g3=cont();lock(g3);const o3=run(g3,t=>t<3600?[]:[person(t,.08,.5,.3,"other",1,{nanWorld:true})],3000,9000);log("i NaN world alone",{delivered:cnt(o3,"other"),reasons:[...new Set(o3.map(x=>x.r))]});
 const g4=cont();lock(g4);const o4=run(g4,t=>t<3600?[]:[{...person(t,.08,.5,.3,"o"),t:NaN}],3000,9000);log("i NaN t",{delivered:cnt(o4,"o")});
 // reacq with timestamps duplicated frame set
 const g5=cont();lock(g5);const o5=run(g5,t=>t<3600?[]:[person(Math.floor(t/1000)*1000,.08,.5,.3,"o")],3000,9000);log("i frozen t per second",{delivered:cnt(o5,"o")});
}
// j: swap within gap, gap<1s with 0.6x body (existing path, no size check)
{const g=cont();lock(g);const o=run(g,t=>t<3300?[]:[person(t,.5,.5,.3,"other",.6)],3000,6000);log("j <1s gap, same place, 0.6x body",{lockedAt:first(o,"other")});
 const g2=cont();lock(g2);const o2=run(g2,t=>[person(t,.5,.5,.3,t<3300?"patient":"other",t<3300?1:.6)],3000,6000);log("j immediate in-gate swap 0.6x",{other:cnt(o2,"other")});
 // gap>=1s same place different body
 const g3=cont();lock(g3);const o3=run(g3,t=>t<4300?[]:[person(t,.5,.5,.3,"other",.6)],3000,9000);log("j >1s gap same place 0.6x",{other:cnt(o3,"other")});
 // gap>=1s because rejected "multiple" for a long time (other person crossing), then a 0.6x continues
 const g4=cont();lock(g4);const o4=run(g4,t=>t<3000+1500?[person(t,.5,.5,.3,"patient"),person(t,.5,.55,.3,"x",.6)]:[person(t,.5,.5,.3,"x",.6)],3000,9000);
 log("j overlap 1.5s then patient replaced by 0.6x in place",{x:cnt(o4,"x"),patient:cnt(o4,"patient")});
}
{const g=cont();const poster=(t:number)=>person(t,.6,.5,.2,"poster");
 run(g,t=>[person(t,.2,.5,.3,"patient"),...(t>=1500?[poster(t)]:[])],0,4000);
 const o=run(g,t=>[person(t,Math.min(.95,.2+.75*(t-4000)/3000),.5,.3,"patient"),poster(t)],4000,12000);
 log("e3 patient passes poster & ends beyond it",{patient:cnt(o,"patient"),poster:cnt(o,"poster"),n:o.length,tail:o.slice(-2).map(x=>x.who+":"+x.r)});}
