// Analyses bench/out/models/*.json (dev-only model benchmark). Agreement is measured against
//   (a) Google's own expected outputs shipped with tfjs-models (pose_1.json: MoveNet Lightning on pose_1.mp4, Google's
//       test tolerance 60 px; pose_squats.full.json: BlazePose Full on pose_squats.mp4), and
//   (b) MediaPipe Full (the Kynex primary) on the same frames.
// These are MODEL OUTPUTS, not human ground truth: they show implementation correctness, agreement and stability,
// not accuracy. Units: torso lengths (shoulder-midpoint to hip-midpoint of the reference) unless stated.
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, "..", "out", "models");
const dev = join(here, "..", "..", "artifacts", "web", "public", "zz-devdata");
const COCO = ["nose", "left_eye", "right_eye", "left_ear", "right_ear", "left_shoulder", "right_shoulder", "left_elbow", "right_elbow", "left_wrist", "right_wrist", "left_hip", "right_hip", "left_knee", "right_knee", "left_ankle", "right_ankle"];
const C2M = [0, 2, 5, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
const BODY = [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]; // COCO indices: shoulders..ankles
const load = (f) => (existsSync(join(outDir, f)) ? JSON.parse(readFileSync(join(outDir, f), "utf8")) : null);
// Any result -> per frame 17 COCO points [x,y,score] in pixels.
const toCoco = (r) => r.frames.map((f) => (f.pts ? (f.pts.length === 33 ? C2M.map((i) => f.pts[i]) : f.pts) : null));
const ref = {
  pose1: JSON.parse(readFileSync(join(dev, "pose_1.json"), "utf8")).map((o) => COCO.map((n) => [o[n].x, o[n].y, 1])),
  squats: JSON.parse(readFileSync(join(dev, "pose_squats.full.json"), "utf8")).map((f) => C2M.map((i) => [f[i][0], f[i][1], 1])),
};
const torso = (p) => Math.hypot((p[5][0] + p[6][0] - p[11][0] - p[12][0]) / 2, (p[5][1] + p[6][1] - p[11][1] - p[12][1]) / 2);
const q = (v, p) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))] : NaN; };
function agree(a, b) { // a vs reference b
  const d = [], px = [];
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (!a[i] || !b[i]) continue;
    const t = torso(b[i]);
    for (const k of BODY) { const e = Math.hypot(a[i][k][0] - b[i][k][0], a[i][k][1] - b[i][k][1]); if (!Number.isFinite(e)) continue; d.push(e / t); px.push(e); }
  }
  return { n: d.length, med: q(d, 0.5), p95: q(d, 0.95), gross: d.filter((x) => x > 0.25).length / (d.length || 1), pxMax: Math.max(...px), pxP95: q(px, 0.95) };
}
function jitter(a) { // 2nd difference of body joints, torso lengths (lower = steadier; includes real motion)
  const v = [];
  for (let i = 2; i < a.length; i++) {
    if (!a[i] || !a[i - 1] || !a[i - 2]) continue;
    const t = torso(a[i]);
    for (const k of BODY) if ([a[i], a[i - 1], a[i - 2]].every((p) => Number.isFinite(p[k][0]))) v.push(Math.hypot(a[i][k][0] - 2 * a[i - 1][k][0] + a[i - 2][k][0], a[i][k][1] - 2 * a[i - 1][k][1] + a[i - 2][k][1]) / t);
  }
  return q(v, 0.5);
}
const rows = [];
const files = ["bp-full-%s-tfjs", "bp-heavy-%s-tfjs", "mp-lite-%s-CPU", "mp-full-%s-CPU", "movenet-lightning-%s-wasm", "movenet-thunder-%s-wasm", "movenet-lightning-%s-webgl", "movenet-lightning-%s-wasm-roi", "movenet-thunder-%s-wasm-roi"];
for (const set of ["squats", "pose1"]) {
  const mpFull = load(`mp-full-${set}-CPU.json`);
  for (const f of files) {
    const r = load(f.replace("%s", set) + ".json");
    if (!r) continue;
    const a = toCoco(r);
    const g = agree(a, ref[set]), m = mpFull ? agree(a, toCoco(mpFull)) : null;
    const t = r.frames.map((x) => x.inferMs).filter(Number.isFinite);
    const detected = a.filter(Boolean).length / a.length;
    const lowScore = a.filter(Boolean).flatMap((p) => BODY.map((k) => p[k][2] ?? 0)).filter((s) => !(s >= 0.5)).length / (a.filter(Boolean).length * BODY.length || 1);
    rows.push(`| ${set} | ${r.model.startsWith("bp-") ? `BlazePose ${r.model.slice(3)} (TF.js conversion)` : r.model}${f.endsWith("-roi") ? " (person crop)" : ""} | ${r.backend} | ${(detected * 100).toFixed(0)}% | ${(lowScore * 100).toFixed(1)}% | ${g.med.toFixed(3)} / ${g.p95.toFixed(3)} (${g.pxP95.toFixed(0)} px p95, max ${g.pxMax.toFixed(0)}) | ${(g.gross * 100).toFixed(1)}% | ${m ? `${m.med.toFixed(3)} / ${m.p95.toFixed(3)}` : "–"} | ${jitter(a).toFixed(3)} | ${q(t, 0.5).toFixed(1)} / ${q(t, 0.95).toFixed(1)} | ${r.loadMs.toFixed(0)} | ${Number.isFinite(r.rssMB) ? (r.rssMB - r.rssBeforeMB).toFixed(0) : "–"} |`);
  }
}
const md = [
  "# Pose models on identical development frames (dev-only, headless Chrome, sandbox CPU)", "",
  "Reference for 'vs Google ref': squats = BlazePose Full expected output (tfjs-models); pose1 = MoveNet Lightning expected output (Google's test tolerance 60 px).",
  "Body joints only (shoulders, elbows, wrists, hips, knees, ankles). Distances in torso lengths of the reference.", "",
  "| set | model | backend | person found | body joints score<0.5 | vs Google ref med / p95 | >0.25 torso | vs MediaPipe Full med / p95 | jitter med | infer med / p95 ms | load ms | memory added MB |",
  "|---|---|---|---|---|---|---|---|---|---|---|---|", ...rows,
].join("\n");
writeFileSync(join(outDir, "summary.md"), md + "\n");
console.log(md);
