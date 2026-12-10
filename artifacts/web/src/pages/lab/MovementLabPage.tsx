/**
 * Movement Lab (Phase 5, extended in Phase 6; test accounts only, experimental engine). A live movement-analysis
 * workbench built ON the existing Kynex camera engine: useCamera (pose.ts) with the experimental engine and the
 * tester's camera switches, so guards, secondary verification, smoothing and the frame clock are exactly the app's.
 * Phase 6 adds selectable anatomical tracking modes: regional hand / face models run in their own worker, cropped
 * around THIS person's pose landmarks, scheduled so the primary camera is protected, and fused into one anatomy graph
 * (lib/motion-experimental extended) whose detected / derived / estimated points are drawn and counted separately.
 * Everything stays on the device. Nothing here is clinically validated (LIMITATIONS in lib/lab/session.ts).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Me } from "@kynex/api-client-react";
import { DisplaySmoother, EXERCISES, extended, getExercise, PoseSmoother, ViewTracker, type AnatomicalProxy, type FrameReliability, type ViewEstimate } from "@kynex/motion-experimental";
import type { PoseFrame } from "@kynex/motion";
import { Shell } from "../../components/Shell.tsx";
import { useCamera } from "../../lib/pose.ts";
import { resolveSwitches, savedOverrides, SWITCHES_STORAGE_KEY, type CameraSwitches } from "../../lib/camera-switches.ts";
import { analyseFrame, frameAt, LAB_FORMAT_V2, LIMITATIONS, MAX_RECORDING_MS, proxyNames, summarise, toCsv, toJson, type LabFrame, type LabMeta } from "../../lib/lab/session.ts";
import { deleteRecording, getRecording, listRecordings, saveRecording, type LabListing, type LabRecording } from "../../lib/lab/store.ts";
import { ANGLES, DEFAULT_OVERLAY, drawOverlay, type OverlayOptions } from "../../lib/lab/draw.ts";
import { DEFAULT_VIEW3D, draw3d, type Extra3D, type View3D } from "../../lib/lab/skeleton3d.ts";
import { containGeom, decodeExtended, drawExtended, encodeExtended, REGION_CLASSES, REGION_LABEL, SCHEMA_IDS, SOURCE_COLOR, type DecodedPoint, type ExtFrame, type RegionClass } from "../../lib/lab/extended.ts";
import { createRegionalEngine, type ModelInfo, type RegionalEngine } from "../../lib/regional/engine.ts";
import { TimeChart } from "./TimeChart.tsx";

const COLORS = ["#2a76b8", "#d96a1c", "#2f9e73", "#8a5cc2"];
const FREE = { id: "free", label: "Free movement (all limbs)", required: [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28], view: undefined as "front" | "side" | undefined };
const OVERLAY_KEY = "kynex-lab-overlay";
const MODE_KEY = "kynex-lab-mode";
/** Lab verification bundle (Phase 3-5 switches). Off unless the tester turns it on. */
const VERIFY_BUNDLE: Partial<CameraSwitches> = { secondaryVerification: true, secondaryLightning: true, secondaryRobustIdentity: true, jointJumpSecondaryAssisted: true, secondaryRelativeBudgets: true };
const MODES = Object.keys(extended.MODE_LABELS) as extended.TrackingMode[];
const COUNTS = extended.countsOf();
/** Pose-model index of each identifier whose first pose source is the pose model (drawn by the pose overlay already). */
const POSE_INDEX = new Map(extended.SCHEMA.flatMap((d) => { const s = d.sources?.find((x) => x.model === "mp-pose"); return s ? [[d.id, s.index] as const] : []; }));
const MODEL_ASSET: Record<string, string> = { "mp-hand": "models/regional/hand_landmarker.task", "mp-face": "models/regional/face_landmarker.task" };

function loadOverlay(): OverlayOptions { try { return { ...DEFAULT_OVERLAY, ...JSON.parse(localStorage.getItem(OVERLAY_KEY) ?? "{}") }; } catch { return { ...DEFAULT_OVERLAY }; } }
function loadMode(): extended.TrackingMode { try { const m = localStorage.getItem(MODE_KEY) as extended.TrackingMode | null; return m && MODES.includes(m) ? m : "core"; } catch { return "core"; } }
const download = (name: string, data: Blob) => { const a = document.createElement("a"); a.href = URL.createObjectURL(data); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
const fmt = (v: number | null | undefined, d = 0) => (v === null || v === undefined || !Number.isFinite(v) ? "–" : (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d));
const regionSet = (m: extended.TrackingMode) => new Set<RegionClass>(m === "core" ? ["body", "face", "hand", "foot"] : (extended.MODE_REGIONS[m] as RegionClass[]).filter((r) => REGION_CLASSES.includes(r)));

export function MovementLabPage({ me }: { me: Me }) {
  const [tab, setTab] = useState<"live" | "recordings">("live");
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <Shell me={me} title="Movement Lab" subtitle="Experimental · test accounts only · on-device" back={{ label: "Account", href: "/account" }} wide>
      <div className="flex flex-wrap gap-2" role="tablist">
        {(["live", "recordings"] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={`${tab === t ? "btn-primary" : "btn-secondary"} btn-compact`} onClick={() => { setTab(t); setOpenId(null); }}>
            {t === "live" ? "Live analysis" : "Recordings"}
          </button>
        ))}
      </div>
      {tab === "live" ? <LivePanel onSaved={(id) => { setTab("recordings"); setOpenId(id); }} /> : openId ? <PlaybackPanel id={openId} onBack={() => setOpenId(null)} /> : <RecordingsList onOpen={setOpenId} />}
      <details className="card p-4 text-sm text-ink-soft">
        <summary className="cursor-pointer font-semibold text-ink">Measurement limitations</summary>
        <ul className="mt-2 list-disc pl-5">{LIMITATIONS.map((l) => <li key={l}>{l}</li>)}</ul>
      </details>
    </Shell>
  );
}

/* ------------------------------------------------------------------ Live ------------------------------------------------------------------ */

interface LiveState {
  frame: LabFrame | null; proxies: AnatomicalProxy[]; regional: extended.RegionalProxy[]; rel: FrameReliability | null; view: ViewEstimate | null; fps: number; latencyMs: number | null; history: LabFrame[]; labMs: number;
  counts: extended.LiveCounts | null; hands: extended.HandAttachment[]; face: extended.GraphSnapshot["face"]; primaryRatio: number;
}
const EMPTY: LiveState = { frame: null, proxies: [], regional: [], rel: null, view: null, fps: 0, latencyMs: null, history: [], labMs: 0, counts: null, hands: [], face: null, primaryRatio: 1 };

function LivePanel({ onSaved }: { onSaved: (id: string) => void }) {
  const [exerciseId, setExerciseId] = useState("free");
  const def = exerciseId === "free" ? null : getExercise(exerciseId) ?? null;
  const required = useMemo(() => (def ? [...new Set(def.required("left").concat(def.required("right")))] : FREE.required), [def]);
  const requiredView = def?.view;
  const [overlay, setOverlay] = useState<OverlayOptions>(loadOverlay);
  useEffect(() => { try { localStorage.setItem(OVERLAY_KEY, JSON.stringify(overlay)); } catch { /* private mode */ } }, [overlay]);
  const [mode, setModeState] = useState<extended.TrackingMode>(loadMode);
  const [regions, setRegions] = useState<Set<RegionClass>>(() => regionSet(loadMode()));
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [verify, setVerify] = useState(() => !!savedOverrides().secondaryVerification);
  const switches = useMemo(() => resolveSwitches("experimental", savedOverrides()), [verify]); // eslint-disable-line react-hooks/exhaustive-deps
  const engine = useMemo(() => ({ PoseSmoother, DisplaySmoother: switches.displaySmoothing ? DisplaySmoother : null, choice: "experimental", switches, perCameraFrame: switches.cameraFrameScheduling, workerInference: switches.workerInference }), [switches]);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const canvas3d = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const view3d = useRef<View3D>({ ...DEFAULT_VIEW3D });
  const viewTracker = useRef(new ViewTracker({ stable: true }));
  const regional = useRef<RegionalEngine | null>(null);
  const modeRef = useRef(mode); modeRef.current = mode;
  const regionsRef = useRef(regions); regionsRef.current = regions;
  const modesUsed = useRef(new Set<string>());
  const opts = useRef(overlay); opts.current = { ...overlay, mirror: facing === "user" };
  const req = useRef({ required, requiredView }); req.current = { required, requiredView };
  const t0 = useRef(performance.now());
  const latest = useRef<LiveState>(EMPTY);
  const times = useRef<number[]>([]);
  const rec = useRef<{ frames: LabFrame[]; start: number; recorder: MediaRecorder | null; chunks: Blob[]; videoStart: number | null } | null>(null);
  const [recording, setRecording] = useState(false);
  const [ui, setUi] = useState<LiveState>(latest.current);
  const [secondary, setSecondary] = useState<Record<string, unknown> | null>(null);
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [saving, setSaving] = useState(false);
  const [chartSel, setChartSel] = useState<string[]>([]);
  const [chartWin, setChartWin] = useState(10000);
  const [full, setFull] = useState(false);

  const engineFor = () => {
    if (!regional.current) regional.current = createRegionalEngine();
    return regional.current;
  };
  const setMode = (m: extended.TrackingMode) => {
    setModeState(m); setRegions(regionSet(m));
    try { localStorage.setItem(MODE_KEY, m); } catch { /* private mode */ }
    if (m !== "core" || regional.current) engineFor().setMode(m);
  };
  useEffect(() => { if (mode !== "core") engineFor().setMode(mode); return () => { regional.current?.end(); regional.current = null; }; }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const onFrame = useCallback((frame: PoseFrame | null, display?: PoseFrame | null) => {
    const now = performance.now();
    times.current.push(now); while (times.current.length && times.current[0]! < now - 2000) times.current.shift();
    const video = cam.videoRef.current;
    const vw = video?.videoWidth ?? 0, vh = video?.videoHeight ?? 0;
    if (!frame) { if (overlayRef.current) drawOverlay(overlayRef.current, vw, vh, null, [], opts.current); latest.current = { ...latest.current, frame: null }; return; }
    const view = viewTracker.current.update(frame as never);
    const suspect = (frame as { suspect?: number[] }).suspect ?? [];
    const t = now - t0.current;
    const { frame: lf, proxies, reliability } = analyseFrame(frame, t, view, req.current.required, req.current.requiredView, suspect);
    // Extended anatomy: one graph per primary frame (regional models only in modes that use them; never awaited).
    const m = modeRef.current;
    modesUsed.current.add(m);
    const eng = regional.current;
    const snap = eng ? eng.onPrimaryFrame(frame, video && vw ? video : null, vw, vh, now) : new extended.AnatomyGraph().update({ t: now, frameW: vw, frameH: vh, pose: frame });
    const ctxR: extended.RegionalContext = { snapshot: snap, pose: frame, hands: eng?.handsBySide ?? {}, face: eng?.face ?? null, view, aspect: frame.aspect || (vw && vh ? vw / vh : 1) };
    const regionalP = [...extended.handProxies(ctxR), ...extended.footProxies(ctxR, 15, vw, vh), ...extended.headProxies(ctxR), ...extended.trunkProxies(ctxR)];
    for (const p of regionalP) if (p.observable && p.value !== null && Number.isFinite(p.value)) lf.p[p.name] = Math.round(p.value * 100) / 100;
    lf.x = encodeExtended(snap, m);
    const drawn = (display ?? frame).image.map((q) => [q.x, q.y, q.visibility ?? 0]);
    const show = regionsRef.current;
    if (overlayRef.current) {
      const c = overlayRef.current;
      drawOverlay(c, vw, vh, drawn, suspect, { ...opts.current, segments: opts.current.segments && show.has("body"), joints: opts.current.joints && show.has("body") });
      const ctx = c.getContext("2d");
      if (ctx && vw && vh) {
        const pts = decodeExtended(lf.x).filter((p) => { const pi = POSE_INDEX.get(p.id); return !(p.source === "mp-pose" && pi !== undefined && (pi === 0 || pi >= 11)); });
        drawExtended(ctx, pts, { ...containGeom(c.width, c.height, vw, vh), mirror: opts.current.mirror, dpr: Math.min(window.devicePixelRatio || 1, 2) }, show);
      }
    }
    if (canvas3d.current) draw3d(canvas3d.current, lf.wld, lf.img.map((p) => p[2]!), view3d.current, extras3d(lf.x));
    const history = [...latest.current.history, lf].filter((x) => x.t >= t - 30000);
    if (rec.current) {
      rec.current.frames.push({ ...lf, t: Math.round(now - rec.current.start) });
      if (now - rec.current.start > MAX_RECORDING_MS) void stopRef.current(); // bounded local storage
    }
    // Lab's own per-frame cost (analysis + graph + drawing), smoothed: shown so its overhead on the camera loop is visible.
    const labMs = 0.9 * latest.current.labMs + 0.1 * (performance.now() - now);
    latest.current = { frame: lf, proxies, regional: regionalP, rel: reliability, view, fps: times.current.length / 2, latencyMs: frame.t ? now - frame.t : null, history, labMs, counts: snap.counts, hands: snap.hands, face: snap.face, primaryRatio: eng?.scheduler.primaryRatio ?? 1 };
    (window as unknown as { __labStats?: unknown }).__labStats = { fps: latest.current.fps, labMs, latencyMs: latest.current.latencyMs, mode: m, counts: snap.counts, models: eng?.models(now) ?? [],
      hands: { attached: snap.hands.map((h) => h.side), tracked: Object.keys(eng?.handsBySide ?? {}), left: snap.points.get("hand.left_index_tip")?.status, right: snap.points.get("hand.right_index_tip")?.status,
        sizePx: (eng?.hands?.hands ?? []).map((h) => { const xs = h.image.map((q) => q.x * vw), ys = h.image.map((q) => q.y * vh); return Math.round(Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))); }) } };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const cam = useCamera(onFrame, engine as never, def && def.laterality !== "bilateral" ? ["arms", "legs"] : [], required);
  // Panels refresh at ~5 Hz; overlay and 3D are drawn every frame above.
  useEffect(() => { const id = window.setInterval(() => { setUi(latest.current); setSecondary(cam.secondarySummary()); setModels(regional.current?.models() ?? []); }, 200); return () => clearInterval(id); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => cam.stop(), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const f = () => setFull(document.fullscreenElement === stageRef.current && !!stageRef.current); document.addEventListener("fullscreenchange", f); return () => document.removeEventListener("fullscreenchange", f); }, []);
  const start = () => { t0.current = performance.now(); viewTracker.current = new ViewTracker({ stable: true }); latest.current = { ...latest.current, history: [] }; void cam.start(facing); };

  const toggleVerify = () => {
    const next = !verify;
    try {
      const cur = JSON.parse(localStorage.getItem(SWITCHES_STORAGE_KEY) ?? "{}") as Record<string, boolean>;
      for (const k of Object.keys(VERIFY_BUNDLE)) cur[k] = next;
      localStorage.setItem(SWITCHES_STORAGE_KEY, JSON.stringify(cur));
    } catch { /* storage unavailable */ }
    setVerify(next);
    if (cam.status === "running") { cam.stop(); setTimeout(start, 300); }
  };
  const toggleFull = () => { const el = stageRef.current; if (!el) return; if (document.fullscreenElement) void document.exitFullscreen(); else void el.requestFullscreen?.().catch(() => setFull((f) => !f)); };

  const startRecording = () => {
    const stream = cam.videoRef.current?.srcObject as MediaStream | null;
    const state = { frames: [] as LabFrame[], start: performance.now(), recorder: null as MediaRecorder | null, chunks: [] as Blob[], videoStart: null as number | null };
    modesUsed.current = new Set([modeRef.current]);
    if (stream && typeof MediaRecorder !== "undefined") {
      const type = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"].find((m) => MediaRecorder.isTypeSupported(m));
      try {
        const r = new MediaRecorder(stream, type ? { mimeType: type, videoBitsPerSecond: 2_500_000 } : undefined);
        r.ondataavailable = (e) => { if (e.data.size) state.chunks.push(e.data); };
        r.onstart = () => { state.videoStart = performance.now(); };
        r.start(1000);
        state.recorder = r;
      } catch { state.recorder = null; } // landmarks are still recorded
    }
    rec.current = state;
    setRecording(true);
  };
  const stopRef = useRef<() => Promise<void>>(async () => undefined);
  async function stopRecording() {
    const r = rec.current; if (!r) return;
    rec.current = null; setRecording(false); setSaving(true);
    let video: Blob | null = null;
    if (r.recorder && r.recorder.state !== "inactive") {
      await new Promise<void>((res) => { r.recorder!.onstop = () => res(); r.recorder!.stop(); });
      if (r.chunks.length) video = new Blob(r.chunks, { type: r.recorder.mimeType || "video/webm" });
    }
    const v = cam.videoRef.current;
    const id = `lab-${new Date().toISOString().replace(/[:.]/g, "-")}`;
    const mi = regional.current?.models() ?? [];
    const meta: LabMeta = { format: LAB_FORMAT_V2, id, createdAt: new Date().toISOString(), exercise: def?.id ?? null, mirrored: facing === "user", aspect: v && v.videoHeight ? v.videoWidth / v.videoHeight : 4 / 3,
      engine: "experimental", switches: JSON.stringify(switches), appBuild: typeof __KYNEX_APP_BUILD__ === "string" ? __KYNEX_APP_BUILD__ : "unknown",
      durationMs: r.frames.length ? r.frames.at(-1)!.t : 0, limitations: LIMITATIONS,
      extended: { schemaIds: [...SCHEMA_IDS], counts: COUNTS, modes: [...modesUsed.current], models: (["mp-hand", "mp-face"] as const).map((k) => { const x = mi.find((q) => q.kind === k); return { kind: k, asset: MODEL_ASSET[k]!, state: x?.state ?? "unloaded", ...(x?.reason ? { reason: x.reason } : {}) }; }),
        coordinateSystems: ["image-norm (all points, full frame)", "pose-world-m (pose model estimate; derived / estimated points built only from pose points)"] } };
    const ok = await saveRecording({ meta, frames: r.frames, video, videoStartOffsetMs: r.videoStart !== null ? Math.round(r.videoStart - r.start) : 0 });
    setSaving(false);
    if (ok) onSaved(id);
  }

  stopRef.current = stopRecording;
  // Drag to rotate, wheel to zoom the 3D view.
  const drag = useRef<{ x: number; y: number } | null>(null);
  const on3dDown = (e: React.PointerEvent) => { drag.current = { x: e.clientX, y: e.clientY }; (e.target as Element).setPointerCapture(e.pointerId); };
  const on3dMove = (e: React.PointerEvent) => { if (!drag.current) return; view3d.current = { ...view3d.current, yaw: view3d.current.yaw + (e.clientX - drag.current.x) * 0.01, pitch: Math.max(-1.2, Math.min(1.2, view3d.current.pitch + (e.clientY - drag.current.y) * 0.01)) }; drag.current = { x: e.clientX, y: e.clientY }; };
  const on3dWheel = (e: React.WheelEvent) => { view3d.current = { ...view3d.current, zoom: Math.max(0.5, Math.min(3, view3d.current.zoom * (e.deltaY < 0 ? 1.1 : 0.9))) }; };

  const f = ui.frame;
  const allNames = useMemo(() => [...new Set([...ui.proxies.map((p) => p.name), ...ui.regional.map((p) => p.name)])], [ui.proxies, ui.regional]);
  const chartNames = chartSel.length ? chartSel.filter((n) => allNames.includes(n)) : proxyChoice(ui.proxies, overlay.angles);
  const last = ui.history.at(-1)?.t ?? 0;
  const running = cam.status === "running";
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_400px]">
      <section className="flex min-w-0 flex-col gap-3">
        <ModeBar mode={mode} onMode={setMode} regions={regions} onRegions={setRegions} />
        <div ref={stageRef} className={`overflow-hidden bg-black ${full ? "fixed inset-0 z-50 h-screen w-screen" : "relative rounded-2xl"}`} style={full ? undefined : { aspectRatio: "16 / 10", maxHeight: "78vh" }}>
          <video ref={cam.videoRef} className="absolute inset-0 h-full w-full object-contain" style={{ transform: facing === "user" ? "scaleX(-1)" : undefined }} muted playsInline data-testid="lab-video" />
          <canvas ref={overlayRef} className="pointer-events-none absolute inset-0 h-full w-full" data-testid="lab-overlay" />
          <div className="absolute left-2 top-2 flex max-w-[calc(100%-4rem)] flex-wrap gap-1 text-xs">
            <Chip>{cam.status}</Chip>
            {running && <Chip>{ui.fps.toFixed(0)} fps</Chip>}
            {ui.view && <Chip tone={ui.view.view === "changing" || ui.view.view === "uncertain" ? "warn" : "ok"}>view: {ui.view.view} ({Math.round(ui.view.confidence * 100)}%)</Chip>}
            {f && <Chip tone={f.available ? "ok" : "warn"}>{f.available ? "measuring" : "measurement unavailable"}</Chip>}
            {ui.counts && <Chip>{ui.counts.detected} detected · {ui.counts.derived} derived · {ui.counts.estimated} est.</Chip>}
            {recording && <Chip tone="rec">● REC {((performance.now() - (rec.current?.start ?? 0)) / 1000).toFixed(0)} s</Chip>}
          </div>
          <button className="absolute right-2 top-2 rounded-full bg-black/60 px-3 py-1 text-xs font-semibold text-white" onClick={toggleFull} data-testid="lab-fullscreen">{full ? "Exit full screen" : "Full screen"}</button>
          <Legend />
          {cam.status !== "running" && (
            <div className="absolute inset-0 grid place-items-center p-6 text-center text-white">
              <div>
                <p className="font-semibold">{cam.status === "loading" ? "Starting camera and pose model…" : "Camera is off"}</p>
                {cam.error && <p className="mt-1 text-sm text-red-300">{cam.error}</p>}
              </div>
            </div>
          )}
          {full && (
            <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-2">
              {recording ? <button className="btn-primary btn-compact !bg-red-600" onClick={() => void stopRecording()}>Stop &amp; save</button> : <button className="btn-secondary btn-compact" disabled={!running || saving} onClick={startRecording}>Record</button>}
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {cam.status === "running" || cam.status === "loading"
            ? <button className="btn-secondary btn-compact" onClick={() => { if (recording) void stopRecording(); cam.stop(); }}>Stop camera</button>
            : <button className="btn-primary btn-compact" onClick={start} data-testid="lab-start">Start camera</button>}
          <button className="btn-secondary btn-compact" disabled={running} onClick={() => setFacing(facing === "user" ? "environment" : "user")}>{facing === "user" ? "Front camera" : "Back camera"}</button>
          {recording
            ? <button className="btn-primary btn-compact !bg-red-600" onClick={() => void stopRecording()} data-testid="lab-stop-rec">Stop &amp; save</button>
            : <button className="btn-secondary btn-compact" disabled={!running || saving} onClick={startRecording} data-testid="lab-record">{saving ? "Saving…" : "● Record"}</button>}
          <button className={`${verify ? "btn-primary" : "btn-secondary"} btn-compact`} onClick={toggleVerify} title="MoveNet verification, robust identity, secondary-assisted recovery, relative budgets">
            MoveNet verification: {verify ? "on" : "off"}
          </button>
          <span className="text-xs text-ink-soft">Recordings stay on this device · max {MAX_RECORDING_MS / 60000} min</span>
        </div>
        <section className="card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="eyebrow">Live chart</p>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select className="max-w-[16rem] rounded-lg border border-line p-1" value="" onChange={(e) => { const n = e.target.value; if (n) setChartSel([...new Set([...chartNames, n])].slice(-4)); }} aria-label="Add a measurement to the chart">
                <option value="">+ add measurement</option>
                {allNames.map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
              {[5000, 10000, 30000].map((wv) => <button key={wv} className={`rounded-full px-2 py-1 font-semibold ${chartWin === wv ? "bg-ink text-white" : "bg-black/5"}`} onClick={() => setChartWin(wv)}>{wv / 1000} s</button>)}
            </div>
          </div>
          <div className="mt-1 flex flex-wrap gap-1 text-xs">{chartNames.map((n, i) => <button key={n} className="rounded-full px-2 py-0.5 text-white" style={{ background: COLORS[i % COLORS.length] }} onClick={() => setChartSel(chartNames.filter((x) => x !== n))} title="Remove from chart">{n} ✕</button>)}</div>
          <TimeChart series={chartNames.map((n, i) => ({ name: n, color: COLORS[i % COLORS.length]!, points: ui.history.map((h) => [h.t, h.p[n] ?? null] as [number, number | null]) }))} windowMs={ui.history.length ? [last - chartWin, last] : undefined} />
        </section>
      </section>

      <aside className="flex min-w-0 flex-col gap-3">
        <ExtendedPanel counts={ui.counts} models={models} mode={mode} hands={ui.hands} face={ui.face} primaryRatio={ui.primaryRatio} onRetry={(k) => regional.current?.retry(k)} />
        <MeasurementTabs proxies={ui.proxies} regional={ui.regional} />
        <details className="card p-4" open>
          <summary className="cursor-pointer eyebrow">Estimated 3D skeleton</summary>
          <canvas ref={canvas3d} className="mt-2 h-72 w-full cursor-grab touch-none rounded-xl" onPointerDown={on3dDown} onPointerMove={on3dMove} onPointerUp={() => (drag.current = null)} onWheel={on3dWheel} data-testid="lab-3d" />
          <button className="mt-2 text-xs font-semibold text-ink-soft underline" onClick={() => { view3d.current = { ...DEFAULT_VIEW3D }; }}>Reset view</button>
        </details>
        <details className="card p-4 text-sm">
          <summary className="cursor-pointer eyebrow">Exercise context</summary>
          <select className="mt-2 w-full min-w-0 rounded-lg border border-line p-2" value={exerciseId} onChange={(e) => { setExerciseId(e.target.value); const d = getExercise(e.target.value); if (d) setMode(extended.modeForExercise(d.region)); }} disabled={running}>
            <option value="free">{FREE.label}</option>
            {EXERCISES.map((e) => <option key={e.id} value={e.id}>{e.name.en} ({e.view} view)</option>)}
          </select>
          <p className="mt-1 text-xs text-ink-soft">Sets which joints must be observed, which camera view the measurement needs, and suggests a tracking mode.</p>
        </details>
        <OverlaySettings value={overlay} onChange={setOverlay} />
        <ReliabilityPanel rel={ui.rel} view={ui.view} latencyMs={ui.latencyMs} labMs={ui.labMs} />
        {verify && <VerificationPanel summary={secondary} />}
      </aside>
    </div>
  );
}

function extras3d(x: ExtFrame | undefined): Extra3D[] {
  if (!x) return [];
  const out: Extra3D[] = [];
  for (let k = 0; k + 3 < x.w.length; k += 4) {
    const id = SCHEMA_IDS[x.w[k]!]; const d = id ? extended.SCHEMA_BY_ID.get(id) : undefined;
    if (!d || d.kind === "detected") continue;
    out.push({ id: d.id, kind: d.kind, x: x.w[k + 1]!, y: x.w[k + 2]!, z: x.w[k + 3]! });
  }
  return out;
}

function ModeBar({ mode, onMode, regions, onRegions }: { mode: extended.TrackingMode; onMode: (m: extended.TrackingMode) => void; regions: Set<RegionClass>; onRegions: (r: Set<RegionClass>) => void }) {
  return (
    <div className="card flex flex-col gap-2 p-3">
      <div className="flex items-center gap-2 overflow-x-auto" role="tablist" aria-label="Tracking mode">
        <span className="shrink-0 text-xs font-semibold text-ink-soft">Tracking</span>
        {MODES.map((m) => (
          <button key={m} role="tab" aria-selected={mode === m} data-testid={`lab-mode-${m}`} className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold ${mode === m ? "bg-ink text-white" : "bg-black/5 text-ink"}`} onClick={() => onMode(m)}>
            {extended.MODE_LABELS[m].replace(" (33 points)", "")}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <span className="text-xs font-semibold text-ink-soft">Show</span>
        {REGION_CLASSES.map((r) => (
          <label key={r} className="inline-flex items-center gap-1" data-testid={`lab-region-${r}`}>
            <input type="checkbox" checked={regions.has(r)} onChange={(e) => { const n = new Set(regions); if (e.target.checked) n.add(r); else n.delete(r); onRegions(n); }} />{REGION_LABEL[r]}
          </label>
        ))}
        <span className="text-xs text-ink-soft">{describeMode(mode)}</span>
      </div>
    </div>
  );
}
function describeMode(m: extended.TrackingMode): string {
  const plan = extended.MODE_PLAN[m];
  const parts = Object.entries(plan).map(([k, ms]) => `${k === "mp-hand" ? "hand model" : "face model"} every ${ms} ms`);
  return parts.length ? `Pose model + ${parts.join(" + ")} (slows down if the camera needs the device)` : "Pose model only (33 points + derived / estimated)";
}

function Legend() {
  return (
    <div className="pointer-events-none absolute bottom-2 left-2 flex flex-wrap gap-2 rounded-lg bg-black/55 px-2 py-1 text-[11px] text-white">
      <span><i className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: SOURCE_COLOR["mp-pose"] }} />pose model</span>
      <span><i className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: SOURCE_COLOR["mp-hand"] }} />hand model</span>
      <span><i className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: SOURCE_COLOR["mp-face"] }} />face model</span>
      <span><i className="mr-1 inline-block h-2 w-2 rounded-full border-2" style={{ borderColor: SOURCE_COLOR.derived }} />derived</span>
      <span><i className="mr-1 inline-block h-2 w-2 rotate-45 border-2 border-dashed" style={{ borderColor: SOURCE_COLOR.estimated }} />estimated</span>
    </div>
  );
}

function ExtendedPanel({ counts, models, mode, hands, face, primaryRatio, onRetry }: { counts: extended.LiveCounts | null; models: ModelInfo[]; mode: extended.TrackingMode; hands: extended.HandAttachment[]; face: extended.GraphSnapshot["face"]; primaryRatio: number; onRetry: (k: "mp-hand" | "mp-face") => void }) {
  const stat = (k: string, v: React.ReactNode, hint?: string) => <div className="rounded-xl bg-black/[0.03] p-2" title={hint}><div className="text-lg font-bold leading-tight">{v}</div><div className="text-[11px] leading-tight text-ink-soft">{k}</div></div>;
  return (
    <section className="card p-4 text-sm" data-testid="lab-extended">
      <p className="eyebrow">Extended anatomy</p>
      <p className="mt-1 text-xs text-ink-soft">Schema: {COUNTS.total} identifiers = {COUNTS.detected} a model can detect ({COUNTS.detectedByPoseModel} pose model, {COUNTS.detectedRegionalOnly} hand / face models only) + {COUNTS.derived} derived + {COUNTS.estimated} estimated. Identifiers are not detections.</p>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4" data-testid="lab-counts">
        {stat("detected now (unique)", counts?.detected ?? "–", "Distinct anatomical identifiers observed by a model on this frame; a point two models see counts once")}
        {stat("beyond the 33-point pose model", counts?.beyondPose ?? "–")}
        {stat("derived now", counts?.derived ?? "–")}
        {stat("estimated now", counts?.estimated ?? "–")}
      </div>
      {counts && <p className="mt-1 text-xs text-ink-soft">By model now: pose {counts.byModel["mp-pose"]} · hand {counts.byModel["mp-hand"]} · face {counts.byModel["mp-face"]}{hands.length ? ` · hands: ${hands.map((h) => (h.side ? `${h.side}${h.method === "handedness" ? " (label only)" : ""}${h.handednessAgrees === false ? " (label disagrees)" : ""}` : "rejected")).join(", ")}` : ""}{face ? ` · face ${face.attached ? "attached" : `not used (${face.reason ?? ""})`}` : ""}</p>}
      <table className="mt-2 w-full text-xs" data-testid="lab-models">
        <thead><tr className="text-left text-ink-soft"><th className="py-1">Model</th><th>State</th><th>Every</th><th>Time</th><th>Runs</th></tr></thead>
        <tbody>
          <tr className="border-t border-line"><td className="py-1">MediaPipe Pose (primary)</td><td className="font-semibold text-emerald-700">running</td><td>each frame</td><td>–</td><td>{primaryRatio > 1.25 ? <span className="text-amber-700">frame gap ×{primaryRatio.toFixed(2)}</span> : "protected"}</td></tr>
          {(["mp-hand", "mp-face"] as const).map((k) => {
            const m = models.find((x) => x.kind === k);
            const used = extended.MODE_PLAN[mode][k] !== undefined;
            const st = !m || (!used && m.state === "unloaded") ? "off in this mode" : m.state;
            return (
              <tr key={k} className="border-t border-line" title={m?.reason ?? ""}>
                <td className="py-1">{k === "mp-hand" ? "MediaPipe Hand" : "MediaPipe Face"}</td>
                <td className={`font-semibold ${st === "ready" ? "text-emerald-700" : st === "failed" || st === "disabled" ? "text-red-700" : "text-ink-soft"}`}>{st}{(st === "failed" || st === "disabled") && <button className="ml-1 underline" onClick={() => onRetry(k)}>retry</button>}</td>
                <td>{m?.intervalMs ? `${Math.round(m.intervalMs)} ms` : "–"}</td>
                <td>{m?.inferMedMs ? `${Math.round(m.inferMedMs)} ms` : "–"}</td>
                <td>{m ? `${m.results}/${m.dispatches}` : "–"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {models.some((m) => m.reason) && <p className="mt-1 text-xs text-red-700">{models.filter((m) => m.reason).map((m) => `${m.kind}: ${m.reason}`).join(" · ")}</p>}
      <p className="mt-1 text-[11px] text-ink-soft">Not available here: RTMW whole-body and MediaPipe Holistic (model files could not be obtained).</p>
    </section>
  );
}

type TabKey = "body" | "trunk" | "hand" | "foot" | "head";
const TAB_LABEL: Record<TabKey, string> = { body: "Limbs", trunk: "Trunk", hand: "Hands", foot: "Feet", head: "Head & neck" };
function MeasurementTabs({ proxies, regional }: { proxies: AnatomicalProxy[]; regional: extended.RegionalProxy[] }) {
  const [tab, setTab] = useState<TabKey>("body");
  const rows = (k: TabKey): { name: string; value: number | null; unit: string; source: string; observable: boolean; reason?: string }[] => {
    if (k === "body") return proxies.filter((p) => !/trunk|pelvic|shoulder-pelvis|cervical/.test(p.name)).map((p) => ({ ...p }));
    if (k === "trunk") return [...proxies.filter((p) => /trunk|pelvic|shoulder-pelvis/.test(p.name)), ...regional.filter((p) => p.group === "trunk")];
    if (k === "head") return [...proxies.filter((p) => /cervical/.test(p.name)), ...regional.filter((p) => p.group === "head")];
    return regional.filter((p) => p.group === k);
  };
  const list = rows(tab);
  return (
    <section className="card p-4">
      <p className="eyebrow">Measurements (live)</p>
      <div className="mt-2 flex gap-1 overflow-x-auto" role="tablist">
        {(Object.keys(TAB_LABEL) as TabKey[]).map((k) => {
          const n = rows(k).filter((r) => r.observable && r.value !== null).length;
          return <button key={k} role="tab" aria-selected={tab === k} data-testid={`lab-region-tab-${k}`} className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${tab === k ? "bg-ink text-white" : "bg-black/5"}`} onClick={() => setTab(k)}>{TAB_LABEL[k]} <span className="opacity-70">{n}</span></button>;
        })}
      </div>
      <ProxyTable proxies={list} />
    </section>
  );
}

function proxyChoice(proxies: AnatomicalProxy[], angles: string[]): string[] {
  const wanted = angles.map((a) => `${a.split(" ")[0]} ${a.split(" ")[1] === "knee" ? "knee flexion" : a.split(" ")[1] === "hip" ? "hip flexion" : a.split(" ")[1] === "elbow" ? "elbow flexion" : a.split(" ")[1] === "shoulder" ? "shoulder elevation proxy" : "ankle dorsiflexion proxy"}`);
  const names = proxies.map((p) => p.name);
  const pick = wanted.filter((w) => names.includes(w));
  return (pick.length ? pick : names.filter((n) => n.includes("knee flexion"))).slice(0, 4);
}

function Chip({ children, tone = "plain" }: { children: React.ReactNode; tone?: "plain" | "ok" | "warn" | "rec" }) {
  const c = tone === "ok" ? "bg-emerald-600/90" : tone === "warn" ? "bg-amber-600/90" : tone === "rec" ? "bg-red-600" : "bg-black/60";
  return <span className={`rounded-full px-2 py-1 font-semibold text-white ${c}`}>{children}</span>;
}

function OverlaySettings({ value, onChange }: { value: OverlayOptions; onChange: (o: OverlayOptions) => void }) {
  const set = <K extends keyof OverlayOptions>(k: K, v: OverlayOptions[K]) => onChange({ ...value, [k]: v });
  return (
    <details className="card p-4">
      <summary className="cursor-pointer eyebrow">Overlay</summary>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {(["segments", "joints", "labels", "showSuspect"] as const).map((k) => (
          <label key={k} className="inline-flex items-center gap-1"><input type="checkbox" checked={value[k]} onChange={(e) => set(k, e.target.checked)} />{k === "showSuspect" ? "suspect joints" : k}</label>
        ))}
        <label className="inline-flex items-center gap-1">width <input type="range" min={1} max={6} value={value.lineWidth} onChange={(e) => set("lineWidth", Number(e.target.value))} /></label>
        <label className="inline-flex items-center gap-1">colour <input type="color" value={value.color} onChange={(e) => set("color", e.target.value)} /></label>
      </div>
      <p className="mt-2 text-xs font-semibold">Joint angles on the video (2D, picture plane)</p>
      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm">
        {Object.keys(ANGLES).map((a) => (
          <label key={a} className="inline-flex items-center gap-1"><input type="checkbox" checked={value.angles.includes(a)} onChange={(e) => set("angles", e.target.checked ? [...value.angles, a] : value.angles.filter((x) => x !== a))} />{a}</label>
        ))}
      </div>
    </details>
  );
}

function ReliabilityPanel({ rel, view, latencyMs, labMs }: { rel: FrameReliability | null; view: ViewEstimate | null; latencyMs: number | null; labMs: number }) {
  const row = (k: string, v: React.ReactNode, ok?: boolean) => <div className="flex justify-between gap-3 border-b border-line py-1 last:border-0"><span className="text-ink-soft">{k}</span><span className={ok === false ? "font-semibold text-amber-700" : "font-semibold"}>{v}</span></div>;
  return (
    <details className="card p-4 text-sm" data-testid="lab-reliability">
      <summary className="cursor-pointer eyebrow">Reliability (separate indicators, no combined score){rel ? ` · ${rel.measurementAvailable ? "measuring" : "unavailable"}` : ""}</summary>
      {!rel || !view ? <p className="text-ink-soft">No pose yet.</p> : <>
        {row("Camera view", `${view.view} · ${Math.round(view.confidence * 100)}%${view.turnDeg !== null ? ` · turn ${Math.round(view.turnDeg)}°` : ""}`, view.view !== "uncertain" && view.view !== "changing")}
        {row("Camera roll (upright)", view.rollDeg === null ? "–" : `${Math.round(view.rollDeg)}°`, view.rollDeg === null || Math.abs(view.rollDeg) < 15)}
        {view.mirroredSuspected && row("Video source", "probably mirrored", false)}
        {row("Lowest visibility (required joints)", rel.observation.toFixed(2), rel.observation >= 0.5)}
        {row("Not observed", rel.occluded.length ? rel.occluded.join(", ") : "none", !rel.occluded.length)}
        {row("Temporal suspect (guard)", rel.temporalSuspect.length ? rel.temporalSuspect.join(", ") : "none", !rel.temporalSuspect.length)}
        {row("Torso geometry", rel.geometry, rel.geometry !== "implausible")}
        {row("View supports measurement", rel.viewpoint.supported ? "yes" : rel.viewpoint.reason ?? "no", rel.viewpoint.supported)}
        {row("Measurement", rel.measurementAvailable ? "available" : "unavailable", rel.measurementAvailable)}
        {row("Pipeline latency (inference start → screen)", latencyMs === null ? "–" : `${Math.round(latencyMs)} ms`)}
        {row("Lab analysis + graph + drawing per frame", `${labMs.toFixed(1)} ms`)}
      </>}
    </details>
  );
}

/** Live counters of the MoveNet verification running inside the camera engine (agreement, not ground truth). */
function VerificationPanel({ summary }: { summary: Record<string, unknown> | null }) {
  const s = summary as null | { dispatches: number; results: number; confirms: number; vetoes: number; timeouts: number; failures: number; inferMedMs: number | null; suspended: string | null; relativeBaseline: { cost: number; gap: number } | null; client?: { backend?: string | null } };
  return (
    <details className="card p-4 text-sm" data-testid="lab-verification" open>
      <summary className="cursor-pointer eyebrow">MoveNet verification (second model)</summary>
      {!s ? <p className="text-ink-soft">Starts with the camera.</p> : (
        <div className="mt-1 grid grid-cols-2 gap-x-4 gap-y-1">
          <span className="text-ink-soft">Checks run</span><span className="font-semibold">{s.results} / {s.dispatches}</span>
          <span className="text-ink-soft">Confirmed holds</span><span className="font-semibold">{s.confirms}</span>
          <span className="text-ink-soft">Vetoed joints (frames)</span><span className="font-semibold">{s.vetoes}</span>
          <span className="text-ink-soft">Timeouts / failures</span><span className="font-semibold">{s.timeouts} / {s.failures}</span>
          <span className="text-ink-soft">Second-model time</span><span className="font-semibold">{s.inferMedMs === null ? "–" : `${Math.round(s.inferMedMs)} ms`} {s.client?.backend ? `(${s.client.backend})` : ""}</span>
          <span className="text-ink-soft">Device baseline</span><span className="font-semibold">{s.relativeBaseline ? `${Math.round(s.relativeBaseline.cost)} ms / frame` : "measuring…"}</span>
          {s.suspended && <><span className="text-ink-soft">Paused because</span><span className="font-semibold text-amber-700">{s.suspended}</span></>}
        </div>
      )}
      <p className="mt-2 text-xs text-ink-soft">The second model only checks the main one when a joint looks wrong; it can hide a joint or confirm it, never move it. Agreement between two models is not ground truth.</p>
    </details>
  );
}

const SOURCE_TAG: Record<string, string> = { "estimated-3d": "pose 3D est.", "image-2d": "2D image", "hand-model-3d": "hand model 3D", "hand-model-2d": "hand model 2D", "face-model": "face model", "cross-model": "pose + regional" };
function ProxyTable({ proxies }: { proxies: { name: string; value: number | null; unit: string; source: string; observable: boolean; reason?: string }[] }) {
  if (!proxies.length) return <p className="mt-2 text-sm text-ink-soft">Nothing here in this mode yet.</p>;
  return (
    <table className="mt-2 w-full text-sm" data-testid="lab-proxies">
      <tbody>
        {proxies.map((p) => (
          <tr key={p.name} className="border-t border-line align-top" title={p.reason ?? ""}>
            <td className="py-1 pr-2 leading-tight">{p.name}<span className="ml-1 rounded bg-black/5 px-1 text-[10px] text-ink-soft">{SOURCE_TAG[p.source] ?? p.source}</span></td>
            <td className="whitespace-nowrap py-1 text-right font-semibold">{p.observable && p.value !== null ? `${fmt(p.value, p.unit === "ratio" ? 2 : 0)}${p.unit === "deg" ? "°" : ""}` : <span className="text-xs font-normal text-amber-700" title={p.reason}>n/a{p.reason ? ` · ${p.reason.length > 38 ? `${p.reason.slice(0, 36)}…` : p.reason}` : ""}</span>}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* --------------------------------------------------------------- Recordings --------------------------------------------------------------- */

function RecordingsList({ onOpen }: { onOpen: (id: string) => void }) {
  const [items, setItems] = useState<LabListing[] | null>(null);
  const [quota, setQuota] = useState<{ usage: number; quota: number } | null>(null);
  useEffect(() => { void listRecordings().then(setItems); void navigator.storage?.estimate?.().then((e) => setQuota(e.usage !== undefined && e.quota !== undefined ? { usage: e.usage, quota: e.quota } : null)).catch(() => undefined); }, []);
  if (!items) return <p className="text-ink-soft">Loading…</p>;
  return (
    <div className="flex flex-col gap-2">
      {quota && <p className="text-xs text-ink-soft">This browser's storage for the app: {(quota.usage / 1048576).toFixed(0)} MB used of {(quota.quota / 1048576).toFixed(0)} MB available. Recordings never leave the device unless you export them.</p>}
      {!items.length ? <p className="card p-4 text-ink-soft">No recordings yet. Start the camera in Live analysis and press Record.</p> : (
        <ul className="card divide-y divide-line" data-testid="lab-recordings">
          {items.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 p-3">
              <span><span className="font-semibold">{new Date(r.createdAt).toLocaleString()}</span><span className="block text-xs text-ink-soft">{(r.durationMs / 1000).toFixed(1)} s · {r.frames} frames · {r.exercise ?? "free movement"} · {r.hasVideo ? "video + landmarks" : "landmarks only"}</span></span>
              <button className="btn-secondary btn-compact" onClick={() => onOpen(r.id)}>Open</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function PlaybackPanel({ id, onBack }: { id: string; onBack: () => void }) {
  const [rec, setRec] = useState<LabRecording | null | undefined>(undefined);
  const [t, setT] = useState(0);
  const [overlay, setOverlay] = useState<OverlayOptions>(loadOverlay);
  const [speed, setSpeed] = useState(1);
  const [regions, setRegions] = useState<Set<RegionClass>>(() => new Set(REGION_CLASSES));
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const canvas3d = useRef<HTMLCanvasElement | null>(null);
  const view3d = useRef<View3D>({ ...DEFAULT_VIEW3D });
  const url = useMemo(() => (rec?.video ? URL.createObjectURL(rec.video) : null), [rec]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  useEffect(() => { void getRecording(id).then(setRec); }, [id]);
  const names = useMemo(() => (rec ? proxyNames(rec.frames) : []), [rec]);
  const ids = rec?.meta.extended?.schemaIds ?? SCHEMA_IDS;
  const [chosen, setChosen] = useState<string[]>([]);
  useEffect(() => { if (names.length && !chosen.length) setChosen(names.filter((n) => /knee flexion$/.test(n)).slice(0, 2)); }, [names]); // eslint-disable-line react-hooks/exhaustive-deps
  const duration = rec?.meta.durationMs ?? 0;
  const render = useCallback((tm: number) => {
    if (!rec) return;
    const f = frameAt(rec.frames, tm);
    const v = videoRef.current;
    const vw = v?.videoWidth || Math.round(480 * rec.meta.aspect), vh = v?.videoHeight || 480;
    const c = overlayRef.current;
    if (c) {
      drawOverlay(c, vw, vh, f?.img ?? null, f?.suspect ?? [], { ...overlay, mirror: rec.meta.mirrored, segments: overlay.segments && regions.has("body"), joints: overlay.joints && regions.has("body") });
      const ctx = c.getContext("2d");
      // Phase 5 recordings have no extended observations: only the pose overlay is drawn (backward compatible).
      if (ctx && f?.x) drawExtended(ctx, decodeExtended(f.x, ids).filter((p) => { const pi = POSE_INDEX.get(p.id); return !(p.source === "mp-pose" && pi !== undefined && (pi === 0 || pi >= 11)); }), { ...containGeom(c.width, c.height, vw, vh), mirror: rec.meta.mirrored, dpr: Math.min(window.devicePixelRatio || 1, 2) }, regions);
    }
    if (canvas3d.current) draw3d(canvas3d.current, f?.wld ?? null, f?.img.map((p) => p[2]!) ?? null, view3d.current, extras3d(f?.x));
  }, [rec, overlay, regions, ids]);
  // Video drives time when present (synchronised by the recorder's start offset); otherwise a timer does.
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const v = videoRef.current;
      if (v && rec?.video) { const tm = v.currentTime * 1000 + (rec.videoStartOffsetMs ?? 0); setT(tm); render(tm); }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [rec, render]);
  useEffect(() => { if (!rec?.video) render(t); }, [t, rec, render]);
  useEffect(() => { if (videoRef.current) videoRef.current.playbackRate = speed; }, [speed]);
  const seek = (tm: number) => { const c = Math.max(0, Math.min(duration, tm)); if (videoRef.current && rec?.video) videoRef.current.currentTime = Math.max(0, (c - (rec.videoStartOffsetMs ?? 0)) / 1000); setT(c); };
  const step = (dir: 1 | -1) => {
    if (!rec) return;
    videoRef.current?.pause();
    const i = rec.frames.findIndex((x) => x.t > t);
    const k = dir > 0 ? (i < 0 ? rec.frames.length - 1 : i) : Math.max(0, (i < 0 ? rec.frames.length : i) - 2);
    seek(rec.frames[k]!.t);
  };
  if (rec === undefined) return <p className="text-ink-soft">Loading…</p>;
  if (rec === null) return <p className="card p-4">Recording not found on this device. <button className="underline" onClick={onBack}>Back</button></p>;
  const f = frameAt(rec.frames, t);
  const summaries = names.map((n) => summarise(rec.frames, n));
  const base = rec.meta.id;
  const drag = { cur: null as { x: number; y: number } | null };
  const fpts: DecodedPoint[] = decodeExtended(f?.x, ids);
  return (
    <div className="flex flex-col gap-4" data-testid="lab-playback">
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn-secondary btn-compact" onClick={onBack}>← All recordings</button>
        <span className="text-sm text-ink-soft">{new Date(rec.meta.createdAt).toLocaleString()} · {(duration / 1000).toFixed(1)} s · {rec.frames.length} frames · {rec.meta.exercise ?? "free movement"} · format {rec.meta.format.split("/")[1]}</span>
      </div>
      <SessionSummary rec={rec} summaries={summaries} />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_400px]">
        <section className="flex min-w-0 flex-col gap-2">
          {rec.frames.some((x) => x.x) && <div className="card flex flex-wrap items-center gap-x-3 gap-y-1 p-3 text-sm">
            <span className="text-xs font-semibold text-ink-soft">Show</span>
            {REGION_CLASSES.map((r) => <label key={r} className="inline-flex items-center gap-1"><input type="checkbox" checked={regions.has(r)} onChange={(e) => { const n = new Set(regions); if (e.target.checked) n.add(r); else n.delete(r); setRegions(n); }} />{REGION_LABEL[r]}</label>)}
          </div>}
          <div className="relative overflow-hidden rounded-2xl bg-black" style={{ aspectRatio: `${rec.meta.aspect}`, maxHeight: "75vh" }}>
            {url ? <video ref={videoRef} src={url} className="absolute inset-0 h-full w-full object-contain" style={{ transform: rec.meta.mirrored ? "scaleX(-1)" : undefined }} playsInline muted data-testid="lab-playback-video" />
              : <p className="absolute inset-0 grid place-items-center text-sm text-white/70">No video saved (browser could not record); landmarks only.</p>}
            <canvas ref={overlayRef} className="pointer-events-none absolute inset-0 h-full w-full" />
            <Legend />
          </div>
          <input type="range" min={0} max={Math.max(1, duration)} value={Math.min(t, duration)} onChange={(e) => seek(Number(e.target.value))} aria-label="Playback position" />
          <div className="flex flex-wrap items-center gap-2">
            {url && <button className="btn-primary btn-compact" onClick={() => { const v = videoRef.current; if (v) void (v.paused ? v.play() : v.pause()); }}>Play / pause</button>}
            <button className="btn-secondary btn-compact" onClick={() => step(-1)}>◀ frame</button>
            <button className="btn-secondary btn-compact" onClick={() => step(1)}>frame ▶</button>
            <label className="text-sm">speed <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>{[0.25, 0.5, 1].map((s) => <option key={s} value={s}>{s}×</option>)}</select></label>
            <span className="text-sm font-semibold">{(t / 1000).toFixed(2)} s</span>
            {f && <Chip tone={f.available ? "ok" : "warn"}>{f.available ? `view ${f.view}` : `unavailable: ${f.why[0] ?? ""}`}</Chip>}
            {f?.x && <Chip>{f.x.m} · {f.x.c[0]} detected · {f.x.c[1]} derived · {f.x.c[2]} est.</Chip>}
          </div>
          <section className="card p-4">
            <p className="eyebrow">Measurements over time</p>
            <TimeChart series={chosen.map((n, i) => ({ name: n, color: COLORS[i % COLORS.length]!, points: rec.frames.map((x) => [x.t, x.p[n] ?? null] as [number, number | null]) }))} cursor={t} />
            <details className="mt-2"><summary className="cursor-pointer text-xs font-semibold">Choose measurements ({chosen.length}/4)</summary>
              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                {names.map((n) => <label key={n} className="inline-flex items-center gap-1"><input type="checkbox" checked={chosen.includes(n)} onChange={(e) => setChosen(e.target.checked ? [...chosen, n].slice(-4) : chosen.filter((x) => x !== n))} />{n}</label>)}
              </div>
            </details>
          </section>
        </section>
        <aside className="flex min-w-0 flex-col gap-3">
          <details className="card p-4" open>
            <summary className="cursor-pointer eyebrow">Estimated 3D at {(t / 1000).toFixed(2)} s</summary>
            <canvas ref={canvas3d} className="mt-2 h-72 w-full cursor-grab touch-none rounded-xl"
              onPointerDown={(e) => { drag.cur = { x: e.clientX, y: e.clientY }; (e.target as Element).setPointerCapture(e.pointerId); }}
              onPointerMove={(e) => { if (!drag.cur) return; view3d.current = { ...view3d.current, yaw: view3d.current.yaw + (e.clientX - drag.cur.x) * 0.01, pitch: Math.max(-1.2, Math.min(1.2, view3d.current.pitch + (e.clientY - drag.cur.y) * 0.01)) }; drag.cur = { x: e.clientX, y: e.clientY }; render(t); }}
              onPointerUp={() => { drag.cur = null; }} onWheel={(e) => { view3d.current = { ...view3d.current, zoom: Math.max(0.5, Math.min(3, view3d.current.zoom * (e.deltaY < 0 ? 1.1 : 0.9))) }; render(t); }} />
          </details>
          {fpts.length > 0 && <details className="card p-4 text-xs">
            <summary className="cursor-pointer eyebrow">Points on this frame ({fpts.length})</summary>
            <ul className="mt-2 max-h-60 overflow-y-auto">{fpts.map((p) => <li key={p.id} className="flex justify-between gap-2 border-t border-line py-0.5"><span>{p.id}</span><span className="text-ink-soft">{p.kind} · {p.source}{p.ageMs ? ` · ${p.ageMs} ms old` : ""}</span></li>)}</ul>
          </details>}
          <OverlaySettings value={overlay} onChange={setOverlay} />
          <section className="card p-4">
            <p className="eyebrow">Exports (saved to this device)</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button className="btn-secondary btn-compact" onClick={() => download(`${base}.json`, new Blob([toJson(rec.meta, rec.frames)], { type: "application/json" }))}>JSON (all data)</button>
              <button className="btn-secondary btn-compact" onClick={() => download(`${base}.csv`, new Blob([toCsv(rec.frames, names)], { type: "text/csv" }))}>CSV (measurements)</button>
              {rec.video && <button className="btn-secondary btn-compact" onClick={() => download(`${base}.${rec.video!.type.includes("mp4") ? "mp4" : "webm"}`, rec.video!)}>Video</button>}
              <button className="btn-secondary btn-compact" onClick={() => { const c = snapshot(videoRef.current, overlayRef.current); if (c) c.toBlob((b) => b && download(`${base}-${Math.round(t)}ms.png`, b)); }}>Snapshot PNG</button>
              <button className="btn-secondary btn-compact !text-bad" onClick={() => { void deleteRecording(id).then(onBack); }}>Delete</button>
            </div>
          </section>
        </aside>
      </div>
      <section className="card overflow-x-auto p-4">
        <p className="eyebrow">Movement analytics (session)</p>
        <table className="mt-2 w-full text-sm" data-testid="lab-analytics">
          <thead><tr className="text-left text-xs text-ink-soft"><th className="py-1">Measurement</th><th>Available</th><th>Min</th><th>Max</th><th>Range</th><th>Mean</th><th title="Finite difference between consecutive frames, unclamped">Peak rate /s raw</th><th title="After single-frame spike removal, local regression">filtered</th><th>Raw peak cause</th><th>Cycles (est.)</th></tr></thead>
          <tbody>{summaries.map((s) => (
            <tr key={s.name} className="border-t border-line"><td className="py-1 pr-2">{s.name}</td><td>{Math.round(s.availability * 100)}%</td><td>{fmt(s.min, 1)}</td><td>{fmt(s.max, 1)}</td><td>{fmt(s.range, 1)}</td><td>{fmt(s.mean, 1)}</td><td>{fmt(s.peakRate, 0)}</td><td>{fmt(s.filteredPeakRate ?? null, 0)}</td><td className="text-xs">{s.peakCause ? `${s.peakCause}${s.spikes ? ` (${s.spikes} spikes)` : ""}` : "–"}</td><td>{s.cycles}</td></tr>
          ))}</tbody>
        </table>
        <p className="mt-2 text-xs text-ink-soft">Computed only from frames where each measurement was available. Raw peak rates are shown unclamped next to the filtered value; "spike" means a single-frame jump (likely landmark jitter), "sustained" a consistent fast change. At ~13 fps fast peaks are under-read, not inflated (bench P6.12). Cycles are an estimate, not the exercise rep counter.</p>
      </section>
    </div>
  );
}

/** Professional session summary: what was recorded, with which models, and how much was actually observable. */
function SessionSummary({ rec, summaries }: { rec: LabRecording; summaries: ReturnType<typeof summarise>[] }) {
  const fr = rec.frames;
  const avail = fr.length ? fr.filter((f) => f.available).length / fr.length : 0;
  const fps = fr.length > 1 ? (fr.length - 1) / ((fr.at(-1)!.t - fr[0]!.t) / 1000) : null;
  const det = fr.map((f) => f.x?.c[0]).filter((v): v is number => v !== undefined).sort((a, b) => a - b);
  const beyond = fr.map((f) => f.x?.c[3]).filter((v): v is number => v !== undefined).sort((a, b) => a - b);
  const pairs = ["knee flexion", "hip flexion", "elbow flexion"].map((j) => {
    const a = fr.map((f) => ({ t: f.t, v: f.p[`left ${j}`] ?? null })), b = fr.map((f) => ({ t: f.t, v: f.p[`right ${j}`] ?? null }));
    const lag = extended.lagOf(a, b, { stepMs: 20, maxLagMs: 400 });
    return { j, lag };
  }).filter((p) => p.lag && p.lag.correlation > 0.5);
  const best = summaries.filter((s) => s.range !== null && s.cycles > 0).sort((a, b) => (b.range ?? 0) - (a.range ?? 0)).slice(0, 3);
  const card = (k: string, v: React.ReactNode) => <div className="rounded-xl bg-black/[0.03] p-3"><div className="text-lg font-bold leading-tight">{v}</div><div className="text-xs text-ink-soft">{k}</div></div>;
  return (
    <section className="card p-4" data-testid="lab-summary">
      <p className="eyebrow">Session summary</p>
      <div className="mt-2 grid grid-cols-2 gap-2 md:grid-cols-4 lg:grid-cols-6">
        {card("duration", `${(rec.meta.durationMs / 1000).toFixed(1)} s`)}
        {card("frame rate (analysed)", fps ? `${fps.toFixed(1)} fps` : "–")}
        {card("measurement available", `${Math.round(avail * 100)}% of frames`)}
        {card("tracking modes", rec.meta.extended?.modes.join(", ") ?? "core (Phase 5 recording)")}
        {card("unique detected points / frame", det.length ? `${det[det.length >> 1]} median · ${det.at(-1)} max` : "33 max (pose only)")}
        {card("beyond the pose model", beyond.length ? `${beyond[beyond.length >> 1]} median · ${beyond.at(-1)} max` : "–")}
      </div>
      {(pairs.length > 0 || best.length > 0) && <ul className="mt-3 list-disc pl-5 text-sm">
        {best.map((s) => <li key={s.name}>{s.name}: range {fmt(s.range, 1)}{/ratio|shift|alignment|distance|opening|closure/.test(s.name) ? "" : "°"}, {s.cycles} estimated cycles, peak rate {fmt(s.peakRate, 0)}/s raw · {fmt(s.filteredPeakRate ?? null, 0)}/s filtered</li>)}
        {pairs.map((p) => <li key={p.j}>Left/right {p.j} timing: right {p.lag!.lagMs >= 0 ? "follows" : "leads"} left by {Math.abs(p.lag!.lagMs)} ms (correlation {p.lag!.correlation.toFixed(2)})</li>)}
      </ul>}
      {rec.meta.extended && <p className="mt-2 text-xs text-ink-soft">Regional models: {rec.meta.extended.models.map((m) => `${m.kind} ${m.state}`).join(" · ")}. Coordinates: {rec.meta.extended.coordinateSystems.join("; ")}.</p>}
    </section>
  );
}

/** Video frame + overlay composited (mirrored like the screen), for a PNG snapshot. */
function snapshot(video: HTMLVideoElement | null, overlay: HTMLCanvasElement | null): HTMLCanvasElement | null {
  if (!overlay) return null;
  const c = document.createElement("canvas");
  c.width = overlay.width; c.height = overlay.height;
  const ctx = c.getContext("2d"); if (!ctx) return null;
  ctx.fillStyle = "#000"; ctx.fillRect(0, 0, c.width, c.height);
  if (video && video.videoWidth) {
    const s = Math.min(c.width / video.videoWidth, c.height / video.videoHeight), dw = video.videoWidth * s, dh = video.videoHeight * s;
    const mirrored = video.style.transform.includes("scaleX(-1)");
    ctx.save(); if (mirrored) { ctx.translate(c.width, 0); ctx.scale(-1, 1); }
    ctx.drawImage(video, (c.width - dw) / 2, (c.height - dh) / 2, dw, dh); ctx.restore();
  }
  ctx.drawImage(overlay, 0, 0);
  return c;
}
