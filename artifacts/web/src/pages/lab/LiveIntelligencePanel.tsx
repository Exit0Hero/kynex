import { useEffect, useMemo, useRef, useState } from "react";
import { EXERCISES, orchestration } from "@kynex/motion-experimental";
import { runLiveOrchestration, type LivePhase, type LiveView } from "../../lib/models/live-orchestration.ts";

const exercises = (Array.isArray(EXERCISES) ? EXERCISES : Object.values(EXERCISES)) as { id: string; label?: string }[];
const phases: Record<LivePhase, string> = { camera: "Opening camera", models: "Loading models", preflight: "Warming up", running: "Analysing movement", stopping: "Stopping" };
type Frame = orchestration.OrchestratedFrame;
type Confidence = ReturnType<typeof orchestration.summariseMeasurementConfidence>;
const edges = [[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28],[27,29],[29,31],[28,30],[30,32]];
function LandmarkPreview({ frame }: { frame: Frame | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || !canvas.current) return;
    const W = canvas.current.width, H = canvas.current.height;
    ctx.clearRect(0,0,W,H);
    if (!frame) return;
    const obs = frame.observations.find(o => o.role === "primary")?.observation;
    const points = obs?.sets.find(s => s.space === "image-normalized" && s.label === "pose")?.landmarks;
    if (!obs || !points || points.length !== 33 || obs.imageWidth <= 0 || obs.imageHeight <= 0) return;
    const scale = Math.min(W/obs.imageWidth,H/obs.imageHeight);
    const w=obs.imageWidth*scale,h=obs.imageHeight*scale,x=(W-w)/2,y=(H-h)/2;
    const byIndex = new Map(points.map(p => [p.index,p]));
    const valid = (p: typeof points[number] | undefined): p is typeof points[number] => !!p && Number.isFinite(p.x) && Number.isFinite(p.y) && p.x>=0 && p.x<=1 && p.y>=0 && p.y<=1 && (p.confidence??0)>=0.5;
    ctx.strokeStyle="#31c9ad";ctx.lineWidth=3;ctx.lineCap="round";
    for (const [i,j] of edges) {
      const a=byIndex.get(i!),b=byIndex.get(j!); if(!valid(a)||!valid(b))continue;
      ctx.beginPath();ctx.moveTo(x+a.x*w,y+a.y*h);ctx.lineTo(x+b.x*w,y+b.y*h);ctx.stroke();
    }
    ctx.fillStyle="#f7fafc";
    for(const p of points.filter(valid)){ctx.beginPath();ctx.arc(x+p.x*w,y+p.y*h,3,0,Math.PI*2);ctx.fill();}
  },[frame]);
  return <canvas ref={canvas} width={320} height={240} className="w-full rounded-xl bg-slate-900" aria-label="Latest observed primary landmark diagram" />;
}
export function LiveIntelligencePanel() {
  const video=useRef<HTMLVideoElement>(null), controller=useRef<AbortController|null>(null), mounted=useRef(false);
  const [exercise,setExercise]=useState("squat"), [view,setView]=useState<LiveView>("unknown");
  const [phase,setPhase]=useState<LivePhase|null>(null), [err,setErr]=useState<string|null>(null);
  const [stats,setStats]=useState<orchestration.OrchestratorStats|null>(null);
  const [last,setLast]=useState<Frame|null>(null), [clock,setClock]=useState(0);
  const [confidence,setConfidence]=useState<Confidence|null>(null);
  const [ready,setReady]=useState<{ ms:number; models:string[] }|null>(null);
  const [finished,setFinished]=useState(false);
  // P0: models that could not start or were switched off; the test continues on the body-tracking model.
  const [degraded,setDegraded]=useState<orchestration.ModelStatus[]>([]);
  const active=phase!==null;
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;controller.current?.abort();};},[]);
  useEffect(()=>{if(!active)return;const id=setInterval(()=>setClock(performance.now()),200);return()=>clearInterval(id);},[active]);
  const recent=active && last && Math.max(0,clock-last.t)<=500 ? last : null;
  const label=useMemo(()=>exercises.find(x=>x.id===exercise)?.label??exercise,[exercise]);
  async function start() {
    if(!video.current||controller.current)return;
    const c=new AbortController();controller.current=c;
    const frames:Frame[]=[];let lastSummary=0;
    const alive=()=>mounted.current&&controller.current===c;
    setStats(null);setLast(null);setClock(performance.now());setConfidence(null);setReady(null);setErr(null);setFinished(false);setDegraded([]);setPhase("camera");
    try {
      const result=await runLiveOrchestration(video.current,{exerciseId:exercise,view,durationMs:30000},c.signal,{
        phase:p=>{if(alive()&&!c.signal.aborted)setPhase(p);},
        ready:(ms,models)=>{if(alive()&&!c.signal.aborted)setReady({ms,models});},
        models:s=>{if(alive()&&!c.signal.aborted)setDegraded(s.filter(m=>m.state==="failed"));},
        frame:(f,s)=>{
          if(!alive()||c.signal.aborted)return;
          setLast(f);setClock(performance.now());setStats(s);
          frames.push(f);if(frames.length>90)frames.shift();
          if(performance.now()-lastSummary>=1000){
            lastSummary=performance.now();
            setConfidence(orchestration.summariseMeasurementConfidence(frames,view));
          }
        },
      });
      if(alive()&&!c.signal.aborted){setStats(result);setConfidence(orchestration.summariseMeasurementConfidence(frames,view));setFinished(true);}
    }catch(e){if(alive()&&!c.signal.aborted)setErr(e instanceof Error?e.message:String(e));}
    finally{if(alive()){setPhase(null);setLast(null);if(c.signal.aborted){setConfidence(null);setStats(null);}}if(controller.current===c)controller.current=null;}
  }
  function stop(){controller.current?.abort();setPhase("stopping");setLast(null);setConfidence(null);}
  return <section className="card flex flex-col gap-4 p-4 sm:p-6" data-testid="live-intelligence">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-semibold">Live movement intelligence</h2><p className="text-sm text-ink-soft">30-second, on-device research test. No patient results are saved.</p></div><span role="status" className="rounded-full bg-black/5 px-3 py-2 text-sm">{phase?phases[phase]:finished?"Test complete":"Camera off"}</span></div>
    <div className="flex flex-wrap items-end gap-3 text-sm">
      <label className="flex flex-col gap-1">Exercise<select className="rounded-lg border p-2" disabled={active} value={exercise} onChange={e=>setExercise(e.target.value)}>{exercises.map(x=><option key={x.id} value={x.id}>{x.label??x.id}</option>)}</select></label>
      <label className="flex flex-col gap-1">Camera view<select className="rounded-lg border p-2" disabled={active} value={view} onChange={e=>setView(e.target.value as LiveView)}><option value="unknown">Not confirmed</option><option value="front">Front</option><option value="side">Side</option></select></label>
      <button className="btn-primary" disabled={active} onClick={()=>void start()}>Start test</button><button className="btn-secondary" disabled={!active||phase==="stopping"} onClick={stop}>Stop</button>
    </div>
    {err&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{err}</p>}
    {degraded.length>0&&<div role="status" data-testid="live-degraded" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900"><p className="font-medium">Continuing without {degraded.length===1?"one optional model":`${degraded.length} optional models`}; body tracking is unaffected.</p>{degraded.map(m=><p key={m.modelId} className="mt-1 break-words text-xs">{m.modelId}: {m.reason}</p>)}</div>}
    <div className="grid gap-4 md:grid-cols-2">
      <div><p className="mb-2 text-sm font-medium">Camera preview · {label}</p><div className="overflow-hidden rounded-xl bg-slate-900"><video ref={video} muted playsInline className="aspect-video w-full object-contain" /></div></div>
      <div><p className="mb-2 text-sm font-medium">Latest measured landmarks {recent?"":"· awaiting fresh frame"}</p><LandmarkPreview frame={recent}/><p className="mt-1 text-xs text-ink-soft">Separate image-plane diagram, not an overlay or calibrated 3D measurement. Low-confidence points are hidden.</p></div>
    </div>
    {ready&&<p className="text-xs text-ink-soft">Preparation {(ready.ms/1000).toFixed(1)} s. Preflight models: {ready.models.join(", ")||"none"}.</p>}
    {stats&&<div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{[["Submitted",stats.submitted],["Delivered",stats.delivered],["Superseded",stats.superseded],["Errors",stats.errors]].map(([name,n])=><div key={name} className="rounded-xl border p-3"><p className="text-xs text-ink-soft">{name}</p><p className="text-2xl font-semibold tabular-nums">{n}</p></div>)}</div>}
    {confidence&&<div className="rounded-xl border p-3 text-sm"><h3 className="mb-2 font-semibold">Measurement evidence · latest 90 delivered frames</h3>{confidence.rows.length?confidence.rows.map(r=><div key={r.channel} className="flex flex-wrap justify-between gap-2 border-t py-2"><span>{r.channel}</span><span>{r.grade} · {r.accepted}/{r.delivered} accepted samples</span></div>):<p className="text-ink-soft">No supported measurement profile for this exercise/view.</p>}<p className="mt-2 text-xs text-ink-soft">Research evidence grades, not accuracy percentages, repetition counts or technique judgments.</p></div>}
  </section>;
}
