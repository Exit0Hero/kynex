/**
 * Skeleton display benchmark on real frames (24 Dec 2026, skeleton-stability sprint).
 *
 *   node bench/camera/display-bench.ts <file.json.gz>... [--json out.json]
 *
 * Inputs: patient-camera diagnostics files (camera-diag.ts, `?camdiag=1`) or offline pose files (`.pf.json.gz`, same
 * packed frame format). Each file is replayed frame by frame, at its own timestamps, through:
 *   raw       the pose model's points as delivered
 *   shipped   the app's drawing path: PoseIntegrity -> DisplaySmoother -> limitDisplayTrail
 *   stable    candidate display stabiliser (display-stabiliser.ts) -> DisplaySmoother -> limitDisplayTrail
 * and measured on the same 2D image points, in pixels of the camera image and in torso lengths.
 *
 * There is no annotated ground truth in these files. "Error" is against an offline, non-causal robust reference
 * (5-frame centred median, then 5-frame centred mean, of the raw points): a proxy that punishes spikes, swaps and lag,
 * and is labelled as such. Limb-length stability and frame-to-frame steps need no reference.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { unpackDiagFrame } from "../../lib/motion-experimental/src/replay.ts";
import { DisplaySmoother } from "../../lib/motion-experimental/src/filters.ts";
import type { PoseFrame } from "../../lib/motion-experimental/src/types.ts";
import { PoseIntegrity } from "../../artifacts/web/src/lib/pose-integrity.ts";
import { limitDisplayTrail } from "../../artifacts/web/src/lib/display-trailing.ts";
import { DisplayStabiliser } from "../../artifacts/web/src/lib/display-stabiliser.ts";

type Pt = { x: number; y: number } | null;
type Track = { t: number; pts: Pt[] }[];

const JOINTS = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
const LIMBS: [string, number, number][] = [
  ["thigh L", 23, 25], ["thigh R", 24, 26], ["shin L", 25, 27], ["shin R", 26, 28],
  ["upper arm L", 11, 13], ["upper arm R", 12, 14], ["forearm L", 13, 15], ["forearm R", 14, 16],
];
const VIS = 0.5;

function load(file: string): { frames: (PoseFrame | null)[]; W: number; H: number; name: string } {
  const doc = JSON.parse(gunzipSync(readFileSync(file)).toString());
  if (doc.runs) {
    const run = doc.runs.find((r: { frames: unknown[] }) => r.frames.length);
    const [W, H] = run.videoSize ?? [960, 1280];
    return { frames: run.frames.map((f: { pf?: number[] | null }) => (f.pf ? unpackDiagFrame(f.pf) : null)), W, H, name: file.split(/[\\/]/).pop()! };
  }
  const fps = doc.fps ?? 15;
  const H = doc.height ?? 1280, W = doc.width ?? Math.round(H * (doc.frames.find((a: number[]) => a.length > 1)?.[1] ?? 0.75));
  return { frames: doc.frames.map((a: number[], i: number) => (a.length > 1 ? { ...unpackDiagFrame(a), t: a[0] ?? (i * 1000) / fps } : null)), W, H, name: file.split(/[\\/]/).pop()! };
}

function toPts(f: PoseFrame): Pt[] {
  return f.image.map((p) => (p && (p.visibility ?? 1) >= VIS && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1 ? { x: p.x, y: p.y } : null));
}

function pipelines(frames: (PoseFrame | null)[]): Record<string, Track> {
  const VARIANTS: Record<string, ConstructorParameters<typeof DisplayStabiliser>[0]> = process.env.ABLATE ? { "swap only": { gate: false, stretch: false }, "gate only": { swap: false, stretch: false }, "stretch only": { swap: false, gate: false }, "swap+gate": { stretch: false }, stable: {} } : process.env.GRID ? JSON.parse(process.env.GRID) : { stable: {} };
  const out: Record<string, Track> = { raw: [], shipped: [] };
  const vs = Object.entries(VARIANTS).map(([k, o]) => { out[k] = []; const oo = o as Record<string, number | boolean>; return { k, st: new DisplayStabiliser(o), ds: new DisplaySmoother({ minCutoff: oo.minCutoff as number | undefined, beta: oo.beta as number | undefined }), integ: new PoseIntegrity() }; });
  const integ = new PoseIntegrity();
  const ds = new DisplaySmoother();
  let lastT = -Infinity;
  for (const raw of frames) {
    if (!raw) continue;
    if (raw.t - lastT >= 500) { ds.reset(); for (const v of vs) { v.ds.reset(); v.st.reset(); } } // the app resets the drawing filter after a dropout
    lastT = raw.t;
    out.raw!.push({ t: raw.t, pts: toPts(raw) });
    const checked = integ.apply(raw);
    out.shipped!.push({ t: raw.t, pts: toPts(limitDisplayTrail(ds.apply(checked), checked, raw)) });
    for (const v of vs) { const c = v.st.apply(v.integ.apply(raw)); out[v.k]!.push({ t: raw.t, pts: toPts(limitDisplayTrail(v.ds.apply(c), c, c)) }); }
  }
  return out;
}

const q = (a: number[], p: number) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))]! : NaN; };
const med = (a: number[]) => q(a, 0.5);

function reference(raw: Track): Pt[][] {
  const n = raw.length, out: Pt[][] = [];
  const m1: Pt[][] = raw.map((_, i) => raw[0]!.pts.map((__, j) => {
    const xs: number[] = [], ys: number[] = [];
    for (let k = Math.max(0, i - 2); k <= Math.min(n - 1, i + 2); k++) { const p = raw[k]!.pts[j]; if (p) { xs.push(p.x); ys.push(p.y); } }
    return xs.length >= 3 ? { x: med(xs), y: med(ys) } : null;
  }));
  for (let i = 0; i < n; i++) out.push(m1[0]!.map((_, j) => {
    let sx = 0, sy = 0, c = 0;
    for (let k = Math.max(0, i - 2); k <= Math.min(n - 1, i + 2); k++) { const p = m1[k]![j]; if (p) { sx += p.x; sy += p.y; c++; } }
    return c >= 3 ? { x: sx / c, y: sy / c } : null;
  }));
  return out;
}

function measure(track: Track, ref: Pt[][], W: number, H: number) {
  const px = (a: Pt, b: Pt) => (a && b ? Math.hypot((a.x - b.x) * W, (a.y - b.y) * H) : NaN);
  const torsoPx = med(ref.map((r) => { const s = r[11] && r[12] ? { x: (r[11].x + r[12].x) / 2, y: (r[11].y + r[12].y) / 2 } : r[11] ?? r[12]; const h = r[23] && r[24] ? { x: (r[23].x + r[24].x) / 2, y: (r[23].y + r[24].y) / 2 } : r[23] ?? r[24]; return px(s ?? null, h ?? null); }));
  // still = the reference body centre moves less than 2 % of a torso per frame
  const still = ref.map((r, i) => { if (i === 0) return false; const c = (rr: Pt[]) => rr[23] && rr[24] ? { x: (rr[23].x + rr[24].x) / 2, y: (rr[23].y + rr[24].y) / 2 } : null; const d = px(c(r), c(ref[i - 1]!)); return Number.isFinite(d) && d < 0.02 * torsoPx; });
  // Label-agnostic error for left/right pairs: a drawing does not depend on which label a limb carries.
  const MATE: Record<number, number> = { 13: 14, 14: 13, 15: 16, 16: 15, 25: 26, 26: 25, 27: 28, 28: 27 };
  const pairErr = (o: Pt[], r: Pt[], j: number) => {
    const e = px(o[j] ?? null, r[j] ?? null), m = MATE[j];
    if (m === undefined) return e;
    const id = e + px(o[m] ?? null, r[m] ?? null), sw = px(o[j] ?? null, r[m] ?? null) + px(o[m] ?? null, r[j] ?? null);
    return Number.isFinite(sw) && sw < id ? px(o[j] ?? null, r[m] ?? null) : e;
  };
  const stepS: number[] = [], stepM: number[] = [], errS: number[] = [], errM: number[] = [];
  let spikes = 0, frames = 0;
  for (let i = 1; i < track.length; i++) {
    let spike = false;
    for (const j of JOINTS) {
      const s = px(track[i]!.pts[j] ?? null, track[i - 1]!.pts[j] ?? null);
      const e = pairErr(track[i]!.pts, ref[i]!, j);
      if (Number.isFinite(s)) (still[i] ? stepS : stepM).push(s);
      if (Number.isFinite(e)) (still[i] ? errS : errM).push(e);
      if (s > 0.25 * torsoPx) spike = true;
    }
    frames++; if (spike) spikes++;
  }
  // limb lengths (torso units): CV over the clip, and frame-to-frame relative change (stretching)
  const limb: Record<string, { cv: number; jump95: number }> = {};
  for (const [name, a, b] of LIMBS) {
    const L = track.map((f) => px(f.pts[a] ?? null, f.pts[b] ?? null) / torsoPx);
    const ok = L.filter(Number.isFinite);
    if (ok.length < 30) continue;
    const m = ok.reduce((s, x) => s + x, 0) / ok.length, sd = Math.sqrt(ok.reduce((s, x) => s + (x - m) ** 2, 0) / ok.length);
    const jumps: number[] = []; for (let i = 1; i < L.length; i++) if (Number.isFinite(L[i]!) && Number.isFinite(L[i - 1]!)) jumps.push(Math.abs(L[i]! - L[i - 1]!) / Math.max(1e-6, (L[i]! + L[i - 1]!) / 2));
    limb[name] = { cv: sd / m, jump95: q(jumps, 0.95) };
  }
  // lag while moving: shift (ms) of the output against the reference that minimises error, 0..200 ms
  let bestLag = 0, best = Infinity;
  for (let lag = 0; lag <= 200; lag += 10) {
    let s = 0, c = 0;
    for (let i = 1; i < track.length; i++) {
      if (still[i]) continue;
      const tt = track[i]!.t - lag; let k = i; while (k > 0 && track[k]!.t > tt) k--;
      for (const j of [15, 16, 25, 26, 27, 28]) { const e = pairErr(track[i]!.pts, ref[k]!, j); if (Number.isFinite(e)) { s += e; c++; } }
    }
    if (c && s / c < best) { best = s / c; bestLag = lag; }
  }
  // left/right leg swaps: frames where exchanging the knee+ankle labels brings the frame much closer to the previous one
  let swaps = 0;
  for (let i = 1; i < track.length; i++) {
    const a = track[i]!.pts, b = track[i - 1]!.pts;
    const pairs = [[25, 26], [27, 28]];
    let id = 0, sw = 0, ok = true;
    for (const [l, r] of pairs) { const d1 = px(a[l!] ?? null, b[l!] ?? null) + px(a[r!] ?? null, b[r!] ?? null); const d2 = px(a[l!] ?? null, b[r!] ?? null) + px(a[r!] ?? null, b[l!] ?? null); if (!Number.isFinite(d1) || !Number.isFinite(d2)) ok = false; id += d1; sw += d2; }
    if (ok && id > 0.3 * torsoPx && sw < 0.4 * id) swaps++;
  }
  return {
    torsoPx: +torsoPx.toFixed(0),
    stillStep: { med: +med(stepS).toFixed(2), p95: +q(stepS, 0.95).toFixed(1) },
    moveStep: { med: +med(stepM).toFixed(2), p95: +q(stepM, 0.95).toFixed(1) },
    stillErr: { med: +med(errS).toFixed(2), p95: +q(errS, 0.95).toFixed(1) },
    moveErr: { med: +med(errM).toFixed(2), p95: +q(errM, 0.95).toFixed(1) },
    spikePct: +((100 * spikes) / Math.max(1, frames)).toFixed(2),
    swaps,
    lagMs: bestLag,
    limbCvMed: +med(Object.values(limb).map((l) => l.cv)).toFixed(3),
    limbJump95Med: +med(Object.values(limb).map((l) => l.jump95)).toFixed(3),
    limb,
  };
}

const files = process.argv.slice(2).filter((a) => !a.startsWith("--") && !a.endsWith(".json") || a.endsWith(".gz"));
const jsonOut = process.argv.includes("--json") ? process.argv[process.argv.indexOf("--json") + 1] : null;
const all: Record<string, unknown> = {};
for (const file of files) {
  const { frames, W, H, name } = load(file);
  const tr = pipelines(frames);
  const ref = reference(tr.raw!);
  const res: Record<string, ReturnType<typeof measure>> = {};
  for (const k of Object.keys(tr)) res[k] = measure(tr[k]!, ref, W, H);
  all[name] = res;
  console.log(`\n${name}  (${tr.raw!.length} pose frames, ${W}x${H}, torso ${res.raw!.torsoPx} px)`);
  console.log("pipeline  still step med/p95 px | moving step med/p95 | still err med/p95 | moving err med/p95 | spikes % | swaps | lag ms | limb CV | limb jump p95");
  for (const [k, m] of Object.entries(res)) console.log(`${k.padEnd(9)} ${`${m.stillStep.med}/${m.stillStep.p95}`.padStart(12)} | ${`${m.moveStep.med}/${m.moveStep.p95}`.padStart(12)} | ${`${m.stillErr.med}/${m.stillErr.p95}`.padStart(12)} | ${`${m.moveErr.med}/${m.moveErr.p95}`.padStart(12)} | ${String(m.spikePct).padStart(6)} | ${String(m.swaps).padStart(4)} | ${String(m.lagMs).padStart(4)} | ${m.limbCvMed} | ${m.limbJump95Med}`);
}
if (jsonOut) writeFileSync(jsonOut, JSON.stringify(all, null, 1));

// Summary over all files: median of per-clip ratios against "shipped" (criteria G1-G7).
if (files.length > 1) {
  const names = Object.keys(all);
  const pipes = Object.keys(all[names[0]!] as object).filter((k) => k !== "shipped");
  const get = (m: ReturnType<typeof measure>) => ({
    G1_spikes: m.spikePct, G3_limbJump95: m.limbJump95Med, G4_moveErr95: m.moveErr.p95, G5_moveErrMed: m.moveErr.med,
    G6_stillErrMed: m.stillErr.med, G6_stillStepMed: m.stillStep.med, stillStep95: m.stillStep.p95, moveStep95: m.moveStep.p95, limbCV: m.limbCvMed,
  });
  console.log(`\nSUMMARY over ${names.length} clips: median per-clip ratio vs shipped (lower is better)`);
  for (const p of pipes) {
    const row: Record<string, number[]> = {};
    const lag: number[] = [], sw: number[] = [];
    for (const n of names) {
      const r = all[n] as Record<string, ReturnType<typeof measure>>;
      const a = get(r[p]!), b = get(r.shipped!);
      for (const k of Object.keys(a) as (keyof typeof a)[]) { if (b[k] > 0 && Number.isFinite(a[k])) (row[k] ??= []).push(a[k] / b[k]); }
      lag.push(r[p]!.lagMs - r.shipped!.lagMs);
      if (r.shipped!.swaps >= 3) sw.push(r[p]!.swaps / r.shipped!.swaps);
    }
    console.log(`${p.padEnd(12)} ` + Object.entries(row).map(([k, v]) => `${k} ${q(v, 0.5).toFixed(3)}`).join("  ") + `  G2_swaps ${sw.length ? q(sw, 0.5).toFixed(3) : "n/a"} (${sw.length} clips)  G7_lag +${q(lag, 0.5)}ms (p90 +${q(lag, 0.9)})`);
  }
}
