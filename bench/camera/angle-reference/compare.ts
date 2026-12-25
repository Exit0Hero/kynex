/**
 * Joint-angle accuracy check, step 3 of 3: the pose model's angle against a person's hand marks on the same frames.
 *
 *   node bench/camera/angle-reference/compare.ts <manifest.json> <kynex-angle-marks.json> [more marks files ...]
 *
 * Reference angle = the angle at the middle mark (pixels, so x and y are on the same scale). Reports, per task, the
 * model's bias (mean of model - reference), the mean absolute error and the 95 % limits of agreement (bias +- 1.96 SD,
 * Bland-Altman), for the 2D picture angle the app uses and for the model's 3D angle. With two or more marks files the
 * markers' own disagreement is reported too: the model cannot be shown better than the reference's own spread.
 * Evidence tier: RECORDED VIDEO against human marks. Not a clinical instrument; a goniometer reading by a physio is the
 * clinical reference.
 */
import { readFileSync } from "node:fs";
import type { Item } from "./make-frames.ts";

type Mark = { points?: { x: number; y: number }[]; w?: number; h?: number; skipped?: boolean };
const angle = (m: Mark) => {
  if (!m.points || m.points.length !== 3 || !m.w || !m.h) return NaN;
  const [a, b, c] = m.points.map((p) => ({ x: p.x * m.w!, y: p.y * m.h! })) as [{ x: number; y: number }, { x: number; y: number }, { x: number; y: number }];
  const u = { x: a.x - b.x, y: a.y - b.y }, v = { x: c.x - b.x, y: c.y - b.y };
  return (Math.acos(Math.max(-1, Math.min(1, (u.x * v.x + u.y * v.y) / (Math.hypot(u.x, u.y) * Math.hypot(v.x, v.y))))) * 180) / Math.PI;
};
const stats = (d: number[]) => {
  const n = d.length, mean = d.reduce((s, x) => s + x, 0) / n;
  const sd = Math.sqrt(d.reduce((s, x) => s + (x - mean) ** 2, 0) / Math.max(1, n - 1));
  return { n, bias: mean, mae: d.reduce((s, x) => s + Math.abs(x), 0) / n, lo: mean - 1.96 * sd, hi: mean + 1.96 * sd };
};
const f1 = (x: number) => (Number.isFinite(x) ? x.toFixed(1) : "–");

const [manifestFile, ...markFiles] = process.argv.slice(2);
if (!manifestFile || !markFiles.length) throw new Error("usage: compare.ts <manifest.json> <marks.json> [...]");
const items: Item[] = JSON.parse(readFileSync(manifestFile, "utf8"));
const markers: Record<string, Mark>[] = markFiles.map((f) => JSON.parse(readFileSync(f, "utf8")).marks);
console.log(`Frames: ${items.length}; markers: ${markers.length}`);
console.log("| task | frames marked | 2D bias | 2D mean abs error | 2D 95 % limits | 3D bias | 3D mean abs error | 3D 95 % limits |");
console.log("|---|---|---|---|---|---|---|---|");
for (const task of ["front-knee", "back-knee", "shoulder"] as const) {
  const d2: number[] = [], d3: number[] = [];
  for (const it of items.filter((x) => x.task === task)) {
    const refs = markers.map((m) => angle(m[it.file] ?? {})).filter(Number.isFinite);
    if (!refs.length) continue;
    const ref = refs.reduce((s, x) => s + x, 0) / refs.length;
    d2.push(it.model2d - ref);
    d3.push(it.model3d - ref);
  }
  if (!d2.length) continue;
  const a = stats(d2), b = stats(d3);
  console.log(`| ${task} | ${a.n} | ${f1(a.bias)} | ${f1(a.mae)} | ${f1(a.lo)} to ${f1(a.hi)} | ${f1(b.bias)} | ${f1(b.mae)} | ${f1(b.lo)} to ${f1(b.hi)} |`);
}
if (markers.length >= 2) {
  const dd: number[] = [];
  for (const it of items) {
    const r = markers.map((m) => angle(m[it.file] ?? {}));
    if (r.length >= 2 && Number.isFinite(r[0]!) && Number.isFinite(r[1]!)) dd.push(r[0]! - r[1]!);
  }
  if (dd.length) { const s = stats(dd); console.log(`\nMarker 1 vs marker 2 (the reference's own spread): ${s.n} frames, mean abs ${f1(s.mae)} deg, 95 % limits ${f1(s.lo)} to ${f1(s.hi)}`); }
}
