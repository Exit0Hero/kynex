const R=`file:///${process.env.KYNEX_REPO ?? "D:/dev/kynex-wt/reacq"}`; const { unpackDiagFrame } = await import(`${R}/lib/motion-experimental/src/replay.ts`);
const { SubjectContinuity } = await import(`${R}/artifacts/web/src/lib/subject-continuity.ts`);
const fs = await import("node:fs"); const { gunzipSync } = await import("node:zlib");
const d3=(a:any,b:any)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const ang=(a:any,b:any,c:any)=>{const u=[a.x-b.x,a.y-b.y,a.z-b.z],v=[c.x-b.x,c.y-b.y,c.z-b.z];return Math.acos(Math.max(-1,Math.min(1,(u[0]*v[0]+u[1]*v[1]+u[2]*v[2])/(Math.hypot(...u)*Math.hypot(...v)))))*57.2958;};
const corr=(x:number[],y:number[])=>{const n=x.length,mx=x.reduce((a,b)=>a+b)/n,my=y.reduce((a,b)=>a+b)/n;let sxy=0,sx=0,sy=0;for(let i=0;i<n;i++){sxy+=(x[i]-mx)*(y[i]-my);sx+=(x[i]-mx)**2;sy+=(y[i]-my)**2;}return sxy/Math.sqrt(sx*sy);};
const seqs:[string,any[][]][]=[];
for (const f of fs.readdirSync("D:/dev/kynex-datasets/derived/multiview").filter((f)=>/squat_good_(side|front)/.test(f))) seqs.push([f.slice(0,32), JSON.parse(gunzipSync(fs.readFileSync("D:/dev/kynex-datasets/derived/multiview/"+f)).toString()).frames.map((p:any)=>p.map((q:any)=>unpackDiagFrame(q)))]);
for (const n of [1,3]) { const f=fs.readdirSync("D:/dev/kynex-fixtures/phone-2026-12-12-retest").find((x)=>x.endsWith(`run${n}.json`))!; seqs.push([`phone run${n}`, JSON.parse(fs.readFileSync("D:/dev/kynex-fixtures/phone-2026-12-12-retest/"+f,"utf8")).run.frames.filter((x:any)=>x.pf).map((x:any)=>[unpackDiagFrame(x.pf)])]); }
for (const [id, fr] of seqs) { const sc=new SubjectContinuity({multiple:"continuity"}); const out:string[]=[];
  for (const [s,h,k,a] of [["L",23,25,27],["R",24,26,28]] as const) { const L:number[]=[],A:number[]=[];
    for (const c of fr){const p=sc.select(c); if(!p) continue; const w=p.world, im=p.image; if([h,k,a].some(i=>im[i].visibility<.5)) continue; const up=(w[11].y+w[12].y-w[23].y-w[24].y); if(up>0) continue; L.push(d3(w[h],w[k])); A.push(ang(w[h],w[k],w[a]));}
    if (L.length>30) out.push(`${s}: r(thigh,knee)=${corr(L,A).toFixed(2)} n=${L.length}`); sc.reset?.(); }
  console.log(id, out.join("  ")); }
