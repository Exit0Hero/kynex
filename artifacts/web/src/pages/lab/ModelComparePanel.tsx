/**
 * Movement Lab "Model comparison" tab (Movement Intelligence V1). Runs ONE model at a time from the common registry
 * on identical frames of a recorded video file, then shows per-model diagnostics and an overlay of what each model
 * returned. The live camera is not running while this tab is open (the Live tab unmounts), so nothing runs
 * concurrently. Results are model output, not ground truth.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { modelAnatomy, type models } from "@kynex/motion-experimental";
import { createModelRegistry, videoFrames } from "../../lib/models/adapters.ts";

const COLORS: Record<string, string> = { "mp-pose-full": "#22c55e", "movenet-lightning": "#f59e0b", "movenet-thunder": "#ef4444", "mp-hand": "#3b82f6", "mp-face": "#a855f7" };
const fmt = (v: number | null | undefined, d = 0) => (v === null || v === undefined || !Number.isFinite(v) ? "–" : v.toFixed(d));

export function ModelComparePanel() {
  const registry = useMemo(() => createModelRegistry(), []);
  const list = useMemo(() => registry.list(), [registry]);
  const [picked, setPicked] = useState<Set<string>>(() => new Set(list.filter((d) => d.availability.state === "available" && d.family === "pose").map((d) => d.id)));
  const [src, setSrc] = useState<{ url: string; name: string } | null>(null);
  const [count, setCount] = useState(20);
  const [busy, setBusy] = useState<string | null>(null);
  const [diag, setDiag] = useState<models.ModelDiagnostics[]>([]);
  const [obs, setObs] = useState<Map<string, models.ModelObservation[]>>(new Map());
  const [frame, setFrame] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stills = useRef<ImageBitmap[]>([]);
  const times = useRef<number[]>([]);

  useEffect(() => () => { void registry.release(); stills.current.forEach((b) => b.close()); if (src) URL.revokeObjectURL(src.url); }, [registry, src]);

  async function run() {
    if (!src) return;
    setError(null); setDiag([]); setObs(new Map()); setFrame(0);
    stills.current.forEach((b) => b.close()); stills.current = []; times.current = [];
    // Keep a copy of each frame for the overlay (same seek times every model receives).
    for await (const f of videoFrames(src.url, count)) { stills.current.push(f.image as ImageBitmap); times.current.push(f.t); }
    const byModel = new Map<string, models.ModelObservation[]>();
    const ids = list.filter((d) => picked.has(d.id)).map((d) => d.id);
    try {
      for (const id of ids) {
        setBusy(id);
        const [d] = await registry.compare([id], () => framesFromStills(stills.current, times.current), (o) => { byModel.set(o.modelId, [...(byModel.get(o.modelId) ?? []), o]); });
        if (d) setDiag((prev) => [...prev, d]);
      }
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    setObs(byModel); setBusy(null);
    (window as unknown as { __modelCompare?: unknown }).__modelCompare = { video: src.name, frames: count, diagnostics: registry.diagnostics(), observations: Object.fromEntries(byModel) };
  }

  // Anatomical view of the current frame: every model mapped to schema identifiers, compared pairwise (never averaged).
  const anat = useMemo(() => [...obs.values()].flatMap((l) => l.filter((o) => o.frameId === frame && modelAnatomy.LAYOUT_OF[o.modelId]).map((o) => modelAnatomy.toAnatomical(o))), [obs, frame]);
  const disagree = useMemo(() => { try { return modelAnatomy.disagreements(anat).sort((a, b) => b.distancePx - a.distancePx); } catch (e) { return String(e); } }, [anat]);

  useEffect(() => {
    const c = canvasRef.current, img = stills.current[frame];
    if (!c || !img) return;
    c.width = img.width; c.height = img.height;
    const g = c.getContext("2d")!;
    g.drawImage(img, 0, 0);
    for (const [id, list] of obs) {
      const o = list.find((x) => x.frameId === frame);
      g.fillStyle = COLORS[id] ?? "#fff";
      for (const s of o?.sets ?? []) {
        if (s.space !== "image-normalized") continue;
        const r = s.label === "face" ? 1.5 : 4;
        for (const p of s.landmarks) { g.beginPath(); g.arc(p.x * img.width, p.y * img.height, r, 0, Math.PI * 2); g.fill(); }
      }
    }
  }, [frame, obs]);

  return (
    <section className="card flex flex-col gap-3 p-4 text-sm" data-testid="model-compare">
      <p className="text-ink-soft">Runs each selected model one after another on the same frames of a recorded video. Model output is not ground truth; agreement between models is not accuracy.</p>
      <div className="flex flex-wrap gap-3">
        {list.map((d) => {
          const off = d.availability.state !== "available";
          return (
            <label key={d.id} className={`flex items-center gap-1 ${off ? "opacity-50" : ""}`} title={off && d.availability.state === "unavailable" ? d.availability.reason : d.limitations.join("\n")}>
              <input type="checkbox" disabled={off || !!busy} checked={picked.has(d.id)} onChange={(e) => setPicked((p) => { const n = new Set(p); if (e.target.checked) n.add(d.id); else n.delete(d.id); return n; })} data-testid={`model-${d.id}`} />
              <span style={{ color: COLORS[d.id] }}>●</span> {d.label}{off ? " (unavailable)" : ""}
            </label>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input type="file" accept="video/*" disabled={!!busy} data-testid="model-video" onChange={(e) => { const f = e.target.files?.[0]; if (f) { if (src) URL.revokeObjectURL(src.url); setSrc({ url: URL.createObjectURL(f), name: f.name }); } }} />
        <label>Frames <input type="number" min={1} max={200} value={count} className="w-16 rounded border px-1" onChange={(e) => setCount(Math.max(1, Math.min(200, Number(e.target.value) || 1)))} /></label>
        <button className="btn-primary btn-compact" disabled={!src || !!busy || picked.size === 0} onClick={() => void run()} data-testid="model-run">{busy ? `Running ${busy}…` : "Run comparison"}</button>
      </div>
      {error && <p className="text-red-600">{error}</p>}
      {diag.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs" data-testid="model-diagnostics">
            <thead><tr><th>Model</th><th>Start (ms)</th><th>Frames</th><th>Failures</th><th>Latency p50 / p95 (ms)</th><th>Detected</th><th>Landmarks / frame</th><th>Coverage</th><th>Heap before / peak (MB)</th></tr></thead>
            <tbody>{diag.map((d) => (
              <tr key={d.modelId}>
                <td style={{ color: COLORS[d.modelId] }}>{d.modelId}</td><td>{fmt(d.initMs)}</td><td>{d.calls}</td><td>{d.failures}{d.lastError ? ` (${d.lastError})` : ""}</td>
                <td>{fmt(d.latencyP50, 1)} / {fmt(d.latencyP95, 1)}</td><td>{fmt(d.detectionRate === null ? null : d.detectionRate * 100)} %</td><td>{fmt(d.meanLandmarks, 1)}</td><td>{fmt(d.primaryCoverage === null ? null : d.primaryCoverage * 100)} %</td>
                <td>{fmt(d.heapBeforeMB)} / {fmt(d.heapPeakMB)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {stills.current.length > 0 && obs.size > 0 && (
        <div className="flex flex-col gap-2">
          <input type="range" min={0} max={stills.current.length - 1} value={frame} onChange={(e) => setFrame(Number(e.target.value))} aria-label="Frame" />
          <canvas ref={canvasRef} className="max-h-[60vh] w-full object-contain" data-testid="model-overlay" />
          <div className="overflow-x-auto" data-testid="model-anatomy">
            <p className="font-semibold">Anatomical observations, frame {frame + 1}</p>
            <table className="w-full text-left text-xs">
              <thead><tr><th>Model</th><th>Observed</th><th>Uncertain</th><th>Derived</th><th>Unavailable</th><th>Unmapped native</th></tr></thead>
              <tbody>{anat.map((a) => {
                const n = (st: string) => a.points.filter((p) => p.status === st && p.space === "image-normalized").length;
                return <tr key={a.modelId}><td style={{ color: COLORS[a.modelId] }}>{a.modelId}</td><td>{n("observed")}</td><td>{n("uncertain")}</td><td>{n("derived")}</td><td>{a.unavailable.length}</td><td>{a.unmapped.length}</td></tr>;
              })}</tbody>
            </table>
            <p className="mt-2 font-semibold">Disagreement between models (image plane, largest first)</p>
            <p className="text-ink-soft">Distance between two models' points for the same identifier. "Definitions differ" means one model's point is only an approximate match, so part of the distance is a definition difference, not an error.</p>
            {typeof disagree === "string" ? <p className="text-red-600">{disagree}</p> : (
              <table className="w-full text-left text-xs" data-testid="model-disagreement">
                <thead><tr><th>Identifier</th><th>Models</th><th>Distance (px)</th><th>% of diagonal</th><th>Definitions</th></tr></thead>
                <tbody>{disagree.slice(0, 25).map((d) => (
                  <tr key={`${d.id}-${d.a.modelId}-${d.b.modelId}`}><td>{d.id}{d.a.status === "derived" ? " (derived)" : ""}</td><td>{d.a.modelId} / {d.b.modelId}</td><td>{fmt(d.distancePx, 1)}</td><td>{fmt(d.relative * 100, 1)}</td><td>{d.definitionDiffers ? "differ" : "same"}</td></tr>
                ))}</tbody>
              </table>
            )}
          </div>
        </div>
      )}
      <details><summary className="cursor-pointer font-semibold">Model limitations</summary>
        <ul className="mt-2 list-disc pl-5">{list.map((d) => <li key={d.id}><b>{d.label}</b>: {d.availability.state === "unavailable" ? `unavailable: ${d.availability.reason}. ` : ""}{d.limitations.join(" ")}</li>)}</ul>
      </details>
    </section>
  );
}

/** Copies of the kept stills, so each model receives identical pixels and the registry can close its own copies. */
async function* framesFromStills(stills: ImageBitmap[], times: number[]): AsyncGenerator<models.ModelInput> {
  for (let i = 0; i < stills.length; i++) {
    const image = await createImageBitmap(stills[i]!);
    yield { frameId: i, t: times[i] ?? i, width: image.width, height: image.height, image };
  }
}
