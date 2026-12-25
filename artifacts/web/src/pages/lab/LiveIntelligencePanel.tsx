import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { EXERCISES, getExercise, orchestration } from "@kynex/motion-experimental";
import type { PoseFrame } from "@kynex/motion";
import { motionEngine } from "../../lib/engine.ts";
import { drawPose, useCamera, type FrameTiming } from "../../lib/pose.ts";
import { MAX_OVERLAY_AGE_MS, OverlayLifetime, previewPose } from "../../lib/skeleton-overlay.ts";
import { SessionEvidenceWindow, type ResearchView, SESSION_WINDOW } from "../../lib/models/session-intelligence.ts";
import { drawTiming } from "../../lib/draw-timing.ts";
import { Profiler, type ProfileSnapshot } from "../../lib/lab/profiler.ts";
import { AnalysisBudget, unifiedCameraIntelligence } from "../../lib/models/unified-camera-intelligence.ts";

const exercises = (Array.isArray(EXERCISES) ? EXERCISES : Object.values(EXERCISES)) as { id: string; label?: string }[];
type Confidence = ReturnType<typeof orchestration.summariseMeasurementConfidence>;
const DURATION_MS = 30_000;

/** Observe the exact reviewed patient camera, not a second IMAGE-mode inference loop. */
export function LiveIntelligencePanel() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [exercise,setExercise] = useState("squat");
  const [view,setView] = useState<ResearchView>("unknown");
  const [active,setActive] = useState(false), [finished,setFinished] = useState(false);
  const [confidence,setConfidence] = useState<Confidence|null>(null);
  const [stats,setStats] = useState({ delivered:0, tracked:0, withheld:0, stale:0 });
  const [fresh,setFresh] = useState(false);
  const profiler = useRef(new Profiler());
  const [profile,setProfile] = useState<ProfileSnapshot|null>(null);
  const reconnectBase = useRef(0);
  const running = useRef(false), deadline = useRef<number|null>(null);
  const totals = useRef({ delivered:0, tracked:0, withheld:0, stale:0 });
  const evidence = useRef(new SessionEvidenceWindow(2000));
  const budget = useRef(new AnalysisBudget());
  const lifetime = useRef(new OverlayLifetime(MAX_OVERLAY_AGE_MS));
  const engine = useMemo(() => motionEngine(false), []); // reviewed real-patient defaults, never lab overrides
  const def = getExercise(exercise);
  const focus = useMemo(() => def ? [...new Set(def.required("left").concat(def.required("right")))] : [], [def]);
  const label = exercises.find(x=>x.id===exercise)?.label ?? exercise;
  const clear = useCallback(() => {
    if (canvas.current) canvas.current.getContext("2d")?.clearRect(0,0,canvas.current.width,canvas.current.height);
    lifetime.current.mark(0,false);
    setFresh(false);
  }, []);
  const onFrame = (frame:PoseFrame|null, display?:PoseFrame|null, checked?:PoseFrame|null, timing?:FrameTiming) => {
    if (!running.current || !timing || document.visibilityState!=="visible") return;
    const now = performance.now(), video = cam.videoRef.current;
    if (!video) return;
    const drawing = previewPose(frame,display,timing,now,true);
    if(canvas.current) drawPose(canvas.current,video,drawing.frame,{mirror:false,focus,state:"idle",raw:drawing.fresh?checked:null,observedOnly:true,fit:"contain"});
    const times=drawTiming(timing,performance.now());
    // Count model latency even when nothing is drawn; do not select only the fast frames.
    if(times.inference!==null) profiler.current.add("inference",times.inference);
    const completed=drawTiming(timing,now);
    if(completed.inferToDraw!==null) profiler.current.add("inferToCallback",completed.inferToDraw);
    if (drawing.frame && canvas.current) {
      for(const key of ["inferToDraw","captureToDraw","receiveToDraw"] as const) {
        const ms=times[key]; if(ms!==null) profiler.current.add(key,ms);
      }
    }
    if(frame && !drawing.fresh) totals.current.stale++;
    lifetime.current.mark(drawing.source,!!drawing.frame);
    setFresh(!!drawing.frame);
    totals.current.delivered++;
    if (frame && checked) totals.current.tracked++; else totals.current.withheld++;
    // Only native, identity-selected and guard-checked points are evidence; never the drawing pose.
    try {
      if ((frame as (PoseFrame & {reacquired?:boolean})|null)?.reacquired) { evidence.current.reset(); setConfidence(null); }
      const t = timing.capture ?? timing.t0;
      const frames = evidence.current.add(`${view}|${timing.captureSource??"inference"}`,exercise,t,video.videoWidth,video.videoHeight,timing.primaryObservation,checked);
      if (!frame || !checked) setConfidence(null);
      else if (frames && budget.current.allowed(now)) {
        const started = performance.now();
        const snapshot = unifiedCameraIntelligence(frames,view,orchestration);
        budget.current.complete(now,performance.now()-started);
        setConfidence(snapshot.confidence);
      }
    } catch { evidence.current.reset(); budget.current.disable(); setConfidence(null); }
  };
  const cam = useCamera(onFrame,engine,[],focus);
  const stop = useCallback((complete=false) => {
    running.current=false; deadline.current=null; cam.stop(); clear();
    setStats({...totals.current}); setActive(false); setFinished(complete);
    if (!complete) setConfidence(null);
    evidence.current.reset();
    setProfile(profiler.current.snapshot());
  },[cam.stop,clear]);
  function start() {
    if(running.current) return;
    running.current=true; deadline.current=null; totals.current={delivered:0,tracked:0,withheld:0,stale:0};
    evidence.current.reset(); budget.current=new AnalysisBudget(); clear();
    profiler.current.reset();setProfile(null);reconnectBase.current=cam.reconnects;
    setConfidence(null);setStats({...totals.current});setFinished(false);setActive(true);
    void cam.start("user");
  }
  useEffect(()=>{
    if(!active)return;
    if(cam.status==="error") {running.current=false;deadline.current=null;clear();setConfidence(null);setActive(false);return;}
    if(cam.status==="running" && deadline.current===null) deadline.current=performance.now()+DURATION_MS;
    if(cam.status!=="running") {clear();setConfidence(null);evidence.current.reset();}
    const id = window.setInterval(()=>{
      const now=performance.now();
      if(lifetime.current.expire(now)) {clear();setConfidence(null);}
      setStats({...totals.current});
      if (Math.floor(now/1000)!==Math.floor((now-100)/1000)) setProfile(profiler.current.snapshot(now));
      if(deadline.current!==null && now>=deadline.current) stop(true);
    },100);
    return ()=>window.clearInterval(id);
  },[active,cam.status,cam.streamEpoch,clear,stop]);
  useEffect(()=>{
    const hide=()=>{if(document.visibilityState!=="visible"){clear();setConfidence(null);evidence.current.reset();}};
    document.addEventListener("visibilitychange",hide);
    return ()=>document.removeEventListener("visibilitychange",hide);
  },[clear]);
  return <section className="card flex flex-col gap-4 p-4 sm:p-6" data-testid="live-intelligence">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-semibold">Live movement intelligence</h2><p className="text-sm text-ink-soft">30-second test of the patient camera with reviewed defaults. No patient results are saved.</p></div><span role="status" className="rounded-full bg-black/5 px-3 py-2 text-sm">{active?(cam.status==="running"?"Analysing movement":"Opening camera"):finished?"Test complete":"Camera off"}</span></div>
    <div className="flex flex-wrap items-end gap-3 text-sm">
      <label className="flex flex-col gap-1">Exercise<select className="rounded-lg border p-2" disabled={active} value={exercise} onChange={e=>setExercise(e.target.value)}>{exercises.map(x=><option key={x.id} value={x.id}>{x.label??x.id}</option>)}</select></label>
      <label className="flex flex-col gap-1">Camera view<select className="rounded-lg border p-2" disabled={active} value={view} onChange={e=>setView(e.target.value as ResearchView)}><option value="unknown">Not confirmed</option><option value="front">Front</option><option value="side">Side</option></select></label>
      <button className="btn-primary" disabled={active} onClick={start}>Start test</button><button className="btn-secondary" disabled={!active} onClick={()=>stop()}>Stop</button>
    </div>
    {cam.status==="error"&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{cam.error}</p>}
    <div className="grid gap-4 md:grid-cols-2">
      <div><p className="mb-2 text-sm font-medium">Camera preview · {label}</p><div className="overflow-hidden rounded-xl bg-slate-900"><video ref={cam.videoRef} muted playsInline className="aspect-video w-full object-contain" /></div></div>
      <div><p className="mb-2 text-sm font-medium">Patient skeleton {fresh?"":"· awaiting fresh frame"}</p><div className="aspect-video overflow-hidden rounded-xl bg-slate-900"><canvas ref={canvas} className="h-full w-full" aria-label="Patient camera drawing, shown separately" /></div><p className="mt-1 text-xs text-ink-soft">Same skeleton renderer and freshness policy as the patient camera. Drawing is separate from measurement.</p></div>
    </div>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{[["Delivered",stats.delivered],["Tracked",stats.tracked],["Withheld",stats.withheld],["Stale skeletons",stats.stale],["Reconnects",cam.reconnects-reconnectBase.current]].map(([name,n])=><div key={name} className="rounded-xl border p-3"><p className="text-xs text-ink-soft">{name}</p><p className="text-2xl font-semibold tabular-nums">{n}</p></div>)}</div>
    {profile&&<div className="rounded-xl border p-3 text-sm"><h3 className="mb-2 font-semibold">Browser processing and drawing timing · p95</h3>{([['Inference (all frames)','inference'],['Inference start → callback','inferToCallback'],['Inference start → drawing','inferToDraw'],['Camera capture → drawing','captureToDraw'],['Frame receive → drawing','receiveToDraw']] as const).map(([label,key])=><div key={key} className="flex justify-between gap-2 border-t py-2"><span>{label}</span><span>{profile.stages[key]?`${Math.round(profile.stages[key]!.p95)} ms (${profile.stages[key]!.n} samples)`:"Unavailable"}</span></div>)}<p className="text-xs text-ink-soft">Drawing stages include fresh drawings only. Processing includes withheld frames. Browser timestamps, not physical sensor-to-screen latency.</p></div>}
    {confidence&&<div className="rounded-xl border p-3 text-sm"><h3 className="mb-2 font-semibold">Measurement evidence · latest {SESSION_WINDOW} frames at most</h3>{confidence.rows.length?confidence.rows.map(r=><div key={r.channel} className="flex flex-wrap justify-between gap-2 border-t py-2"><span>{r.channel}</span><span>{r.grade} · {r.accepted}/{r.delivered} accepted samples</span></div>):<p className="text-ink-soft">No supported measurement profile for this exercise/view.</p>}<p className="mt-2 text-xs text-ink-soft">Research evidence grades, not accuracy percentages, repetition counts or technique judgments.</p></div>}
  </section>;
}
