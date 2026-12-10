/**
 * Movement Lab (Phase 5, test accounts only, experimental engine). A live movement-analysis workbench built ON the
 * existing Kynex camera engine: useCamera (pose.ts) with the experimental engine and the tester's camera switches, so
 * guards, secondary verification, smoothing and the frame clock are exactly the app's. On top it shows the stable
 * camera-view layer, per-frame reliability indicators and anatomical proxies, a configurable skeleton / angle overlay,
 * an estimated-3D skeleton, live charts, synchronised local recording and playback, analytics and exports.
 * Everything stays on the device. Nothing here is clinically validated (LIMITATIONS in lib/lab/session.ts).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Me } from "@kynex/api-client-react";
import * as experimental from "@kynex/motion-experimental";
import type { PoseFrame } from "@kynex/motion";
import { Shell } from "../../components/Shell.tsx";
import { useCamera } from "../../lib/pose.ts";
import { resolveSwitches, savedOverrides, SWITCHES_STORAGE_KEY, type CameraSwitches } from "../../lib/camera-switches.ts";
import { analyseFrame, frameAt, LAB_FORMAT, LIMITATIONS, proxyNames, summarise, toCsv, toJson, type LabFrame, type LabMeta } from "../../lib/lab/session.ts";
import { deleteRecording, getRecording, listRecordings, saveRecording, type LabListing, type LabRecording } from "../../lib/lab/store.ts";
import { ANGLES, DEFAULT_OVERLAY, drawOverlay, type OverlayOptions } from "../../lib/lab/draw.ts";
import { DEFAULT_VIEW3D, draw3d, type View3D } from "../../lib/lab/skeleton3d.ts";
import { TimeChart } from "./TimeChart.tsx";

const COLORS = ["#2a76b8", "#d96a1c", "#2f9e73", "#8a5cc2"];
const FREE = { id: "free", label: "Free movement (all limbs)", required: [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28], view: undefined as "front" | "side" | undefined };
const OVERLAY_KEY = "kynex-lab-overlay";
/** Lab verification bundle (Phase 3-5 switches). Off unless the tester turns it on. */
const VERIFY_BUNDLE: Partial<CameraSwitches> = { secondaryVerification: true, secondaryLightning: true, secondaryRobustIdentity: true, jointJumpSecondaryAssisted: true, secondaryRelativeBudgets: true };

function loadOverlay(): OverlayOptions { try { return { ...DEFAULT_OVERLAY, ...JSON.parse(localStorage.getItem(OVERLAY_KEY) ?? "{}") }; } catch { return { ...DEFAULT_OVERLAY }; } }
const download = (name: string, data: Blob) => { const a = document.createElement("a"); a.href = URL.createObjectURL(data); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
const fmt = (v: number | null | undefined, d = 0) => (v === null || v === undefined || !Number.isFinite(v) ? "–" : (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d));

export function MovementLabPage({ me }: { me: Me }) {
  const [tab, setTab] = useState<"live" | "recordings">("live");
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <Shell me={me} title="Movement Lab" subtitle="Experimental · test accounts only · on-device" back={{ label: "Account", href: "/account" }} wide>
      <div className="flex gap-2" role="tablist">
        {(["live", "recordings"] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? "btn-primary" : "btn-secondary"} onClick={() => { setTab(t); setOpenId(null); }}>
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

interface LiveState { frame: LabFrame | null; proxies: experimental.AnatomicalProxy[]; rel: experimental.FrameReliability | null; view: experimental.ViewEstimate | null; fps: number; latencyMs: number | null; history: LabFrame[]; labMs: number }

function LivePanel({ onSaved }: { onSaved: (id: string) => void }) {
  const [exerciseId, setExerciseId] = useState("free");
  const def = exerciseId === "free" ? null : experimental.getExercise(exerciseId);
  const required = useMemo(() => (def ? [...new Set(def.required("left").concat(def.required("right")))] : FREE.required), [def]);
  const requiredView = def?.view;
  const [overlay, setOverlay] = useState<OverlayOptions>(loadOverlay);
  useEffect(() => { try { localStorage.setItem(OVERLAY_KEY, JSON.stringify(overlay)); } catch { /* private mode */ } }, [overlay]);
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [verify, setVerify] = useState(() => !!savedOverrides().secondaryVerification);
  const switches = useMemo(() => resolveSwitches("experimental", savedOverrides()), [verify]); // eslint-disable-line react-hooks/exhaustive-deps
  const engine = useMemo(() => ({ PoseSmoother: experimental.PoseSmoother, DisplaySmoother: switches.displaySmoothing ? experimental.DisplaySmoother : null, choice: "experimental", switches, perCameraFrame: switches.cameraFrameScheduling, workerInference: switches.workerInference }), [switches]);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const canvas3d = useRef<HTMLCanvasElement | null>(null);
  const view3d = useRef<View3D>({ ...DEFAULT_VIEW3D });
  const viewTracker = useRef(new experimental.ViewTracker({ stable: true }));
  const opts = useRef(overlay); opts.current = { ...overlay, mirror: facing === "user" };
  const req = useRef({ required, requiredView }); req.current = { required, requiredView };
  const t0 = useRef(performance.now());
  const latest = useRef<LiveState>({ frame: null, proxies: [], rel: null, view: null, fps: 0, latencyMs: null, history: [], labMs: 0 });
  const times = useRef<number[]>([]);
  const rec = useRef<{ frames: LabFrame[]; start: number; recorder: MediaRecorder | null; chunks: Blob[]; videoStart: number | null } | null>(null);
  const [recording, setRecording] = useState(false);
  const [ui, setUi] = useState<LiveState>(latest.current);
  const [secondary, setSecondary] = useState<Record<string, unknown> | null>(null);
  const [saving, setSaving] = useState(false);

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
    const drawn = (display ?? frame).image.map((q) => [q.x, q.y, q.visibility ?? 0]);
    if (overlayRef.current) drawOverlay(overlayRef.current, vw, vh, drawn, suspect, opts.current);
    if (canvas3d.current) draw3d(canvas3d.current, lf.wld, lf.img.map((p) => p[2]!), view3d.current);
    const history = [...latest.current.history, lf].filter((x) => x.t >= t - 10000);
    if (rec.current) rec.current.frames.push({ ...lf, t: Math.round(now - rec.current.start) });
    // Lab's own per-frame cost (analysis + drawing), smoothed: shown so its overhead on the camera loop is visible.
    const labMs = 0.9 * latest.current.labMs + 0.1 * (performance.now() - now);
    latest.current = { frame: lf, proxies, rel: reliability, view, fps: times.current.length / 2, latencyMs: frame.t ? now - frame.t : null, history, labMs };
    (window as unknown as { __labStats?: unknown }).__labStats = { fps: latest.current.fps, labMs, latencyMs: latest.current.latencyMs };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const cam = useCamera(onFrame, engine as never, def && def.laterality !== "bilateral" ? ["arms", "legs"] : [], required);

  // Panels refresh at ~5 Hz; overlay and 3D are drawn every frame above.
  useEffect(() => { const id = window.setInterval(() => { setUi(latest.current); setSecondary(cam.secondarySummary()); }, 200); return () => clearInterval(id); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => cam.stop(), []); // eslint-disable-line react-hooks/exhaustive-deps
  const start = () => { t0.current = performance.now(); viewTracker.current = new experimental.ViewTracker({ stable: true }); latest.current = { ...latest.current, history: [] }; void cam.start(facing); };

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

  const startRecording = () => {
    const stream = cam.videoRef.current?.srcObject as MediaStream | null;
    const state = { frames: [] as LabFrame[], start: performance.now(), recorder: null as MediaRecorder | null, chunks: [] as Blob[], videoStart: null as number | null };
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
  const stopRecording = async () => {
    const r = rec.current; if (!r) return;
    rec.current = null; setRecording(false); setSaving(true);
    let video: Blob | null = null;
    if (r.recorder && r.recorder.state !== "inactive") {
      await new Promise<void>((res) => { r.recorder!.onstop = () => res(); r.recorder!.stop(); });
      if (r.chunks.length) video = new Blob(r.chunks, { type: r.recorder.mimeType || "video/webm" });
    }
    const v = cam.videoRef.current;
    const id = `lab-${new Date().toISOString().replace(/[:.]/g, "-")}`;
    const meta: LabMeta = { format: LAB_FORMAT, id, createdAt: new Date().toISOString(), exercise: def?.id ?? null, mirrored: facing === "user", aspect: v && v.videoHeight ? v.videoWidth / v.videoHeight : 4 / 3,
      engine: "experimental", switches: experimental && JSON.stringify(switches), appBuild: typeof __KYNEX_APP_BUILD__ === "string" ? __KYNEX_APP_BUILD__ : "unknown",
      durationMs: r.frames.length ? r.frames.at(-1)!.t : 0, limitations: LIMITATIONS };
    const ok = await saveRecording({ meta, frames: r.frames, video, videoStartOffsetMs: r.videoStart !== null ? Math.round(r.videoStart - r.start) : 0 });
    setSaving(false);
    if (ok) onSaved(id);
  };

  // Drag to rotate the 3D view.
  const drag = useRef<{ x: number; y: number } | null>(null);
  const on3dDown = (e: React.PointerEvent) => { drag.current = { x: e.clientX, y: e.clientY }; (e.target as Element).setPointerCapture(e.pointerId); };
  const on3dMove = (e: React.PointerEvent) => { if (!drag.current) return; view3d.current = { ...view3d.current, yaw: view3d.current.yaw + (e.clientX - drag.current.x) * 0.01, pitch: Math.max(-1.2, Math.min(1.2, view3d.current.pitch + (e.clientY - drag.current.y) * 0.01)) }; drag.current = { x: e.clientX, y: e.clientY }; };

  const f = ui.frame;
  const shown = ui.proxies.filter((p) => p.value !== null || !p.observable);
  const chartNames = proxyChoice(ui.proxies, overlay.angles);
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <section className="flex min-w-0 flex-col gap-3">
        <div className="relative overflow-hidden rounded-2xl bg-black" style={{ aspectRatio: "4 / 3" }}>
          <video ref={cam.videoRef} className="absolute inset-0 h-full w-full object-contain" style={{ transform: facing === "user" ? "scaleX(-1)" : undefined }} muted playsInline data-testid="lab-video" />
          <canvas ref={overlayRef} className="pointer-events-none absolute inset-0 h-full w-full" data-testid="lab-overlay" />
          <div className="absolute left-2 top-2 flex flex-wrap gap-1 text-xs">
            <Chip>{cam.status}</Chip>
            {cam.status === "running" && <Chip>{ui.fps.toFixed(0)} fps</Chip>}
            {ui.view && <Chip tone={ui.view.view === "changing" || ui.view.view === "uncertain" ? "warn" : "ok"}>view: {ui.view.view} ({Math.round(ui.view.confidence * 100)}%)</Chip>}
            {f && <Chip tone={f.available ? "ok" : "warn"}>{f.available ? "measuring" : "measurement unavailable"}</Chip>}
            {recording && <Chip tone="rec">● REC {((performance.now() - (rec.current?.start ?? 0)) / 1000).toFixed(0)} s</Chip>}
          </div>
          {cam.status !== "running" && (
            <div className="absolute inset-0 grid place-items-center p-6 text-center text-white">
              <div>
                <p className="font-semibold">{cam.status === "loading" ? "Starting camera and pose model…" : "Camera is off"}</p>
                {cam.error && <p className="mt-1 text-sm text-red-300">{cam.error}</p>}
              </div>
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {cam.status === "running" || cam.status === "loading"
            ? <button className="btn-secondary" onClick={() => { if (recording) void stopRecording(); cam.stop(); }}>Stop camera</button>
            : <button className="btn-primary" onClick={start} data-testid="lab-start">Start camera</button>}
          <button className="btn-secondary" disabled={cam.status === "running"} onClick={() => setFacing(facing === "user" ? "environment" : "user")}>{facing === "user" ? "Front camera" : "Back camera"}</button>
          {recording
            ? <button className="btn-primary !bg-red-600" onClick={() => void stopRecording()} data-testid="lab-stop-rec">Stop &amp; save</button>
            : <button className="btn-secondary" disabled={cam.status !== "running" || saving} onClick={startRecording} data-testid="lab-record">{saving ? "Saving…" : "Record"}</button>}
          <button className={verify ? "btn-primary" : "btn-secondary"} onClick={toggleVerify} title="MoveNet verification, robust identity, secondary-assisted recovery, relative budgets">
            MoveNet verification: {verify ? "on" : "off"}
          </button>
        </div>
        <section className="card p-4">
          <p className="eyebrow">Live chart · last 10 s</p>
          <TimeChart series={chartNames.map((n, i) => ({ name: n, color: COLORS[i % COLORS.length]!, points: ui.history.map((h) => [h.t, h.p[n] ?? null] as [number, number | null]) }))} windowMs={ui.history.length ? [ui.history.at(-1)!.t - 10000, ui.history.at(-1)!.t] : undefined} />
        </section>
      </section>

      <aside className="flex min-w-0 flex-col gap-3">
        <section className="card flex flex-col gap-2 p-4">
          <p className="eyebrow">Exercise context</p>
          <select className="w-full min-w-0 rounded-lg border border-line p-2" value={exerciseId} onChange={(e) => setExerciseId(e.target.value)} disabled={cam.status === "running"}>
            <option value="free">{FREE.label}</option>
            {experimental.EXERCISES.map((e) => <option key={e.id} value={e.id}>{e.name.en} ({e.view} view)</option>)}
          </select>
          <p className="text-xs text-ink-soft">Sets which joints must be observed and which camera view the measurement needs.</p>
        </section>
        <OverlaySettings value={overlay} onChange={setOverlay} />
        <section className="card p-4">
          <p className="eyebrow">Estimated 3D skeleton</p>
          <canvas ref={canvas3d} className="mt-2 h-64 w-full cursor-grab touch-none rounded-xl" onPointerDown={on3dDown} onPointerMove={on3dMove} onPointerUp={() => (drag.current = null)} data-testid="lab-3d" />
        </section>
        <ReliabilityPanel rel={ui.rel} view={ui.view} latencyMs={ui.latencyMs} labMs={ui.labMs} />
        {verify && <VerificationPanel summary={secondary} />}
        <section className="card p-4">
          <p className="eyebrow">Anatomical proxies (live)</p>
          <ProxyTable proxies={shown} />
        </section>
      </aside>
    </div>
  );
}

function proxyChoice(proxies: experimental.AnatomicalProxy[], angles: string[]): string[] {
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
    <details className="card p-4" open>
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

function ReliabilityPanel({ rel, view, latencyMs, labMs }: { rel: experimental.FrameReliability | null; view: experimental.ViewEstimate | null; latencyMs: number | null; labMs: number }) {
  const row = (k: string, v: React.ReactNode, ok?: boolean) => <div className="flex justify-between gap-3 border-b border-line py-1 last:border-0"><span className="text-ink-soft">{k}</span><span className={ok === false ? "font-semibold text-amber-700" : "font-semibold"}>{v}</span></div>;
  return (
    <section className="card p-4 text-sm" data-testid="lab-reliability">
      <p className="eyebrow">Reliability (separate indicators, no combined score)</p>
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
        {row("Lab analysis + drawing per frame", `${labMs.toFixed(1)} ms`)}
      </>}
    </section>
  );
}

/** Live counters of the MoveNet verification running inside the camera engine (agreement, not ground truth). */
function VerificationPanel({ summary }: { summary: Record<string, unknown> | null }) {
  const s = summary as null | { dispatches: number; results: number; confirms: number; vetoes: number; timeouts: number; failures: number; inferMedMs: number | null; suspended: string | null; relativeBaseline: { cost: number; gap: number } | null; client?: { backend?: string | null } };
  return (
    <section className="card p-4 text-sm" data-testid="lab-verification">
      <p className="eyebrow">MoveNet verification (second model)</p>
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
    </section>
  );
}

function ProxyTable({ proxies }: { proxies: experimental.AnatomicalProxy[] }) {
  if (!proxies.length) return <p className="text-sm text-ink-soft">No pose yet.</p>;
  return (
    <table className="mt-1 w-full text-sm" data-testid="lab-proxies">
      <thead><tr className="text-left text-xs text-ink-soft"><th className="py-1">Proxy</th><th>Value</th><th>Source</th></tr></thead>
      <tbody>
        {proxies.map((p) => (
          <tr key={p.name} className="border-t border-line" title={p.reason ?? ""}>
            <td className="py-1 pr-2">{p.name}</td>
            <td className="whitespace-nowrap pr-2 font-semibold">{p.observable && p.value !== null ? `${fmt(p.value, p.unit === "ratio" ? 2 : 0)}${p.unit === "deg" ? "°" : ""}` : <span className="text-amber-700">n/a</span>}</td>
            <td className="text-xs text-ink-soft">{p.source}{!p.observable && p.reason ? ` · ${p.reason}` : ""}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* --------------------------------------------------------------- Recordings --------------------------------------------------------------- */

function RecordingsList({ onOpen }: { onOpen: (id: string) => void }) {
  const [items, setItems] = useState<LabListing[] | null>(null);
  useEffect(() => { void listRecordings().then(setItems); }, []);
  if (!items) return <p className="text-ink-soft">Loading…</p>;
  if (!items.length) return <p className="card p-4 text-ink-soft">No recordings yet. Start the camera in Live analysis and press Record.</p>;
  return (
    <ul className="card divide-y divide-line" data-testid="lab-recordings">
      {items.map((r) => (
        <li key={r.id} className="flex items-center justify-between gap-3 p-3">
          <span><span className="font-semibold">{new Date(r.createdAt).toLocaleString()}</span><span className="block text-xs text-ink-soft">{(r.durationMs / 1000).toFixed(1)} s · {r.frames} frames · {r.exercise ?? "free movement"} · {r.hasVideo ? "video + landmarks" : "landmarks only"}</span></span>
          <button className="btn-secondary" onClick={() => onOpen(r.id)}>Open</button>
        </li>
      ))}
    </ul>
  );
}

function PlaybackPanel({ id, onBack }: { id: string; onBack: () => void }) {
  const [rec, setRec] = useState<LabRecording | null | undefined>(undefined);
  const [t, setT] = useState(0);
  const [overlay, setOverlay] = useState<OverlayOptions>(loadOverlay);
  const [speed, setSpeed] = useState(1);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const canvas3d = useRef<HTMLCanvasElement | null>(null);
  const view3d = useRef<View3D>({ ...DEFAULT_VIEW3D });
  const url = useMemo(() => (rec?.video ? URL.createObjectURL(rec.video) : null), [rec]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  useEffect(() => { void getRecording(id).then(setRec); }, [id]);
  const names = useMemo(() => (rec ? proxyNames(rec.frames) : []), [rec]);
  const [chosen, setChosen] = useState<string[]>([]);
  useEffect(() => { if (names.length && !chosen.length) setChosen(names.filter((n) => /knee flexion$/.test(n)).slice(0, 2)); }, [names]); // eslint-disable-line react-hooks/exhaustive-deps
  const duration = rec?.meta.durationMs ?? 0;
  const render = useCallback((tm: number) => {
    if (!rec) return;
    const f = frameAt(rec.frames, tm);
    const v = videoRef.current;
    const vw = v?.videoWidth || Math.round(480 * rec.meta.aspect), vh = v?.videoHeight || 480;
    if (overlayRef.current) drawOverlay(overlayRef.current, vw, vh, f?.img ?? null, f?.suspect ?? [], { ...overlay, mirror: rec.meta.mirrored });
    if (canvas3d.current) draw3d(canvas3d.current, f?.wld ?? null, f?.img.map((p) => p[2]!) ?? null, view3d.current);
  }, [rec, overlay]);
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
  return (
    <div className="flex flex-col gap-4" data-testid="lab-playback">
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn-secondary" onClick={onBack}>← All recordings</button>
        <span className="text-sm text-ink-soft">{new Date(rec.meta.createdAt).toLocaleString()} · {(duration / 1000).toFixed(1)} s · {rec.frames.length} frames · {rec.meta.exercise ?? "free movement"}</span>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section className="flex min-w-0 flex-col gap-2">
          <div className="relative overflow-hidden rounded-2xl bg-black" style={{ aspectRatio: `${rec.meta.aspect}` }}>
            {url ? <video ref={videoRef} src={url} className="absolute inset-0 h-full w-full object-contain" style={{ transform: rec.meta.mirrored ? "scaleX(-1)" : undefined }} playsInline muted data-testid="lab-playback-video" />
              : <p className="absolute inset-0 grid place-items-center text-sm text-white/70">No video saved (browser could not record); landmarks only.</p>}
            <canvas ref={overlayRef} className="pointer-events-none absolute inset-0 h-full w-full" />
          </div>
          <input type="range" min={0} max={Math.max(1, duration)} value={Math.min(t, duration)} onChange={(e) => seek(Number(e.target.value))} aria-label="Playback position" />
          <div className="flex flex-wrap items-center gap-2">
            {url && <button className="btn-primary" onClick={() => { const v = videoRef.current; if (v) void (v.paused ? v.play() : v.pause()); }}>Play / pause</button>}
            <button className="btn-secondary" onClick={() => step(-1)}>◀ frame</button>
            <button className="btn-secondary" onClick={() => step(1)}>frame ▶</button>
            <label className="text-sm">speed <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>{[0.25, 0.5, 1].map((s) => <option key={s} value={s}>{s}×</option>)}</select></label>
            <span className="text-sm font-semibold">{(t / 1000).toFixed(2)} s</span>
            {f && <Chip tone={f.available ? "ok" : "warn"}>{f.available ? `view ${f.view}` : `unavailable: ${f.why[0] ?? ""}`}</Chip>}
          </div>
          <section className="card p-4">
            <p className="eyebrow">Proxies over time</p>
            <TimeChart series={chosen.map((n, i) => ({ name: n, color: COLORS[i % COLORS.length]!, points: rec.frames.map((x) => [x.t, x.p[n] ?? null] as [number, number | null]) }))} cursor={t} />
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">
              {names.map((n) => <label key={n} className="inline-flex items-center gap-1"><input type="checkbox" checked={chosen.includes(n)} onChange={(e) => setChosen(e.target.checked ? [...chosen, n].slice(-4) : chosen.filter((x) => x !== n))} />{n}</label>)}
            </div>
          </section>
        </section>
        <aside className="flex min-w-0 flex-col gap-3">
          <section className="card p-4">
            <p className="eyebrow">Estimated 3D at {(t / 1000).toFixed(2)} s</p>
            <canvas ref={canvas3d} className="mt-2 h-64 w-full cursor-grab touch-none rounded-xl"
              onPointerDown={(e) => { drag.cur = { x: e.clientX, y: e.clientY }; (e.target as Element).setPointerCapture(e.pointerId); }}
              onPointerMove={(e) => { if (!drag.cur) return; view3d.current = { ...view3d.current, yaw: view3d.current.yaw + (e.clientX - drag.cur.x) * 0.01, pitch: Math.max(-1.2, Math.min(1.2, view3d.current.pitch + (e.clientY - drag.cur.y) * 0.01)) }; drag.cur = { x: e.clientX, y: e.clientY }; render(t); }}
              onPointerUp={() => { drag.cur = null; }} />
          </section>
          <OverlaySettings value={overlay} onChange={setOverlay} />
          <section className="card p-4">
            <p className="eyebrow">Exports (saved to this device)</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button className="btn-secondary" onClick={() => download(`${base}.json`, new Blob([toJson(rec.meta, rec.frames)], { type: "application/json" }))}>JSON (all data)</button>
              <button className="btn-secondary" onClick={() => download(`${base}.csv`, new Blob([toCsv(rec.frames, names)], { type: "text/csv" }))}>CSV (proxies)</button>
              {rec.video && <button className="btn-secondary" onClick={() => download(`${base}.${rec.video!.type.includes("mp4") ? "mp4" : "webm"}`, rec.video!)}>Video</button>}
              <button className="btn-secondary" onClick={() => { const c = snapshot(videoRef.current, overlayRef.current); if (c) c.toBlob((b) => b && download(`${base}-${Math.round(t)}ms.png`, b)); }}>Snapshot PNG</button>
              <button className="btn-secondary !text-bad" onClick={() => { void deleteRecording(id).then(onBack); }}>Delete</button>
            </div>
          </section>
        </aside>
      </div>
      <section className="card overflow-x-auto p-4">
        <p className="eyebrow">Movement analytics (session)</p>
        <table className="mt-2 w-full text-sm" data-testid="lab-analytics">
          <thead><tr className="text-left text-xs text-ink-soft"><th className="py-1">Proxy</th><th>Available</th><th>Min</th><th>Max</th><th>Range</th><th>Mean</th><th>Peak rate /s</th><th>Cycles (est.)</th></tr></thead>
          <tbody>{summaries.map((s) => (
            <tr key={s.name} className="border-t border-line"><td className="py-1 pr-2">{s.name}</td><td>{Math.round(s.availability * 100)}%</td><td>{fmt(s.min, 1)}</td><td>{fmt(s.max, 1)}</td><td>{fmt(s.range, 1)}</td><td>{fmt(s.mean, 1)}</td><td>{fmt(s.peakRate, 0)}</td><td>{s.cycles}</td></tr>
          ))}</tbody>
        </table>
        <p className="mt-2 text-xs text-ink-soft">Computed only from frames where each proxy was available. Cycles are an estimate (excursions beyond half the range and back), not the exercise rep counter.</p>
      </section>
    </div>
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
