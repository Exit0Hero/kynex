import { stream } from "./streams.ts"; import { PERTURBATIONS } from "../src/synthetic.ts";
const q=(x:number[],p:number)=>{const s=[...x].sort((a,b)=>a-b);return s[Math.min(s.length-1,Math.floor(p*s.length))]!};
for (const exercise of ["squat","shoulder-abduction","marching"] as const) for (const set of ["noise","spikes","occlusion","combined"]) {
  const v:number[]=[],raw:number[]=[]; const durs:number[]=[]; const tenS:number[]=[],rest60:number[]=[]; let ex="";
  for (let seed=101;seed<=112;seed++){ const {sides}=stream({exercise,fps:30,speed:"normal",seed,reps:exercise==="squat"?17:20,fixedPeak:0,perturb:PERTURBATIONS[set]!});
    for (const s of sides.values()) { const m=s.filter(x=>x.v!==null); const med=q(m.map(x=>x.v!),.5); let run=0,t0=0;
      const d=m.map(x=>Math.abs(x.v!-med)); v.push(...d); raw.push(...m.filter(x=>x.raw!=null).map(x=>Math.abs(x.raw!-med)));
      tenS.push(Math.max(...m.filter(x=>x.t<10000).map(x=>Math.abs(x.v!-med)))); rest60.push(Math.max(...m.filter(x=>x.t>=10000).map(x=>Math.abs(x.v!-med))));
      for(let i=0;i<m.length;i++){ if(d[i]!>5){if(!run++)t0=m[i]!.t}else if(run){durs.push(m[i]!.t-t0);if(!ex&&d.slice(i-run,i).some(z=>z>9))ex=m.slice(Math.max(0,i-run-4),i+4).map(x=>`${x.v!.toFixed(0)}/${x.raw?.toFixed(0)}`).join(" ");run=0}} } }
  console.log(exercise,set,"|dev| p50/95/99/99.9/max",[.5,.95,.99,.999,1].map(p=>q(v,p).toFixed(1)).join(" "),"raw p99/max",q(raw,.99).toFixed(1),Math.max(...raw).toFixed(1),"| >5deg runs",durs.length,"ms p50/p95",q(durs,.5)?.toFixed(0),q(durs,.95)?.toFixed(0),"| max 10s",q(tenS,.5).toFixed(1),"max rest",q(rest60,.5).toFixed(1),"\n   ",ex);
}
