const R=`file:///${process.env.KYNEX_REPO ?? "D:/dev/kynex-wt/reacq"}`;
const { unpackDiagFrame } = await import(`${R}/lib/motion-experimental/src/replay.ts`);
const { SubjectContinuity } = await import(`${R}/artifacts/web/src/lib/subject-continuity.ts`);
const fs = await import("node:fs"); const { gunzipSync } = await import("node:zlib");
const ORDER=["squat","calf-raise","forward-lunge","glute-bridge","elbow-flexion","neck-side-bend","chin-tuck","neck-rotation","shoulder-flexion"];
const seqs: [string, any[][], number][] = [];
const MV="D:/dev/kynex-datasets/derived/multiview", PH="D:/dev/kynex-fixtures/phone-2026-12-12-retest";
for (const f of fs.readdirSync(MV).filter((f)=>f.endsWith(".gz"))) { const d=JSON.parse(gunzipSync(fs.readFileSync(`${MV}/${f}`)).toString()); const m=/subject_\d+_([a-z_]+?)_(?:good|bad)_(\w+)\./.exec(f)!; seqs.push([`${m[1]}/${m[2]}`, d.frames.map((ps:any)=>ps.map((p:any)=>unpackDiagFrame(p))), d.fps]); }
for (const f of fs.readdirSync(PH).filter((f)=>/run\d+\.json$/.test(f))) { const r=JSON.parse(fs.readFileSync(`${PH}/${f}`,"utf8")).run; const n=+/run(\d+)/.exec(f)![1]!; seqs.push([`phone/${ORDER[n-1]}`, r.frames.filter((x:any)=>x.pf).map((x:any)=>[unpackDiagFrame(x.pf)]), 14]); }
const g: Record<string, number[]> = {};
const mid=(a:any,b:any)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2,z:(a.z+b.z)/2});
for (const [k, frames, fps] of seqs) {
  const sc = new SubjectContinuity({ multiple: "continuity" }); let prev:any=null, n=0, up=0, J: Record<string,number>={"0.15":0,"0.25":0,"0.40":0};
  for (const c of frames) { const s=sc.select(c); if(!s){prev=null;continue;} n++;
    const w=s.world; const u=(()=>{const a=mid(w[11],w[12]),b=mid(w[23],w[24]);return [a.x-b.x,a.y-b.y,a.z-b.z];})();
    if (prev && Math.abs(s.t-prev.t)<250) { const pu=prev.u; const dot=(u[0]*pu[0]+u[1]*pu[1]+u[2]*pu[2])/(Math.hypot(...u)*Math.hypot(...pu)); if (dot<0) up++;
      let mx=0; for (let i=0;i<33;i++) if (w[i].visibility>=.5 && prev.w[i].visibility>=.5) mx=Math.max(mx,Math.hypot(w[i].x-prev.w[i].x,w[i].y-prev.w[i].y,w[i].z-prev.w[i].z));
      for (const t of Object.keys(J)) if (mx>+t) J[t]++; }
    prev={t:s.t,u,w}; }
  const min=n/fps/60; (g[k] ??= [0,0,0,0,0]); const a=g[k]; a[0]+=min; a[1]+=up; a[2]+=J["0.15"]; a[3]+=J["0.25"]; a[4]+=J["0.40"];
}
console.log("group | minutes | torso-up reversals/min | frames with a joint moving >0.15 / >0.25 / >0.40 m per frame (per min)");
for (const [k,a] of Object.entries(g).sort()) console.log(k, "|", a[0].toFixed(1), "|", (a[1]/a[0]).toFixed(1), "|", [a[2],a[3],a[4]].map(v=>(v/a[0]).toFixed(1)).join(" / "));
