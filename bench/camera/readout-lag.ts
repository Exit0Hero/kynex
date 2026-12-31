// Direction review, 31 Dec 2026: how far the measured angle and the drawn joints trail the pose model's own output, on real
// recordings (RECORDED VIDEO). Diagnosis only: nothing in the app reads this. Clip names and numbers only in the output.
//   node bench/camera/readout-lag.ts <dir with *.pf.json.gz> <map.tsv>
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { DisplaySmoother, PoseSmoother } from "../../lib/motion-experimental/src/filters.ts";
import { getExercise } from "../../lib/motion-experimental/src/exercises/index.ts";
import { unpackDiagFrame } from "../../lib/motion-experimental/src/replay.ts";
import type { PoseFrame } from "../../lib/motion-experimental/src/types.ts";

type S = { t: number; v: number }[];
const pct = (xs: number[], q: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(q * xs.length))] ?? NaN;
const at = (s: S, t: number): number | null => { // linear, only between samples at most 200 ms apart
  let lo = 0, hi = s.length - 1; if (hi < 1 || t < s[0]!.t || t > s[hi]!.t) return null;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (s[m]!.t <= t) lo = m; else hi = m; }
  const a = s[lo]!, b = s[hi]!; return b.t - a.t > 200 ? null : a.v + ((b.v - a.v) * (t - a.t)) / (b.t - a.t);
};
/** The delay (ms) that makes the raw signal, shifted later, fit the filtered one best. */
function lag(raw: S, f: S): number {
  let best = Infinity, d = 0;
  for (let k = 0; k <= 400; k += 5) { let e = 0, n = 0; for (const p of f) { const r = at(raw, p.t - k); if (r !== null) { e += (p.v - r) ** 2; n++; } } if (n > 20 && e / n < best) { best = e / n; d = k; } }
  return d;
}
const [dir, mapPath] = process.argv.slice(2) as [string, string];
const map = new Map(readFileSync(mapPath, "utf8").split(/\r?\n/).filter((l) => l && !l.startsWith("#")).map((l) => l.split("\t") as [string, string]));
const FILTERS: Record<string, () => { apply(f: PoseFrame): PoseFrame }> = {
  "measurement filter (live today)": () => new PoseSmoother(),
  "light filter (candidate, beta 12)": () => new PoseSmoother({ minCutoff: 1.2, beta: 12 }),
  "no second filter": () => new PoseSmoother({ passThrough: true }),
};
const rows: { ex: string; name: string; lag: number; gap: number[]; still: number[]; fast: number }[] = []; const joints: { meas: number[]; draw: number[] } = { meas: [], draw: [] };
let clips = 0;
for (const file of readdirSync(dir).filter((x) => x.endsWith(".pf.json.gz")).sort()) {
  const id = file.replace(".pf.json.gz", ""), ex = map.get(id), def = ex ? getExercise(ex) : null; if (!def || def.metric.unit !== "deg") continue;
  const frames = (JSON.parse(gunzipSync(readFileSync(join(dir, file))).toString()) as { frames: number[][] }).frames.filter((a) => a.length > 1).map((a) => unpackDiagFrame(a));
  if (frames.length < 40) continue; clips++;
  const side = (["left", "right"] as const).map((s) => ({ s, v: def.required(s).reduce((a, i) => a + frames.reduce((b, f) => b + (f.image[i]?.visibility ?? 0), 0), 0) })).sort((a, b) => b.v - a.v)[0]!.s;
  const series = (apply: (f: PoseFrame) => PoseFrame): S => frames.flatMap((f) => { const v = def.metric.compute(apply(f), side, { baseline: null }); return v !== null && Number.isFinite(v) ? [{ t: f.t, v }] : []; });
  const raw = series((f) => f); if (raw.length < 40 || pct(raw.map((r) => r.v), 0.95) - pct(raw.map((r) => r.v), 0.05) < 20) { clips--; continue; }
  for (const [name, make] of Object.entries(FILTERS)) {
    const f = make(), out = series((x) => f.apply(x)), gap: number[] = [], still: number[] = []; let fast = 0;
    for (let i = 1; i < out.length - 1; i++) { const r = at(raw, out[i]!.t), a = at(raw, out[i]!.t - 150), b = at(raw, out[i]!.t + 150); if (r === null || a === null || b === null) continue;
      const sp = Math.abs(b - a) / 0.3; fast = Math.max(fast, sp); if (sp > 40) gap.push(Math.abs(out[i]!.v - r)); if (sp < 5) still.push(Math.abs(out[i + 1]!.v - out[i]!.v)); }
    rows.push({ ex: ex!, name, lag: lag(raw, out), gap, still, fast });
  }
  // The joints: measurement filter and drawing filter, picture height as the unit, the joint that moves most.
  const pos = (fs: PoseFrame[], i: number, k: "x" | "y"): S => fs.map((f) => ({ t: f.t, v: f.image[i]![k] }));
  let bestR = 0, bi = 0, bk: "x" | "y" = "y"; for (const i of def.required(side)) for (const k of ["x", "y"] as const) { const v = pos(frames, i, k).map((p) => p.v), r = pct(v, 0.95) - pct(v, 0.05); if (r > bestR) { bestR = r; bi = i; bk = k; } }
  const m = new PoseSmoother(), d = new DisplaySmoother();
  joints.meas.push(lag(pos(frames, bi, bk), pos(frames.map((f) => m.apply(f)), bi, bk))); joints.draw.push(lag(pos(frames, bi, bk), pos(frames.map((f) => d.apply(f)), bi, bk)));
}
console.log(`# Readout lag on real recordings (${clips} clips whose main angle moves 20 deg or more; delay is what the filter adds, not camera or model time)\n`);
console.log("| Angle | Exercise | Clips | Delay, middle ms | Trails while moving, middle / 95th / worst deg | Frame-to-frame change while still, middle deg |\n|---|---|---|---|---|---|");
for (const name of Object.keys(FILTERS)) for (const ex of ["all", ...new Set(rows.map((r) => r.ex))]) { const q = rows.filter((r) => r.name === name && (ex === "all" || r.ex === ex)), g = q.flatMap((r) => r.gap), s = q.flatMap((r) => r.still);
  if (name !== "measurement filter (live today)" && ex !== "all") continue;
  console.log(`| ${name} | ${ex} | ${q.length} | ${pct(q.map((r) => r.lag), 0.5)} | ${pct(g, 0.5).toFixed(1)} / ${pct(g, 0.95).toFixed(1)} / ${Math.max(...g).toFixed(1)} | ${pct(s, 0.5).toFixed(2)} |`); }
console.log(`\nFastest-moving joint in the picture, middle delay: measurement filter ${pct(joints.meas, 0.5)} ms, drawing filter ${pct(joints.draw, 0.5)} ms.`);
