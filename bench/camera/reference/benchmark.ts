// Angle accuracy against the laboratory.  node benchmark.ts <ref-comfi> <reads folder> <people,..> [fix]      reads: <person>-<task>-<cam>.json from read-pose.mjs
// model error = ours(camera points) - ours(laboratory centres); formula error = ours(laboratory centres) - laboratory angle. One JSON line per recording and side with V=1.
import { existsSync, readFileSync } from "node:fs"; import { unpackDiagFrame } from "../../../lib/motion-experimental/src/replay.ts"; import { ANGLES } from "./angles.ts"; import { lab } from "./comfi.ts";
import { PoseSmoother } from "../../../lib/motion-experimental/src/filters.ts"; import { PoseIntegrity } from "../../../artifacts/web/src/lib/pose-integrity.ts"; import type { PoseFrame } from "../../../lib/motion-experimental/src/types.ts";
import { ElbowDepth } from "../../../lib/motion-experimental/src/elbow-depth.ts";
const [dir, reads, who, ...opt] = process.argv.slice(2), fix = opt.includes("fix"), smooth = opt.includes("smooth"), only = process.env.ONLY?.split(",");
const q = (x: number[], p: number) => { const s = [...x].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]!; }, avg = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length;
type Row = { a: string; person: string; cam: number; side: string; face: number; model: number[]; formula: number[]; truth: number[]; est: number[]; lag: number }; const rows: Row[] = [];
for (const person of who!.split(",")) for (const task of ["Upper", "Squatting", "SitToStand", "Lower"]) for (const cam of [0, 2, 4, 6]) {
  const f = `${reads}/${person}-${task}-${cam}.json`; if (!existsSync(f)) continue; const L = lab(dir!, person, task, cam); if (!L) continue;
  const R = JSON.parse(readFileSync(f, "utf8")) as { t: number; pf: number[] | null }[]; let P: (PoseFrame | null)[] = R.map((r) => (r.pf ? unpackDiagFrame(r.pf) : null));
  if (smooth) { const bad = new PoseIntegrity(), sm = new PoseSmoother({ keepUnsmoothed: true }); P = P.map((p) => (p ? (sm.apply(bad.apply(p as never) as never) as PoseFrame) : null)); }
  if (fix) { const x = new ElbowDepth(); P = P.map((p) => (p ? x.apply(p) : null)); }
  // The video runs 25 to 100 ms behind the laboratory rows. The shift is found from picture heights, never from an angle.
  const clock = [15, 16, 23, 24, 25, 26].map((j) => { let b = { l: 0, e: Infinity }; for (let l = -8; l <= 4; l++) { const d = P.flatMap((p, i) => { const g = L.frames[Math.round(R[i]!.t / 25) + l]; return p && g ? [p.image[j]!.y - g.image[j]!.y] : []; }), m = avg(d), e = avg(d.map((v) => (v - m) ** 2)); if (e < b.e) b = { l, e }; } return b.l; }), shift = q(task === "Upper" ? clock.slice(0, 2) : clock.slice(2), 0.5);
  for (const [a, A] of Object.entries(ANGLES)) { if (!A.tasks.includes(task) || (only && !only.some((o) => a.startsWith(o)))) continue;
    for (const side of ["left", "right"] as const) { const truthAll = L.frames.map((g) => A.ours(g, side)), est = P.map((p) => (p ? A.ours(p, side) : NaN)), at = (i: number) => Math.round(R[i]!.t / 25) + shift;
      const r: Row = { a, person, cam, side, face: 0, model: [], formula: [], truth: [], est: [], lag: shift }, face: number[] = [];
      est.forEach((x, i) => { const k = at(i), y = truthAll[k]; if (!Number.isFinite(x) || y === undefined || !Number.isFinite(y)) return; r.est.push(x); r.truth.push(y); r.model.push(x - y); face.push(L.facing[k]!); if (A.lab) { const z = L.angles[k]?.[A.lab(side)]; if (z !== undefined && Number.isFinite(z)) r.formula.push(y - z * 57.2958); } });
      if (r.est.length > 50) { r.face = q(face, 0.5); rows.push(r); } } }
}
const stat = (d: number[]) => `${avg(d.map(Math.abs)).toFixed(1)} | ${Math.sqrt(avg(d.map((x) => x * x))).toFixed(1)} | ${avg(d) >= 0 ? "+" : ""}${avg(d).toFixed(1)} | ${q(d.map(Math.abs), 0.95).toFixed(0)}`;
const rom = (r: Row) => q(r.est, 0.98) - q(r.est, 0.02) - (q(r.truth, 0.98) - q(r.truth, 0.02)), peak = (r: Row) => { const h = q(r.truth, 0.9), d = r.model.filter((_, i) => r.truth[i]! >= h); return avg(d); };
console.log("angle | recordings, people | MODEL: mean abs | rms | bias | 95% | range error | top-of-movement error | spread of bias between recordings (sd) || FORMULA: mean abs | rms | bias | 95%");
const sd = (x: number[]) => { const m = avg(x); return Math.sqrt(avg(x.map((v) => (v - m) ** 2))); };
for (const a of Object.keys(ANGLES)) { const g = rows.filter((r) => r.a === a); if (!g.length) continue; const m = g.flatMap((r) => r.model), fo = g.flatMap((r) => r.formula);
  console.log(`${a} | ${g.length}, ${new Set(g.map((r) => r.person)).size} | ${stat(m)} | ${avg(g.map(rom)).toFixed(0)} | ${avg(g.map(peak)).toFixed(0)} | ${sd(g.map((r) => avg(r.model))).toFixed(1)} || ${fo.length ? stat(fo) : "-"}`);
  for (const c of [0, 2, 4, 6]) { const h = g.filter((r) => r.cam === c); if (h.length) console.log(`    camera ${c}, person turned ${q(h.map((r) => r.face), 0.5).toFixed(0)} | ${h.length} | ${stat(h.flatMap((r) => r.model))} | ${avg(h.map(rom)).toFixed(0)} | ${avg(h.map(peak)).toFixed(0)}`); }
  if (process.env.PEOPLE) for (const p of new Set(g.map((r) => r.person))) console.log(`    person ${p} | ${stat(g.filter((r) => r.person === p).flatMap((r) => r.model))}`);
  if (a === "elbow bend") for (const [lo, hi] of [[0, 30], [30, 60], [60, 90], [90, 120], [120, 180]] as const) { const d = g.flatMap((r) => r.model.filter((_, i) => r.truth[i]! >= lo && r.truth[i]! < hi)); if (d.length) console.log(`    true bend ${lo}-${hi} | n ${d.length} | ${stat(d)}`); } }
console.log("video behind laboratory, pictures of 25 ms:", JSON.stringify(rows.reduce((o: Record<string, number>, r) => { o[r.lag] = (o[r.lag] ?? 0) + 1; return o; }, {})));
