// Skeleton stability on recorded video, kept separate from counting accuracy and from latency.
// For each clip: the drawn skeleton (DisplaySmoother, as the patient overlay) against the raw MediaPipe landmarks.
//   jitter  - median |second difference| of 12 body points per frame, in torso lengths (frame-to-frame shake)
//   spikes  - share of frames with a 1-2 frame out-and-back excursion > 0.25 torso lengths at a limb joint
//   lag     - time shift (ms) that best aligns the drawn points with the raw points while they move (smoothing delay)
// Usage: node bench/camera/skeleton-stability.ts <pfDir> <map.tsv> <out.md> [coherent]
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { join } from "node:path";
import { unpackDiagFrame } from "../../lib/motion-experimental/src/replay.ts";
import { DisplaySmoother as BaselineSmoother } from "../../lib/motion-experimental/src/filters.ts";
import { limitDisplayTrail } from "../../artifacts/web/src/lib/display-trailing.ts";
import { PoseIntegrity } from "../../artifacts/web/src/lib/pose-integrity.ts";
import type { PoseFrame } from "../../lib/motion-experimental/src/types.ts";

import { DisplaySmoother as CoherentSmoother } from "./display-geometry-candidate.ts";
import { DisplaySmoother as ScaleSmoother } from "./display-scale-candidate.ts";
import { DisplaySmoother as NoiseSmoother } from "./display-noise-candidate.ts";
const [dir, mapPath, outPath, variant] = process.argv.slice(2);
if (variant && !["coherent", "scale", "noise"].includes(variant)) throw new Error("Unknown display prototype: " + variant);
const DisplaySmoother = variant === "coherent" ? CoherentSmoother : variant === "scale" ? ScaleSmoother : variant === "noise" ? NoiseSmoother : BaselineSmoother;
let noiseWidened = 0, noiseUpdates = 0;
const map = new Map(readFileSync(mapPath!, "utf8").trim().split("\n").filter((l) => !l.startsWith("#")).map((l) => l.split("\t")).map((c) => [c[0]!, c]));
const PTS = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
const LIMB: [number, number][] = [[13, 11], [15, 13], [14, 12], [16, 14], [25, 23], [27, 25], [26, 24], [28, 26]];
type XY = ({ x: number; y: number } | null)[];

function torso(f: PoseFrame): number {
  const a = f.image, ax = f.aspect || 1;
  const sx = ((a[11]!.x + a[12]!.x) / 2) * ax, sy = (a[11]!.y + a[12]!.y) / 2, hx = ((a[23]!.x + a[24]!.x) / 2) * ax, hy = (a[23]!.y + a[24]!.y) / 2;
  return Math.hypot(sx - hx, sy - hy);
}
const pts = (f: PoseFrame, min = 0.5): XY => f.image.map((p) => (p && (p.visibility ?? 1) >= min && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1 ? { x: p.x * (f.aspect || 1), y: p.y } : null));
const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[s.length >> 1]! : NaN; };

function jitter(seq: XY[], scale: number[]): number {
  const v: number[] = [];
  for (let t = 2; t < seq.length; t++) for (const i of PTS) {
    const a = seq[t - 2]![i], b = seq[t - 1]![i], c = seq[t]![i];
    if (a && b && c) v.push(Math.hypot(c.x - 2 * b.x + a.x, c.y - 2 * b.y + a.y) / scale[t]!);
  }
  return median(v);
}
function spikes(seq: XY[], scale: number[]): number {
  let n = 0, s = 0;
  const rel = (q: XY, c: number, p: number) => (q[c] && q[p] ? { x: q[c]!.x - q[p]!.x, y: q[c]!.y - q[p]!.y } : null);
  for (let t = 1; t + 2 < seq.length; t++) {
    if (!seq[t - 1]?.length || !seq[t]?.length || !seq[t + 1]?.length || !seq[t + 2]?.length) continue;
    n++;
    let hit = false;
    for (const [c, p] of LIMB) {
      const a = rel(seq[t - 1]!, c, p), b = rel(seq[t]!, c, p);
      if (!a || !b || Math.hypot(b.x - a.x, b.y - a.y) / scale[t]! <= 0.25) continue;
      for (const k of [1, 2]) { const e = rel(seq[t + k]!, c, p); if (e && Math.hypot(e.x - a.x, e.y - a.y) / scale[t]! < 0.12) hit = true; }
    }
    if (hit) s++;
  }
  return n ? s / n : NaN;
}
function lag(raw: XY[], disp: XY[], ts: number[], scale: number[]): number | null {
  // Only frames where the point moves > 0.02 torso per frame (still frames say nothing about delay).
  let best: number | null = null, bestErr = Infinity;
  for (let sh = 0; sh <= 6; sh++) {
    let err = 0, n = 0;
    for (let t = sh + 1; t < raw.length; t++) for (const i of PTS) {
      if (raw.slice(t - sh - 1, t + 1).some((frame) => frame.length === 0)) continue;
      const r = raw[t - sh]?.[i], r1 = raw[t - sh - 1]?.[i], d = disp[t]?.[i];
      if (!r || !r1 || !d || Math.hypot(r.x - r1.x, r.y - r1.y) / scale[t]! < 0.02) continue;
      err += Math.hypot(d.x - r.x, d.y - r.y) / scale[t]!; n++;
    }
    if (n > 30 && err / n < bestErr) { bestErr = err / n; best = sh; }
  }
  if (best === null) return null;
  const dt = median(ts.slice(1).map((t, k) => t - ts[k]!).filter((dt) => Number.isFinite(dt) && dt > 0 && dt < 500));
  return best * dt;
}
// Sub-frame smoothing delay: the fractional shift (0-4 frames, step 0.05) of the raw track, linearly interpolated
// between frames, that best matches the drawn track while the point moves. Reported in ms at the clip frame rate.
function lagFine(raw: XY[], disp: XY[], ts: number[], scale: number[]): number | null {
  let best: number | null = null, bestErr = Infinity;
  for (let s100 = 0; s100 <= 400; s100 += 5) {
    const sh = s100 / 100, k = Math.floor(sh), w = sh - k;
    let err = 0, n = 0;
    for (let t = k + 2; t < raw.length; t++) for (const i of PTS) {
      const a = raw[t - k]?.[i], b = raw[t - k - 1]?.[i], c = raw[t - k - 2]?.[i], d = disp[t]?.[i];
      if (!a || !b || !c || !d || Math.hypot(a.x - b.x, a.y - b.y) / scale[t]! < 0.02) continue;
      const r = { x: a.x + w * (b.x - a.x), y: a.y + w * (b.y - a.y) };
      err += Math.hypot(d.x - r.x, d.y - r.y) / scale[t]!; n++;
    }
    if (n > 30 && err / n < bestErr) { bestErr = err / n; best = sh; }
  }
  if (best === null) return null;
  const dt = median(ts.slice(1).map((t, k) => t - ts[k]!).filter((dt) => Number.isFinite(dt) && dt > 0 && dt < 500));
  return Math.round(best * dt);
}
// Limb-length stability: per segment, coefficient of variation of its drawn length (torso units) over frames where
// both ends are drawn; median over the 8 limb segments. Real foreshortening also varies length, so compare drawn
// against raw on the same clip, not against zero.
function boneCv(seq: XY[], scale: number[]): number {
  const cvs: number[] = [];
  for (const [c, p] of LIMB) {
    const v: number[] = [];
    for (let t = 0; t < seq.length; t++) { const a = seq[t]?.[c], b = seq[t]?.[p]; if (a && b) v.push(Math.hypot(a.x - b.x, a.y - b.y) / scale[t]!); }
    if (v.length < 30) continue;
    const m = v.reduce((s, x) => s + x, 0) / v.length;
    cvs.push(Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / v.length) / m);
  }
  return median(cvs);
}

const rows: string[] = [];
let candidateFrames = 0, candidateActive = 0, candidateMax = 0;
const all = { jr: [] as number[], jd: [] as number[], sr: [] as number[], sd: [] as number[], lag: [] as number[], lagFine: [] as number[], br: [] as number[], bd: [] as number[] };
const perClip: Record<string, unknown>[] = [];
for (const file of readdirSync(dir!).filter((f) => f.endsWith(".pf.json.gz")).sort()) {
  const id = file.replace(".pf.json.gz", ""); const m = map.get(id); if (!m || m[1] === "-") continue;
  const j = JSON.parse(gunzipSync(readFileSync(join(dir!, file))).toString()) as { frames: number[][] };
  const ds = new DisplaySmoother(), pi = new PoseIntegrity();
  const raw: XY[] = [], disp: XY[] = [], scale: number[] = [], ts: number[] = [];
  for (const a of j.frames) {
    if (a.length <= 1) {
      ds.reset();
      raw.push([]); disp.push([]); scale.push(NaN); ts.push(a[0] ?? NaN);
      continue;
    }
    const native = unpackDiagFrame(a);
    const f = pi.apply(native);
    const previousT = ts.at(-1);
    if (previousT !== undefined && (f.t <= previousT || f.t - previousT >= 500)) {
      ds.reset();
      raw.push([]); disp.push([]); scale.push(NaN); ts.push(NaN);
    }
    const tr = torso(f);
    if (!(tr > 0.02)) {
      ds.reset();
      raw.push([]); disp.push([]); scale.push(NaN); ts.push(f.t);
      continue;
    }
    // Compare like with like: a drawn point counts only where the raw point (visibility >= 0.5) is also counted, so
    // low-visibility points that only the overlay draws (0.3-0.5) cannot inflate the drawn jitter, spikes or lengths.
    const r = pts(f), d = pts(limitDisplayTrail(ds.apply(f), f, native), 0.3);
    raw.push(r); disp.push(d.map((q, i) => (r[i] ? q : null))); scale.push(tr); ts.push(f.t);
    if (ds instanceof CoherentSmoother) {
      candidateFrames++;
      if (ds.blendWeight > 0.01) candidateActive++;
      candidateMax = Math.max(candidateMax, ds.blendWeight);
    }
  }
  if (ds instanceof NoiseSmoother) { noiseWidened += ds.widened; noiseUpdates += ds.updates; }
  if (raw.filter((frame) => frame.length > 0).length < 30) continue;
  const jr = jitter(raw, scale), jd = jitter(disp, scale), sr = spikes(raw, scale), sd = spikes(disp, scale), lg = lag(raw, disp, ts, scale);
  const lf = lagFine(raw, disp, ts, scale), br = boneCv(raw, scale), bd = boneCv(disp, scale);
  const torsoMed = median(scale.filter(Number.isFinite));
  all.jr.push(jr); all.jd.push(jd); all.sr.push(sr); all.sd.push(sd); if (lg !== null) all.lag.push(lg);
  if (lf !== null) all.lagFine.push(lf); if (Number.isFinite(br) && Number.isFinite(bd)) { all.br.push(br); all.bd.push(bd); }
  perClip.push({ id, exercise: m[1], split: m[2], frames: raw.filter((frame) => frame.length > 0).length, torso: torsoMed, jitterRaw: jr, jitterDrawn: jd, spikeRaw: sr, spikeDrawn: sd, lagMs: lg, lagFineMs: lf, boneCvRaw: br, boneCvDrawn: bd });
  rows.push(`| ${id} | ${m[1]} | ${m[3] ?? ""} | ${raw.filter((frame) => frame.length > 0).length} | ${jr.toFixed(4)} | ${jd.toFixed(4)} | ${(100 * sr).toFixed(1)} | ${(100 * sd).toFixed(1)} | ${lg ?? "–"} | ${lf ?? "–"} | ${br.toFixed(3)} | ${bd.toFixed(3)} |`);
}
const md = [
  "# Skeleton stability (recorded video)", "",
  `Raw = selected single-pose MediaPipe image landmarks after PoseIntegrity; drawn = ${variant === "coherent" ? "offline coherent-translation candidate (NOT active in the app)" : variant === "scale" ? "offline body-scale candidate (NOT active in the app)" : variant === "noise" ? "offline per-joint noise-band candidate (NOT active in the app)" : "current DisplaySmoother"}. The same distal display limit applies to every variant. Missing frames break metric windows. This is not a full camera replay (no multi-person selection or optional verification). Torso-length units. Separate from counting accuracy and capture-to-render latency.`, "",
  `Clips ${rows.length}. Median jitter raw ${median(all.jr).toFixed(4)} -> drawn ${median(all.jd).toFixed(4)}; frames with a limb spike raw ${(100 * median(all.sr)).toFixed(1)}% -> drawn ${(100 * median(all.sd)).toFixed(1)}% (median per clip); smoothing delay while moving: median ${median(all.lag)} ms (whole frames), ${median(all.lagFine)} ms (sub-frame); limb-length CV raw ${median(all.br).toFixed(3)} -> drawn ${median(all.bd).toFixed(3)}.`, "",
  ...(variant === "noise" ? [`Noise band wider than the shipped 0.007 on ${(100 * noiseWidened / Math.max(1, noiseUpdates)).toFixed(1)}% of ${noiseUpdates} axis updates.`, ""] : []),
  ...(variant === "coherent" ? [`Candidate blend > 1% on ${candidateActive}/${candidateFrames} observations; maximum blend ${(100 * candidateMax).toFixed(2)}%.`, ""] : []),
  "| clip | exercise | kind | frames | jitter raw | jitter drawn | spike frames raw % | drawn % | drawn delay ms | sub-frame delay ms | limb CV raw | limb CV drawn |", "|---|---|---|---|---|---|---|---|---|---|---|---|", ...rows,
];
writeFileSync(outPath!, md.join("\n") + "\n");
writeFileSync(outPath!.replace(/\.md$/, "") + ".json", JSON.stringify(perClip, null, 1));
console.log(md[4]);
