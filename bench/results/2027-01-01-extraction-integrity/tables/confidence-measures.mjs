// Confidence settings on clean readings, one card (NVIDIA): 0.5 = g2 (same 101 clips). usage: node redo-confn-score.mjs
import { execFileSync } from "node:child_process"; import { existsSync, mkdirSync, copyFileSync, readdirSync, readFileSync } from "node:fs"; import { gunzipSync } from "node:zlib";
const D="C:/Users/kanch/kynex-lab/data",O=`${D}/clean-2027-01-01`,W=`${O}/work`,ids=readFileSync(`${O}/g4.tsv`,"utf8").split("\n").map(l=>l.split("\t")[0]);
mkdirSync(`${W}/n0.5`,{recursive:true});for(const i of ids)copyFileSync(`${O}/g2/${i}.pf.json.gz`,`${W}/n0.5/${i}.pf.json.gz`);
const load=(d)=>new Map(ids.map(i=>[i,JSON.parse(gunzipSync(readFileSync(`${d}/${i}.pf.json.gz`)))]));const ref=load(`${W}/n0.5`);
for(const s of ["0.5","0.4","0.3","d5p3t3"]){const d=s==="0.5"?`${W}/n0.5`:`${O}/n${s}`;if(!existsSync(d)||readdirSync(d).length<101){console.log(s,"not complete");continue}
 const c=load(d);let gap=0,empty=0,fresh=0,two=0,early=0;const who=[];
 for(const [id,r] of ref){const a=r.frames.map(f=>f&&f.length>10),b=c.get(id).frames.map(f=>f&&f.length>10),i0=a.indexOf(true);let e=0;for(let i=0;i<a.length;i++){if(!a[i]&&a.slice(Math.max(0,i-15),i).includes(true)&&a.slice(i+1,i+16).includes(true)){gap++;if(!b[i])empty++}if(a[i]&&!b[i])fresh++;if(i0>0&&i<i0&&i>=i0-15&&b[i])e++}two+=c.get(id).meta.multiPerson;early+=e;if(e)who.push(id+":"+e)}
 execFileSync("node",["bench/camera/eval-videos.ts",d,`${W}/map-det.tsv`,`${W}/conf-n${s}.md`,"bench/results/2026-12-20-drive-dataset/labels.tsv"],{cwd:"C:/Users/kanch/kynex-lab/kynex-s3c",stdio:"ignore"});
 const r=JSON.parse(readFileSync(`${W}/conf-n${s}.json`)),l=r.filter(x=>x.label!=null);const ms=[...c.values()].map(j=>j.meta.detectMsMedian).sort((a,b)=>a-b)[50];
 console.log(`${s}: gap ${gap} still empty ${empty} (${(100*(empty/gap-1)).toFixed(0)} %) | new empty ${fresh} | two people ${two} | before entry ${early} | exact ${l.filter(x=>x.countErr===0).length}/${l.length} error ${l.reduce((t,x)=>t+Math.abs(x.countErr),0)} false ${l.filter(x=>x.label===0).reduce((t,x)=>t+x.full,0)} | ms ${ms} | ${who.join(" ")}`);}
