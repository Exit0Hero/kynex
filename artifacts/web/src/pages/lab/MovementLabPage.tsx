/**
 * Movement Lab (Phase 5, extended in Phase 6; test accounts only, experimental engine). A live movement-analysis
 * workbench built ON the existing Kynex camera engine: useCamera (pose.ts) with the experimental engine and the
 * tester's camera switches, so guards, secondary verification, smoothing and the frame clock are exactly the app's.
 * Phase 6 adds selectable anatomical tracking modes: regional hand / face models run in their own worker, cropped
 * around THIS person's pose landmarks, scheduled so the primary camera is protected, and fused into one anatomy graph
 * (lib/motion-experimental extended) whose detected / derived / estimated points are drawn and counted separately.
 * Everything stays on the device. Nothing here is clinically validated (LIMITATIONS in lib/lab/session.ts).
 */
import { Profiler as ReactProfiler, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Me } from "@kynex/api-client-react";
import { EXERCISES, extended, getExercise, ViewTracker, type AnatomicalProxy, type FrameReliability, type ViewEstimate } from "@kynex/motion-experimental";
import type { PoseFrame } from "@kynex/motion";
import { Shell } from "../../components/Shell.tsx";
import { currentPoseDelegate, useCamera, type FrameTiming } from "../../lib/pose.ts";
import { Profiler, heapTrend, type ProfileSnapshot } from "../../lib/lab/profiler.ts";
import { ViewGate, withReliability, type Readiness } from "../../lib/lab/view-gate.ts";
import { AdaptiveTier, TIER_CONFIG, type FixedTier, type Tier } from "../../lib/lab/tiers.ts";
import { buildDiagnostics, detectCapabilities, type Capabilities, type ConfigChange } from "../../lib/lab/diagnostics.ts";
import { motionEngine } from "../../lib/engine.ts";
import { savedOverrides, SWITCHES_STORAGE_KEY, type CameraSwitches } from "../../lib/camera-switches.ts";
import { analyseFrame, frameAt, LAB_FORMAT_V2, LIMITATIONS, MAX_RECORDING_MS, proxyNames, summarise, toCsv, toJson, type LabFrame, type LabMeta } from "../../lib/lab/session.ts";
import { deleteRecording, freeStorageMB, getRecording, listRecordings, saveRecording, type LabListing, type LabRecording } from "../../lib/lab/store.ts";
import { ANGLES, DEFAULT_OVERLAY, drawOverlay, type OverlayOptions } from "../../lib/lab/draw.ts";
import { DEFAULT_VIEW3D, draw3d, stepView, VIEW_PRESETS, type Extra3D, type Motion3D, type View3D } from "../../lib/lab/skeleton3d.ts";
import { containGeom, decodeExtended, drawExtended, encodeExtended, REGION_CLASSES, REGION_LABEL, SCHEMA_IDS, SOURCE_COLOR, type DecodedPoint, type ExtFrame, type RegionClass } from "../../lib/lab/extended.ts";
import { createRegionalEngine, type ModelInfo, type RegionalEngine } from "../../lib/regional/engine.ts";
import { TimeChart } from "./TimeChart.tsx";
import { ModelComparePanel } from "./ModelComparePanel.tsx";
import { OrchestrationPanel } from "./OrchestrationPanel.tsx";
import { LiveIntelligencePanel } from "./LiveIntelligencePanel.tsx";

const COLORS = ["#2a76b8", "#d96a1c", "#2f9e73", "#8a5cc2"];
const FREE = { id: "free", label: "Free movement (all limbs)", required: [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28], view: undefined as "front" | "side" | undefined };
const OVERLAY_KEY = "kynex-lab-overlay";
const MODE_KEY = "kynex-lab-mode";
const TIER_KEY = "kynex-lab-tier";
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
/** P7.10: estimated points are hidden by default in every mode (one click shows them); derived only where useful. */
const regionSet = (m: extended.TrackingMode) => new Set<RegionClass>(m === "core" ? ["body", "face", "hand", "foot"] : (extended.MODE_REGIONS[m] as RegionClass[]).filter((r) => REGION_CLASSES.includes(r) && r !== "estimated"));

export function MovementLabPage({ me }: { me: Me }) {
  const [tab, setTab] = useState<"live" | "recordings" | "models" | "orchestration" | "intelligence">("live");
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <Shell me={me} title="Movement Lab" subtitle="Experimental · test accounts only · on-device" back={{ label: "Account", href: "/account" }} wide>
      <div className="flex flex-wrap gap-2" role="tablist">
        {(["live", "recordings", "models", "orchestration", "intelligence"] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={`${tab === t ? "btn-primary" : "btn-secondary"} btn-compact`} onClick={() => { setTab(t); setOpenId(null); }}>
            {t === "live" ? "Live analysis" : t === "recordings" ? "Recordings" : t === "models" ? "Model comparison" : t === "intelligence" ? "Live intelligence" : "Orchestration"}
          </button>
        ))}
      </div>
      {tab === "intelligence" ? <LiveIntelligencePanel /> : tab === "orchestration" ? <OrchestrationPanel /> : tab === "models" ? <ModelComparePanel /> : tab === "live" ? <LivePanel onSaved={(id) => { setTab("recordings"); setOpenId(id); }} /> : openId ? <PlaybackPanel id={openId} onBack={() => setOpenId(null)} /> : <RecordingsList onOpen={setOpenId} />}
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
  readiness?: Readiness;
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
  // P7.3: device tier (default standard = Phase 6 behaviour; adaptive is opt-in). Never switches the pose model.
  const [tier, setTierState] = useState<Tier>(() => { try { const t = localStorage.getItem(TIER_KEY) as Tier | null; return t && ["low", "standard", "high", "adaptive"].includes(t) ? t : "standard"; } catch { return "standard"; } });
  const adaptive = useRef(new AdaptiveTier());
  const [effTier, setEffTier] = useState<FixedTier>("standard");
  const effTierRef = useRef<FixedTier>("standard"); effTierRef.current = tier === "adaptive" ? effTier : tier;
  const tierLog = useRef<{ t: number; tier: string; why: string }[]>([]);
  const [regions, setRegions] = useState<Set<RegionClass>>(() => regionSet(loadMode()));
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [verify, setVerify] = useState(() => !!savedOverrides().secondaryVerification);
  // App.tsx restricts this route to test patients. Reuse their engine, including its
  // approved display defaults and per-exercise framing. Live Intelligence separately
  // observes the real-patient defaults without research overrides.
  const engine = useMemo(() => motionEngine(true), [verify]);
  const { switches } = engine;
  const subjectAnchor = def && engine.framingFor(def) === "head" ? "head-shoulders" : "torso";
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const canvas3d = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const view3d = useRef<View3D>({ ...DEFAULT_VIEW3D });
  const motion3d = useRef<Motion3D>({ target: null, vyaw: 0 });
  const viewTracker = useRef(new ViewTracker({ stable: true }));
  const regional = useRef<RegionalEngine | null>(null);
  const modeRef = useRef(mode); modeRef.current = mode;
  const regionsRef = useRef(regions); regionsRef.current = regions;
  const modesUsed = useRef(new Set<string>());
  const opts = useRef(overlay); opts.current = { ...overlay, mirror: facing === "user" };
  const req = useRef({ required, requiredView }); req.current = { required, requiredView };
  const t0 = useRef(performance.now());
  const latest = useRef<LiveState>({ ...EMPTY, history: [] });
  // Phase 7: profiler (ring buffers, bounded), last capture / delivery times, a reusable graph for core mode.
  const profRef = useRef(new Profiler());
  const lastCapture = useRef<number | null>(null);
  const lastDelivered = useRef<number | null>(null);
  const coreGraph = useRef(new extended.AnatomyGraph());
  const viewGate = useRef(new ViewGate());
  const configLog = useRef<ConfigChange[]>([]);
  const logConfig = (what: string, detail?: string) => { configLog.current.push({ t: Math.round(performance.now() - sessionStart.current), what, ...(detail ? { detail } : {}) }); if (configLog.current.length > 500) configLog.current.shift(); };
  const sessionStart = useRef(performance.now());
  const [caps, setCaps] = useState<Capabilities | null>(null);
  const capsRef = useRef<Capabilities | null>(null);
  useEffect(() => { void detectCapabilities().then((c) => { capsRef.current = c; setCaps(c); logConfig("capabilities", `webgl2 ${c.webgl2}${c.webglSoftware ? " (software)" : ""}, webgpu ${c.webgpu}, cores ${c.hardwareConcurrency ?? "?"}`); }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const lastModelStates = useRef("");
  const setTier = (t: Tier) => { setTierState(t); try { localStorage.setItem(TIER_KEY, t); } catch { /* private mode */ } logConfig("tier", `selected ${t}`); tierLog.current.push({ t: Math.round(performance.now() - sessionStart.current), tier: t, why: "selected" }); };
  const lastLong = useRef({ t: performance.now(), ms: 0 });
  useEffect(() => {
    if (tier !== "adaptive") return;
    const id = window.setInterval(() => {
      const p = profRef.current, fi = p.recent("lab.frameIntervalMs", 150), inf = p.recent("primary.inferMs", 150);
      if (fi.length < 30 || inf.length < 30) return;
      const med = [...fi].sort((a, b) => a - b)[fi.length >> 1]!, s = [...inf].sort((a, b) => a - b), p95 = s[Math.ceil(0.95 * s.length) - 1]!;
      const now = performance.now(), share = (p.longTaskMs - lastLong.current.ms) / Math.max(1, now - lastLong.current.t);
      lastLong.current = { t: now, ms: p.longTaskMs };
      const mem = (performance as unknown as { memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number } }).memory;
      const sample = { fps: 1000 / med, inferP95Ms: p95, longTaskShare: share, heapUsedRatio: mem ? mem.usedJSHeapSize / mem.jsHeapSizeLimit : null };
      const ch = adaptive.current.update(sample);
      if (ch) { setEffTier(ch); const why = `fps ${sample.fps.toFixed(1)}, inference p95 ${Math.round(p95)} ms, long tasks ${Math.round(share * 100)}%`; logConfig("tier", `adaptive -> ${ch} (${why}; pose model unchanged)`); tierLog.current.push({ t: Math.round(now - sessionStart.current), tier: ch, why }); }
    }, 10000);
    return () => clearInterval(id);
  }, [tier]); // eslint-disable-line react-hooks/exhaustive-deps
  const times = useRef<number[]>([]);
  const rec = useRef<{ frames: LabFrame[]; start: number; recorder: MediaRecorder | null; chunks: Blob[]; videoStart: number | null } | null>(null);
  const [recording, setRecording] = useState(false);
  const [ui, setUi] = useState<LiveState>(latest.current);
  const [secondary, setSecondary] = useState<Record<string, unknown> | null>(null);
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [saving, setSaving] = useState(false);
  // P7.12: a recording that could not be stored stays downloadable (never uploaded).
  const [saveError, setSaveError] = useState<{ message: string; rec: LabRecording } | null>(null);
  const [lowStorage, setLowStorage] = useState<number | null>(null);
  const [chartSel, setChartSel] = useState<string[]>([]);
  const [chartWin, setChartWin] = useState(10000);
  const [full, setFull] = useState(false);

  const engineFor = () => {
    // P7.2: GPU only where WebGL2 is hardware-backed, and even then measured ("auto"); software WebGL ran 4-7x slower.
    if (!regional.current) regional.current = createRegionalEngine({ profiler: profRef.current, log: (w, d) => logConfig(w, d), delegate: capsRef.current?.webgl2 && capsRef.current.webglSoftware === false ? "auto" : "CPU" });
    return regional.current;
  };
  const setMode = (m: extended.TrackingMode) => {
    if (m !== modeRef.current) logConfig("mode", `${modeRef.current} -> ${m}`);
    setModeState(m); setRegions(regionSet(m));
    try { localStorage.setItem(MODE_KEY, m); } catch { /* private mode */ }
    if (m !== "core" || regional.current) engineFor().setMode(m);
  };
  useEffect(() => { if (mode !== "core") engineFor().setMode(mode); return () => { regional.current?.end(); regional.current = null; }; }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const onFrame = useCallback((frame: PoseFrame | null, display?: PoseFrame | null, _raw?: PoseFrame | null, timing?: FrameTiming) => {
    const now = performance.now();
    const prof = profRef.current;
    times.current.push(now); while (times.current.length && times.current[0]! < now - 2000) times.current.shift();
    // Phase 7 profiling: camera acquisition, primary model, guards / verification / smoothing (from the engine).
    if (timing) {
      if (timing.capture !== null) {
        if (lastCapture.current !== null && timing.capture > lastCapture.current) prof.add("camera.frameGapMs", timing.capture - lastCapture.current);
        lastCapture.current = timing.capture;
        prof.add("camera.captureToInferStartMs", timing.t0 - timing.capture);
      }
      prof.add("primary.inferMs", timing.inferMs); prof.add("primary.guardsMs", timing.guardsMs); prof.add("primary.verifyMs", timing.verifyMs); prof.add("primary.smoothMs", timing.smoothMs);
    }
    if (lastDelivered.current !== null) prof.add("lab.frameIntervalMs", now - lastDelivered.current);
    lastDelivered.current = now;
    prof.count("frames");
    const video = cam.videoRef.current;
    const vw = video?.videoWidth ?? 0, vh = video?.videoHeight ?? 0;
    if (!frame) {
      if (overlayRef.current) drawOverlay(overlayRef.current, vw, vh, null, [], opts.current);
      // P7.4: no body in view (close-ups). Regional tracking that does not need the body (hands mode's full-frame
      // tracking) still runs and its OWN observations are drawn; nothing from the pose model is invented.
      const eng = regional.current;
      if (eng && modeRef.current !== "core" && overlayRef.current && vw && vh) {
        const snap = eng.onPrimaryFrame(null, video ?? null, vw, vh, now, timing?.inferMs);
        const ctx = overlayRef.current.getContext("2d");
        const show = TIER_CONFIG[effTierRef.current].derivedOverlay ? regionsRef.current : new Set([...regionsRef.current].filter((r) => r !== "derived"));
        if (ctx) drawExtended(ctx, decodeExtended(encodeExtended(snap, modeRef.current)).filter((p) => p.source !== "mp-pose"), { ...containGeom(overlayRef.current.width, overlayRef.current.height, vw, vh), mirror: opts.current.mirror, dpr: Math.min(window.devicePixelRatio || 1, 2) }, show);
        prof.count("frames.noPoseRegionalOnly");
      }
      latest.current = { ...latest.current, frame: null }; prof.count("frames.noPose"); return;
    }
    let tk = performance.now();
    const lap = (stage: string) => { const n = performance.now(); prof.add(stage, n - tk); tk = n; };
    const rawView = viewTracker.current.update(frame as never);
    // P7.8: the view is named (and view-dependent measurements allowed) only with time-smoothed confidence >= 0.5.
    const gate0 = viewGate.current.update(rawView, null, now);
    // ... but only for measurements that need a front or side view; view-independent ones keep the tracker's view.
    const viewDependent = req.current.requiredView === "front" || req.current.requiredView === "side";
    const view = viewDependent ? gate0.gatedView ?? rawView : rawView;
    const suspect = (frame as { suspect?: number[] }).suspect ?? [];
    const t = now - t0.current;
    const { frame: lf, proxies, reliability } = analyseFrame(frame, t, view, req.current.required, req.current.requiredView, suspect);
    const readiness = withReliability(gate0, reliability, viewDependent);
    lap("lab.analyseMs");
    // Extended anatomy: one graph per primary frame (regional models only in modes that use them; never awaited).
    const m = modeRef.current;
    modesUsed.current.add(m);
    const eng = regional.current;
    const snap = eng ? eng.onPrimaryFrame(frame, video && vw ? video : null, vw, vh, now, timing?.inferMs) : coreGraph.current.update({ t: now, frameW: vw, frameH: vh, pose: frame });
    lap("lab.fusionMs");
    const ctxR: extended.RegionalContext = { snapshot: snap, pose: frame, hands: eng?.handsBySide ?? {}, face: eng?.face ?? null, view, aspect: frame.aspect || (vw && vh ? vw / vh : 1) };
    const regionalP = [...extended.handProxies(ctxR), ...extended.footProxies(ctxR, 15, vw, vh), ...extended.headProxies(ctxR), ...extended.trunkProxies(ctxR)];
    for (const p of regionalP) if (p.observable && p.value !== null && Number.isFinite(p.value)) lf.p[p.name] = Math.round(p.value * 100) / 100;
    lf.x = encodeExtended(snap, m);
    lap("lab.proxiesMs");
    const drawn = (display ?? frame).image.map((q) => [q.x, q.y, q.visibility ?? 0]);
    const tcfg = TIER_CONFIG[effTierRef.current];
    if (eng) eng.scheduler.intervalScale = tcfg.regionalScale;
    const show = tcfg.derivedOverlay ? regionsRef.current : new Set([...regionsRef.current].filter((r) => r !== "derived"));
    if (overlayRef.current) {
      const c = overlayRef.current;
      drawOverlay(c, vw, vh, drawn, suspect, { ...opts.current, segments: opts.current.segments && show.has("body"), joints: opts.current.joints && show.has("body") });
      const ctx = c.getContext("2d");
      if (ctx && vw && vh) {
        const pts = decodeExtended(lf.x).filter((p) => { const pi = POSE_INDEX.get(p.id); return !(p.source === "mp-pose" && pi !== undefined && (pi === 0 || pi >= 11)); });
        drawExtended(ctx, pts, { ...containGeom(c.width, c.height, vw, vh), mirror: opts.current.mirror, dpr: Math.min(window.devicePixelRatio || 1, 2) }, show);
      }
    }
    lap("lab.overlayMs");
    const rendered = performance.now();
    if (timing?.capture != null) prof.add("captureToRenderMs", rendered - timing.capture);
    if (timing) prof.add("inferStartToRenderMs", rendered - timing.t0);
    if (canvas3d.current && tcfg.draw3d) {
      view3d.current = stepView(view3d.current, motion3d.current, 66);
      draw3d(canvas3d.current, lf.wld, lf.img.map((p) => p[2]!), view3d.current, extras3d(lf.x).filter((e) => show.has(e.kind)));
    }
    lap("lab.draw3dMs");
    const history = latest.current.history;
    history.push(lf);
    while (history.length && history[0]!.t < t - 30000) history.shift();
    lap("lab.historyMs");
    if (rec.current) {
      rec.current.frames.push({ ...lf, t: Math.round(now - rec.current.start) });
      if (now - rec.current.start > MAX_RECORDING_MS) void stopRef.current(); // bounded local storage
      lap("lab.recordPushMs");
    }
    // Availability counters (diagnostics): model detection, attachment and measurement availability, separately.
    if (reliability.measurementAvailable) prof.count("frames.measurementAvailable");
    if (eng?.scheduler.wanted("mp-hand")) {
      prof.count("frames.handWanted");
      if (eng.hands?.hands.length) prof.count("frames.handDetected");
      if (snap.hands.some((h) => h.side)) prof.count("frames.handAttached");
      if (snap.counts.byModel["mp-hand"] > 0) prof.count("frames.handObserved");
      if (["hand.left_index_tip", "hand.right_index_tip"].some((id) => snap.points.get(id)?.status === "stale")) prof.count("frames.handStale");
    }
    if (eng?.scheduler.wanted("mp-face")) {
      prof.count("frames.faceWanted");
      if (eng.face?.image) prof.count("frames.faceDetected");
      if (snap.counts.byModel["mp-face"] > 0) prof.count("frames.faceObserved");
    }
    // Lab's own per-frame cost (analysis + graph + drawing), smoothed: shown so its overhead on the camera loop is visible.
    const labNow = performance.now();
    prof.add("lab.onFrameTotalMs", labNow - now);
    const labMs = 0.9 * latest.current.labMs + 0.1 * (labNow - now);
    latest.current = { frame: lf, proxies, regional: regionalP, rel: reliability, view: rawView, readiness, fps: times.current.length / 2, latencyMs: frame.t ? now - frame.t : null, history, labMs, counts: snap.counts, hands: snap.hands, face: snap.face, primaryRatio: eng?.scheduler.primaryRatio ?? 1 };
    (window as unknown as { __labStats?: unknown }).__labStats = { fps: latest.current.fps, labMs, latencyMs: latest.current.latencyMs, mode: m, counts: snap.counts, models: eng?.models(now) ?? [],
      hands: { attached: snap.hands.map((h) => h.side), how: snap.hands.map((h) => `${h.method}${h.distForearms !== null ? ` ${h.distForearms.toFixed(2)}` : ""}${h.reason ? ` ${h.reason}` : ""}`), wrists: [15, 16].map((i) => `${(frame.image[i]?.visibility ?? 0).toFixed(2)}/${(frame.image[i - 2]?.visibility ?? 0).toFixed(2)}`), strategy: eng?.handStrategy, trackHands: eng?.trackHands, tracked: Object.keys(eng?.handsBySide ?? {}), left: snap.points.get("hand.left_index_tip")?.status, right: snap.points.get("hand.right_index_tip")?.status,
        sizePx: (eng?.hands?.hands ?? []).map((h) => { const xs = h.image.map((q) => q.x * vw), ys = h.image.map((q) => q.y * vh); return Math.round(Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))); }) } };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const cam = useCamera(onFrame, engine, def && def.laterality !== "bilateral" ? ["arms", "legs"] : [], required, false, false, subjectAnchor);
  // Panels refresh at ~5 Hz; overlay and 3D are drawn every frame above.
  const panelTick = useRef(0);
  useEffect(() => { const id = window.setInterval(() => {
    // P7.3: the tier's panel refresh rate (low: every 3rd tick, ~1.7 Hz; others 5 Hz). Overlay is still per frame.
    if (TIER_CONFIG[effTierRef.current].panelHz < 5 && panelTick.current++ % 3 !== 0) return;
    setUi(latest.current); setSecondary(cam.secondarySummary());
    const ms = regional.current?.models() ?? [];
    setModels(ms);
    const st = ms.map((m) => `${m.kind}:${m.state}`).join(",");
    if (st !== lastModelStates.current) { if (st) logConfig("models", st + (ms.some((m) => m.reason) ? ` (${ms.filter((m) => m.reason).map((m) => m.reason).join("; ")})` : "")); lastModelStates.current = st; }
  }, 200); return () => clearInterval(id); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => cam.stop(), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const f = () => setFull(document.fullscreenElement === stageRef.current && !!stageRef.current); document.addEventListener("fullscreenchange", f); return () => document.removeEventListener("fullscreenchange", f); }, []);
  const start = () => { viewGate.current.reset(); logConfig("camera", `start ${facing}`); const rec = regional.current?.recoverAfterWorkerCrash() ?? []; if (rec.length) logConfig("regional", `reload after worker crash: ${rec.join(", ")}`); profRef.current.reset(); profRef.current.start(); lastCapture.current = null; lastDelivered.current = null; t0.current = performance.now(); viewTracker.current = new ViewTracker({ stable: true }); latest.current = { ...latest.current, history: [] }; void cam.start(facing); };

  const toggleVerify = () => {
    const next = !verify;
    try {
      const cur = JSON.parse(localStorage.getItem(SWITCHES_STORAGE_KEY) ?? "{}") as Record<string, boolean>;
      for (const k of Object.keys(VERIFY_BUNDLE)) cur[k] = next;
      localStorage.setItem(SWITCHES_STORAGE_KEY, JSON.stringify(cur));
    } catch { /* storage unavailable */ }
    setVerify(next);
    logConfig("verification", next ? "on (camera restarted)" : "off (camera restarted)");
    if (cam.status === "running") { cam.stop(); setTimeout(start, 300); }
  };
  const toggleFull = () => { const el = stageRef.current; if (!el) return; if (document.fullscreenElement) void document.exitFullscreen(); else void el.requestFullscreen?.().catch(() => setFull((f) => !f)); };

  const startRecording = () => {
    setSaveError(null);
    void freeStorageMB().then((mb) => setLowStorage(mb !== null && mb < 100 ? Math.round(mb) : null));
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
    const recObj = { meta, frames: r.frames, video, videoStartOffsetMs: r.videoStart !== null ? Math.round(r.videoStart - r.start) : 0 };
    const res = await saveRecording(recObj);
    setSaving(false);
    if (res.ok) { logConfig("recording", `saved ${r.frames.length} frames, ${Math.round((res.bytes ?? 0) / 1024)} KB in ${Math.round(res.ms ?? 0)} ms`); profRef.current.add("recording.saveMs", res.ms ?? 0); onSaved(id); }
    else { logConfig("recording", `save failed: ${res.reason}`); setSaveError({ message: res.message ?? "Could not save", rec: recObj }); }
  }

  stopRef.current = stopRecording;
  // Drag to rotate, wheel to zoom the 3D view.
  const drag = useRef<{ x: number; y: number } | null>(null);
  const on3dDown = (e: React.PointerEvent) => { drag.current = { x: e.clientX, y: e.clientY }; motion3d.current = { target: null, vyaw: 0 }; (e.target as Element).setPointerCapture(e.pointerId); };
  const on3dMove = (e: React.PointerEvent) => { if (!drag.current) return; const dyaw = (e.clientX - drag.current.x) * 0.01; view3d.current = { ...view3d.current, yaw: view3d.current.yaw + dyaw, pitch: Math.max(-1.2, Math.min(1.2, view3d.current.pitch + (e.clientY - drag.current.y) * 0.01)) }; motion3d.current.vyaw = dyaw * 0.5; drag.current = { x: e.clientX, y: e.clientY }; };
  const on3dWheel = (e: React.WheelEvent) => { view3d.current = { ...view3d.current, zoom: Math.max(0.5, Math.min(3, view3d.current.zoom * (e.deltaY < 0 ? 1.1 : 0.9))) }; };

  // Phase 7: control surface for the diagnostics export and the in-app benchmark runner.
  const ctl = useRef<LabControl>(null as unknown as LabControl);
  ctl.current = {
    running: cam.status === "running", status: cam.status, mode, verify, caps,
    start, stop: () => { logConfig("camera", "stop"); cam.stop(); }, setMode, setVerify: (on: boolean) => { if (on !== verify) toggleVerify(); },
    startLandmarkRecording: () => { rec.current = { frames: [], start: performance.now(), recorder: null, chunks: [], videoStart: null }; logConfig("benchmark", "landmark-only recording (discarded, no video)"); },
    discardRecording: () => { rec.current = null; },
    prof: profRef.current, logConfig,
    diagnostics: (benchmarks?: unknown, deviceLabel = "") => buildDiagnostics({ appBuild: typeof __KYNEX_APP_BUILD__ === "string" ? __KYNEX_APP_BUILD__ : "unknown", deviceLabel, capabilities: caps, sessionMs: performance.now() - sessionStart.current,
      profile: profRef.current.snapshot(), models: { primaryDelegate: currentPoseDelegate(), regional: regional.current?.models() ?? [] }, tier: { selected: tier, effective: effTierRef.current, history: tierLog.current }, configLog: configLog.current, availability: availabilityOf(profRef.current.snapshot()), counts: latest.current.counts, mode, verification: verify, benchmarks }),
  };
  const f = ui.frame;
  const allNames = useMemo(() => [...new Set([...ui.proxies.map((p) => p.name), ...ui.regional.map((p) => p.name)])], [ui.proxies, ui.regional]);
  const chartNames = chartSel.length ? chartSel.filter((n) => allNames.includes(n)) : proxyChoice(ui.proxies, overlay.angles);
  const last = ui.history.at(-1)?.t ?? 0;
  const running = cam.status === "running";
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_400px]">
      <section className="flex min-w-0 flex-col gap-3">
        <ModeBar mode={mode} onMode={setMode} regions={regions} onRegions={setRegions} tier={tier} effTier={effTierRef.current} onTier={setTier} />
        <div ref={stageRef} className={`overflow-hidden bg-black ${full ? "fixed inset-0 z-50 h-screen w-screen" : "relative rounded-2xl"}`} style={full ? undefined : { aspectRatio: "16 / 10", maxHeight: "78vh" }}>
          <video ref={cam.videoRef} className="absolute inset-0 h-full w-full object-contain" style={{ transform: facing === "user" ? "scaleX(-1)" : undefined }} muted playsInline data-testid="lab-video" />
          <canvas ref={overlayRef} className="pointer-events-none absolute inset-0 h-full w-full" data-testid="lab-overlay" />
          <div className="absolute left-2 top-2 flex max-w-[calc(100%-4rem)] flex-wrap gap-1 text-xs">
            <Chip>{cam.status}</Chip>
            {running && <Chip>{ui.fps.toFixed(0)} fps</Chip>}
            {ui.readiness && <Chip tone={ui.readiness.named ? "ok" : "warn"}>{ui.readiness.label}{ui.readiness.named ? ` · ${Math.round(ui.readiness.confidence * 100)}%` : ""}</Chip>}
            {ui.readiness && <Chip tone={ui.readiness.ready ? "ok" : "warn"}>{ui.readiness.ready ? "ready to measure" : `not ready: ${ui.readiness.reasons[0] ?? "conditions not met"}`}</Chip>}
            {ui.readiness?.orientation && <Chip tone="warn">{ui.readiness.orientation}</Chip>}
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
          {lowStorage !== null && <span className="text-xs font-semibold text-amber-700">Only {lowStorage} MB of browser storage left</span>}
          {saveError && <span className="text-xs font-semibold text-red-700" data-testid="lab-save-error">{saveError.message} <button className="underline" onClick={() => download(`${saveError.rec.meta.id}.json`, new Blob([toJson(saveError.rec.meta, saveError.rec.frames)], { type: "application/json" }))}>Download recording data</button></span>}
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

      <ReactProfiler id="lab-panels" onRender={(_id, _ph, actual) => profRef.current.add("ui.panelsRenderMs", actual)}>
      <aside className="flex min-w-0 flex-col gap-3">
        <ExtendedPanel counts={ui.counts} models={models} mode={mode} hands={ui.hands} face={ui.face} primaryRatio={ui.primaryRatio} onRetry={(k) => regional.current?.retry(k)} />
        <MeasurementTabs proxies={ui.proxies} regional={ui.regional} />
        <DiagnosticsPanel ctl={ctl} />
        <details className="card p-4" open>
          <summary className="cursor-pointer eyebrow">Estimated 3D skeleton</summary>
          <canvas ref={canvas3d} className="mt-2 h-72 w-full cursor-grab touch-none rounded-xl" onPointerDown={on3dDown} onPointerMove={on3dMove} onPointerUp={() => (drag.current = null)} onWheel={on3dWheel} data-testid="lab-3d" />
          <div className="mt-2 flex flex-wrap gap-1 text-xs" data-testid="lab-3d-presets">
            {(Object.keys(VIEW_PRESETS) as (keyof typeof VIEW_PRESETS)[]).map((k) => <button key={k} className="rounded-full bg-black/5 px-2 py-1 font-semibold" onClick={() => { motion3d.current = { target: { ...VIEW_PRESETS[k] }, vyaw: 0 }; }}>{k === "front" ? "Camera view" : k === "side" ? "Side" : k === "top" ? "Top" : "Oblique"}</button>)}
          </div>
          <p className="mt-1 text-[11px] text-ink-soft">The pose model's own 3D estimate (not a reconstruction of this person). Hands stay out of this view: their 3D points are in a separate frame. Derived / estimated points follow the "Show" toggles.</p>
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
        <ReliabilityPanel rel={ui.rel} view={ui.view} gate={ui.readiness ?? null} latencyMs={ui.latencyMs} labMs={ui.labMs} />
        {verify && <VerificationPanel summary={secondary} />}
      </aside>
      </ReactProfiler>
    </div>
  );
}

/* --------------------------------------------- Phase 7: diagnostics export and benchmark runner --------------------------------------------- */

interface LabControl {
  running: boolean; status: string; mode: extended.TrackingMode; verify: boolean; caps: Capabilities | null;
  start: () => void; stop: () => void; setMode: (m: extended.TrackingMode) => void; setVerify: (on: boolean) => void;
  startLandmarkRecording: () => void; discardRecording: () => void;
  prof: Profiler; logConfig: (what: string, detail?: string) => void;
  diagnostics: (benchmarks?: unknown, deviceLabel?: string) => ReturnType<typeof buildDiagnostics>;
}
/** Shares of frames: model detection, attachment and measurement availability reported separately. */
function availabilityOf(p: ProfileSnapshot): Record<string, number> {
  const c = p.counters, r = (a: string, b: string) => (c[b] ? Math.round((1000 * (c[a] ?? 0)) / c[b]!) / 1000 : NaN);
  const out: Record<string, number> = { frames: c.frames ?? 0, measurementAvailable: r("frames.measurementAvailable", "frames") };
  if (c["frames.handWanted"]) Object.assign(out, { handDetected: r("frames.handDetected", "frames.handWanted"), handAttached: r("frames.handAttached", "frames.handWanted"), handObserved: r("frames.handObserved", "frames.handWanted"), handStale: r("frames.handStale", "frames.handWanted") });
  if (c["frames.faceWanted"]) Object.assign(out, { faceDetected: r("frames.faceDetected", "frames.faceWanted"), faceObserved: r("frames.faceObserved", "frames.faceWanted") });
  return out;
}
/** One benchmark test's comparable summary. */
function summarize(p: ProfileSnapshot) {
  const s = p.stages, pick = (k: string) => (s[k] ? { med: round1(s[k]!.med), p90: round1(s[k]!.p90), p95: round1(s[k]!.p95), p99: round1(s[k]!.p99), n: s[k]!.n } : null);
  const fi = s["lab.frameIntervalMs"];
  return {
    durationS: round1(p.durationMs / 1000), fps: fi ? round1(1000 / fi.med) : null, fpsP10: fi ? round1(1000 / fi.p90) : null,
    primaryInferMs: pick("primary.inferMs"), verifyMs: pick("primary.verifyMs"), captureToRenderMs: pick("captureToRenderMs"), inferStartToRenderMs: pick("inferStartToRenderMs"), cameraFrameGapMs: pick("camera.frameGapMs"),
    labOnFrameMs: pick("lab.onFrameTotalMs"), fusionMs: pick("lab.fusionMs"), overlayMs: pick("lab.overlayMs"), draw3dMs: pick("lab.draw3dMs"), recordPushMs: pick("lab.recordPushMs"), uiRenderMs: pick("ui.panelsRenderMs"),
    handInferMs: pick("mp-hand.inferMs"), handAgeAtUseMs: pick("mp-hand.ageAtUseMs"), handQueueMs: pick("mp-hand.messageQueueMs"), faceInferMs: pick("mp-face.inferMs"), faceAgeAtUseMs: pick("mp-face.ageAtUseMs"),
    availability: availabilityOf(p), longTasks: p.longTasks, heapStartMB: p.heap[0]?.mb ?? null, heapEndMB: p.heap.at(-1)?.mb ?? null, heapTrendMBperMin: heapTrend(p.heap, 30000),
  };
}
const round1 = (v: number) => Math.round(v * 10) / 10;
export const BENCH_TESTS = [
  { id: "primary-only", label: "Primary only (core)", mode: "core" as const, verify: false, rec: false },
  { id: "full-body", label: "Full body (pose + derived / estimated)", mode: "full" as const, verify: false, rec: false },
  { id: "extended", label: "Extended tracking", mode: "extended" as const, verify: false, rec: false },
  { id: "hands", label: "Hand tracking", mode: "hands" as const, verify: false, rec: false },
  { id: "face", label: "Face / head tracking", mode: "head" as const, verify: false, rec: false },
  { id: "verification", label: "MoveNet verification (core)", mode: "core" as const, verify: true, rec: false },
  { id: "recording", label: "Recording overhead (core, landmarks only, discarded)", mode: "core" as const, verify: false, rec: true },
  { id: "sustained", label: "Sustained session (extended)", mode: "extended" as const, verify: false, rec: false, sustained: true },
];
const BENCH_FORMAT = "kynex-lab-benchmark/1";

function DiagnosticsPanel({ ctl }: { ctl: React.MutableRefObject<LabControl> }) {
  const [label, setLabel] = useState("");
  const [sel, setSel] = useState<string[]>(BENCH_TESTS.filter((t) => !t.sustained).map((t) => t.id));
  const [secs, setSecs] = useState(20);
  const [sustainMin, setSustainMin] = useState(10);
  const [state, setState] = useState<{ test: string; phase: string; left: number } | null>(null);
  const [results, setResults] = useState<Record<string, unknown>[]>([]);
  const stopFlag = useRef(false);
  const exportDiag = () => { const d = ctl.current.diagnostics(results.length ? { format: BENCH_FORMAT, tests: results } : undefined, label); download(`kynex-lab-diagnostics-${new Date().toISOString().replace(/[:.]/g, "-")}.json`, new Blob([JSON.stringify(d, null, 1)], { type: "application/json" })); };
  const wait = async (ms: number, test: string, phase: string) => {
    const end = performance.now() + ms;
    while (performance.now() < end) { if (stopFlag.current) throw new Error("stopped"); setState({ test, phase, left: Math.ceil((end - performance.now()) / 1000) }); await new Promise((r) => setTimeout(r, 250)); }
  };
  const run = async () => {
    stopFlag.current = false; setResults([]);
    const out: Record<string, unknown>[] = [];
    const startMode = ctl.current.mode, startVerify = ctl.current.verify;
    try {
      for (const t of BENCH_TESTS.filter((x) => sel.includes(x.id))) {
        ctl.current.logConfig("benchmark", `test ${t.id}`);
        if (ctl.current.verify !== t.verify) { ctl.current.setVerify(t.verify); await wait(1500, t.label, "restarting camera"); }
        ctl.current.setMode(t.mode);
        if (!ctl.current.running) { ctl.current.start(); }
        // Countdown / warm-up: camera, models and the scheduler's primary baseline settle before measuring.
        await wait(8000, t.label, "warming up");
        if (t.rec) ctl.current.startLandmarkRecording();
        ctl.current.prof.reset();
        await wait((t.sustained ? sustainMin * 60 : secs) * 1000, t.label, "measuring");
        const snap = ctl.current.prof.snapshot();
        if (t.rec) ctl.current.discardRecording();
        out.push({ id: t.id, label: t.label, mode: t.mode, verification: t.verify, recording: t.rec, ...summarize(snap) });
        setResults([...out]);
      }
      setState({ test: "done", phase: "complete", left: 0 });
    } catch {
      ctl.current.discardRecording();
      setState({ test: "stopped", phase: "stopped by you", left: 0 });
    } finally {
      ctl.current.setMode(startMode);
      if (ctl.current.verify !== startVerify) ctl.current.setVerify(startVerify);
      ctl.current.logConfig("benchmark", stopFlag.current ? "stopped" : "finished");
      (window as unknown as { __labBenchmark?: unknown }).__labBenchmark = { format: BENCH_FORMAT, tests: out, stopped: stopFlag.current };
    }
  };
  const busy = !!state && state.phase !== "complete" && state.phase !== "stopped by you";
  return (
    <details className="card p-4 text-sm" data-testid="lab-diagnostics">
      <summary className="cursor-pointer eyebrow">Diagnostics &amp; benchmark (experimental)</summary>
      <label className="mt-2 block text-xs text-ink-soft">Device label (optional, stays in the downloaded file)
        <input className="mt-1 w-full rounded-lg border border-line p-1.5 text-sm" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. owner's Android phone, rear camera" />
      </label>
      <button className="btn-secondary btn-compact mt-2" onClick={exportDiag} data-testid="lab-export-diagnostics">Export diagnostics JSON</button>
      <p className="mt-1 text-xs text-ink-soft">Downloads a local file: browser and acceleration features, frame-rate and latency distributions, model states, availability, counts, configuration changes{results.length ? ", benchmark results" : ""}. No video, no landmarks, no account data.</p>
      <div className="mt-3 border-t border-line pt-2">
        <p className="text-xs font-semibold">Benchmark tests (use the camera you allowed; nothing is recorded to video or uploaded)</p>
        {BENCH_TESTS.map((t) => <label key={t.id} className="flex items-center gap-1 text-xs"><input type="checkbox" checked={sel.includes(t.id)} disabled={busy} onChange={(e) => setSel(e.target.checked ? [...sel, t.id] : sel.filter((x) => x !== t.id))} />{t.label}</label>)}
        <div className="mt-1 flex flex-wrap gap-3 text-xs">
          <label>seconds per test <input type="number" min={5} max={300} value={secs} disabled={busy} onChange={(e) => setSecs(Number(e.target.value))} className="w-16 rounded border border-line p-0.5" /></label>
          <label>sustained minutes <input type="number" min={1} max={60} value={sustainMin} disabled={busy} onChange={(e) => setSustainMin(Number(e.target.value))} className="w-14 rounded border border-line p-0.5" /></label>
        </div>
        <div className="mt-2 flex gap-2">
          {busy ? <button className="btn-primary btn-compact !bg-red-600" onClick={() => { stopFlag.current = true; }} data-testid="lab-bench-stop">Stop now</button>
            : <button className="btn-primary btn-compact" onClick={() => void run()} data-testid="lab-bench-run">Run benchmark</button>}
          {results.length > 0 && !busy && <button className="btn-secondary btn-compact" onClick={() => download(`kynex-lab-benchmark-${new Date().toISOString().replace(/[:.]/g, "-")}.json`, new Blob([JSON.stringify(ctl.current.diagnostics({ format: BENCH_FORMAT, tests: results }, label), null, 1)], { type: "application/json" }))} data-testid="lab-bench-export">Export results</button>}
        </div>
        {state && <p className="mt-2 text-xs font-semibold" data-testid="lab-bench-status">{state.test}: {state.phase}{state.left ? ` · ${state.left} s` : ""}</p>}
        {results.length > 0 && (
          <table className="mt-2 w-full text-xs" data-testid="lab-bench-results">
            <thead><tr className="text-left text-ink-soft"><th>Test</th><th>fps</th><th>infer p95</th><th>capture→render p95</th><th>hand obs.</th></tr></thead>
            <tbody>{results.map((r) => { const x = r as ReturnType<typeof summarize> & { id: string }; return <tr key={x.id} className="border-t border-line"><td className="py-0.5">{x.id}</td><td>{x.fps ?? "–"}</td><td>{x.primaryInferMs?.p95 ?? "–"}</td><td>{x.captureToRenderMs?.p95 ?? "–"}</td><td>{x.availability.handObserved !== undefined ? `${Math.round(x.availability.handObserved * 100)}%` : "–"}</td></tr>; })}</tbody>
          </table>
        )}
      </div>
    </details>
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

function ModeBar({ mode, onMode, regions, onRegions, tier, effTier, onTier }: { mode: extended.TrackingMode; onMode: (m: extended.TrackingMode) => void; regions: Set<RegionClass>; onRegions: (r: Set<RegionClass>) => void; tier: Tier; effTier: FixedTier; onTier: (t: Tier) => void }) {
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
        <label className="ml-auto inline-flex items-center gap-1 text-xs" data-testid="lab-tier">Device tier
          <select className="rounded border border-line p-0.5" value={tier} onChange={(e) => onTier(e.target.value as Tier)}>
            <option value="standard">Standard</option><option value="low">Low</option><option value="high">High</option><option value="adaptive">Adaptive (measured)</option>
          </select>
          {tier === "adaptive" && <span className="text-ink-soft">→ {effTier}</span>}
          {!TIER_CONFIG[tier === "adaptive" ? effTier : tier].verificationRecommended && <span className="text-amber-700">verification not recommended on this tier</span>}
        </label>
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

function ReliabilityPanel({ rel, view, gate, latencyMs, labMs }: { rel: FrameReliability | null; view: ViewEstimate | null; gate?: Readiness | null; latencyMs: number | null; labMs: number }) {
  const row = (k: string, v: React.ReactNode, ok?: boolean) => <div className="flex justify-between gap-3 border-b border-line py-1 last:border-0"><span className="text-ink-soft">{k}</span><span className={ok === false ? "font-semibold text-amber-700" : "font-semibold"}>{v}</span></div>;
  return (
    <details className="card p-4 text-sm" data-testid="lab-reliability">
      <summary className="cursor-pointer eyebrow">Reliability (separate indicators, no combined score){rel ? ` · ${rel.measurementAvailable ? "measuring" : "unavailable"}` : ""}</summary>
      {!rel || !view ? <p className="text-ink-soft">No pose yet.</p> : <>
        {/* P7.8: the view is named only by the time-smoothed gate; otherwise "view uncertain" with its confidence. */}
        {row("Camera view", `${gate ? gate.label : view.view} · ${Math.round((gate ? gate.confidence : view.confidence) * 100)}%${view.turnDeg !== null ? ` · turn ${Math.round(view.turnDeg)}°` : ""}`, gate ? gate.named : view.view !== "uncertain" && view.view !== "changing")}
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
  // P7.10: available values first; unavailable ones folded (each still with its reason).
  const ok = proxies.filter((p) => p.observable && p.value !== null), off = proxies.filter((p) => !(p.observable && p.value !== null));
  const row = (p: (typeof proxies)[number]) => (
    <tr key={p.name} className="border-t border-line align-top" title={p.reason ?? ""}>
      <td className="py-1 pr-2 leading-tight">{p.name}<span className="ml-1 rounded bg-black/5 px-1 text-[10px] text-ink-soft">{SOURCE_TAG[p.source] ?? p.source}</span></td>
      <td className="whitespace-nowrap py-1 text-right font-semibold">{p.observable && p.value !== null ? `${fmt(p.value, p.unit === "ratio" ? 2 : 0)}${p.unit === "deg" ? "°" : ""}` : <span className="text-xs font-normal text-amber-700" title={p.reason}>n/a{p.reason ? ` · ${p.reason.length > 38 ? `${p.reason.slice(0, 36)}…` : p.reason}` : ""}</span>}</td>
    </tr>
  );
  return (
    <div data-testid="lab-proxies">
      {ok.length ? <table className="mt-2 w-full text-sm"><tbody>{ok.map(row)}</tbody></table> : <p className="mt-2 text-sm text-ink-soft">No value available right now.</p>}
      {off.length > 0 && <details className="mt-1"><summary className="cursor-pointer text-xs text-amber-700">{off.length} not available now (why)</summary><table className="w-full text-sm"><tbody>{off.map(row)}</tbody></table></details>}
    </div>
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
  // P7.10: playback follows the live default: estimated points hidden until switched on.
  const [regions, setRegions] = useState<Set<RegionClass>>(() => new Set(REGION_CLASSES.filter((r) => r !== "estimated")));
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
