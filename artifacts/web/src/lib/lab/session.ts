/**
 * Movement Lab (Phase 5): the per-frame record of a lab session and the analytics computed from it. Pure functions:
 * no DOM, no storage. Every value here is derived from the EXISTING Kynex camera pipeline's output (useCamera ->
 * experimental engine): MediaPipe landmarks after the engine's guards and smoothing, the stable view tracker
 * (lib/motion-experimental view.ts), per-frame reliability indicators and the anatomical proxies (anatomy.ts).
 * Nothing is clinically validated; proxies are labelled with their source (estimated-3d / image-2d).
 */
import { anatomicalProxies, frameReliability, type AnatomicalProxy, type FrameReliability, type ViewEstimate } from "@kynex/motion-experimental";
import type { PoseFrame } from "@kynex/motion";

export const LAB_FORMAT = "kynex-movement-lab/1";

/** One analysed frame, compact enough to store minutes of data locally. */
export interface LabFrame {
  /** Milliseconds since the recording (or live session) started. */
  t: number;
  /** 33 x [x, y, visibility] normalised image coordinates; visibility 0 = not observed (never drawn as observed). */
  img: number[][];
  /** 33 x [x, y, z] model-estimated world landmarks, metres (MediaPipe's estimate; NOT a measured 3D reconstruction). */
  wld: number[][] | null;
  /** Joints a guard holds as suspect on this frame. */
  suspect: number[];
  view: string;
  viewConfidence: number;
  available: boolean;
  /** Proxy name -> value (null = not available on this frame). */
  p: Record<string, number | null>;
  /** Reasons the measurement is not available (empty when available). */
  why: string[];
}

export interface LabMeta {
  format: typeof LAB_FORMAT;
  id: string;
  createdAt: string;
  exercise: string | null;
  mirrored: boolean;
  aspect: number;
  engine: string;
  switches: string;
  appBuild: string;
  durationMs: number;
  limitations: string[];
}

export const LIMITATIONS = [
  "Development tool for test accounts. Not a medical device; no value here is clinically validated.",
  "Angles are proxies from a single phone camera: 'estimated-3d' values come from the pose model's own 3D estimate (not a measured reconstruction); 'image-2d' values are in the picture plane and depend on camera position.",
  "A measurement is shown only when its joints are observed and the camera view supports it; otherwise it is marked unavailable, never filled in.",
  "Independent-model agreement (MoveNet) is agreement between two models, not ground truth.",
  "No individual vertebrae are tracked; trunk and neck values are whole-segment proxies.",
];

/** Frame -> LabFrame using the library's view, reliability and proxy layers. */
export function analyseFrame(f: PoseFrame, t: number, view: ViewEstimate, required: readonly number[], requiredView: "front" | "side" | "any" | undefined, suspect: readonly number[] = []): { frame: LabFrame; proxies: AnatomicalProxy[]; reliability: FrameReliability } {
  const proxies = anatomicalProxies(f as never, view);
  const reliability = frameReliability(f as never, required, view, requiredView, { suspect });
  const p: Record<string, number | null> = {};
  for (const x of proxies) p[x.name] = x.observable && x.value !== null && Number.isFinite(x.value) ? round(x.value, 2) : null;
  return {
    frame: {
      t: Math.round(t),
      img: f.image.map((q) => [round(q.x, 4), round(q.y, 4), round(q.visibility ?? 0, 2)]),
      wld: f.world?.length ? f.world.map((q) => [round(q.x, 4), round(q.y, 4), round(q.z, 4)]) : null,
      suspect: [...suspect],
      view: view.view,
      viewConfidence: round(view.confidence, 2),
      available: reliability.measurementAvailable,
      p,
      why: reliability.reasons,
    },
    proxies,
    reliability,
  };
}

const round = (v: number, d: number) => (Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : 0);

/** The frame shown at time t (the last frame at or before t; null before the first). Binary search. */
export function frameAt(frames: readonly LabFrame[], t: number): LabFrame | null {
  let lo = 0, hi = frames.length - 1, best = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (frames[m]!.t <= t) { best = m; lo = m + 1; } else hi = m - 1; }
  return best >= 0 ? frames[best]! : null;
}

export interface ProxySummary {
  name: string;
  samples: number;
  /** Share of frames on which the proxy was available. */
  availability: number;
  min: number | null;
  max: number | null;
  range: number | null;
  mean: number | null;
  /** Peak rate of change, units per second, over available consecutive frames <= 150 ms apart. */
  peakRate: number | null;
  /** Movement cycles: excursions beyond 50% of the range from the session's starting level (estimate). */
  cycles: number;
}

/** Smallest range worth counting cycles over: 5 deg for angles, 0.2 for ratio proxies (2D shifts and alignments). */
export const minCycleRange = (name: string) => (/alignment|shift|forward proxy|ratio/.test(name) ? 0.2 : 5);

export function summarise(frames: readonly LabFrame[], name: string): ProxySummary {
  const vals = frames.map((f) => ({ t: f.t, v: f.p[name] ?? null }));
  const ok = vals.filter((x): x is { t: number; v: number } => x.v !== null);
  const out: ProxySummary = { name, samples: frames.length, availability: frames.length ? ok.length / frames.length : 0, min: null, max: null, range: null, mean: null, peakRate: null, cycles: 0 };
  if (!ok.length) return out;
  const vs = ok.map((x) => x.v);
  out.min = Math.min(...vs); out.max = Math.max(...vs); out.range = out.max - out.min;
  out.mean = vs.reduce((a, b) => a + b, 0) / vs.length;
  let peak = 0;
  for (let i = 1; i < ok.length; i++) {
    const dt = (ok[i]!.t - ok[i - 1]!.t) / 1000;
    if (dt > 0 && dt <= 0.15) peak = Math.max(peak, Math.abs(ok[i]!.v - ok[i - 1]!.v) / dt);
  }
  out.peakRate = peak || null;
  // Cycles: leave the starting band (beyond 50% of the range from the first value's side) and come back.
  if (out.range >= minCycleRange(name)) {
    const start = vs.slice(0, Math.min(5, vs.length)).reduce((a, b) => a + b, 0) / Math.min(5, vs.length);
    const far = Math.abs(out.max - start) >= Math.abs(out.min - start) ? out.max : out.min;
    const hi = start + 0.5 * (far - start), back = start + 0.2 * (far - start);
    let away = false;
    for (const v of vs) {
      const beyond = far > start ? v >= hi : v <= hi;
      const home = far > start ? v <= back : v >= back;
      if (!away && beyond) away = true;
      else if (away && home) { away = false; out.cycles++; }
    }
  }
  return out;
}

const csvCell = (v: unknown) => { const s = v === null || v === undefined ? "" : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

/** CSV: one row per frame; proxies as columns (empty = unavailable); view and availability columns. */
export function toCsv(frames: readonly LabFrame[], names: readonly string[]): string {
  const head = ["t_ms", "view", "view_confidence", "measurement_available", "suspect_joints", ...names, "unavailable_reasons"];
  const rows = frames.map((f) => [f.t, f.view, f.viewConfidence, f.available, f.suspect.join(" "), ...names.map((n) => f.p[n] ?? ""), f.why.join("; ")]);
  return [head, ...rows].map((r) => r.map(csvCell).join(",")).join("\n") + "\n";
}

/** JSON export: metadata, limitations, per-proxy summaries and every frame. */
export function toJson(meta: LabMeta, frames: readonly LabFrame[]): string {
  const names = proxyNames(frames);
  return JSON.stringify({ ...meta, summaries: names.map((n) => summarise(frames, n)), frames }, null, 0);
}

export function proxyNames(frames: readonly LabFrame[]): string[] {
  const s = new Set<string>();
  for (const f of frames.slice(0, 50)) for (const k of Object.keys(f.p)) s.add(k);
  return [...s];
}
