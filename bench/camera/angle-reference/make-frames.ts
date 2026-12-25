/**
 * Joint-angle accuracy check, step 1 of 3 (26 Dec 2026, owner: "validate the actual accuracy of joint-angle measurements
 * against independent reference measurements"). Picks frames from recordings and writes them, with the pose model's
 * angles, to a folder OUTSIDE the repository (the recordings are private).
 *
 *   node bench/camera/angle-reference/make-frames.ts <out dir> <cache dir> <video list.tsv> [id ...]
 *
 * Frames: every lunge bottom (front and back knee angle) and every shoulder-flexion top (shoulder angle: hip, shoulder,
 * wrist). Step 2: a person marks the same three joints on each frame by hand in `annotate.html` (the reference, made
 * without seeing the model's points). Step 3: `compare.ts` reports the agreement. The model's numbers are written to
 * `manifest.json` only, which the annotation page never reads.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { execFileSync } from "node:child_process";
import { unpackDiagFrame } from "../../../lib/motion-experimental/src/replay.ts";
import type { PoseFrame } from "../../../lib/motion-experimental/src/types.ts";

type F = PoseFrame | null;
const VIS = 0.5;
const seen = (f: F, ...js: number[]) => !!f && js.every((j) => (f.image[j]?.visibility ?? 0) >= VIS);
const P = (f: PoseFrame, j: number) => ({ x: f.image[j]!.x * f.aspect, y: f.image[j]!.y });
export const ang2 = (a: { x: number; y: number }, b: { x: number; y: number }, c: { x: number; y: number }) => {
  const u = { x: a.x - b.x, y: a.y - b.y }, v = { x: c.x - b.x, y: c.y - b.y };
  return (Math.acos(Math.max(-1, Math.min(1, (u.x * v.x + u.y * v.y) / (Math.hypot(u.x, u.y) * Math.hypot(v.x, v.y))))) * 180) / Math.PI;
};
const ang3 = (a: { x: number; y: number; z: number }, b: typeof a, c: typeof a) => {
  const u = [a.x - b.x, a.y - b.y, a.z - b.z], v = [c.x - b.x, c.y - b.y, c.z - b.z];
  return (Math.acos(Math.max(-1, Math.min(1, (u[0]! * v[0]! + u[1]! * v[1]! + u[2]! * v[2]!) / (Math.hypot(...u) * Math.hypot(...v))))) * 180) / Math.PI;
};
const LS = 11, RS = 12, LW = 15, RW = 16, LH = 23, RH = 24, LK = 25, RK = 26, LA = 27, RA = 28, NOSE = 0;
const facing = (f: PoseFrame) => Math.sign(P(f, NOSE).x - (P(f, LS).x + P(f, RS).x) / 2) || 1;

/** A task: what the annotator marks and how the model's angle is read from the same three joints. */
export interface Item {
  file: string; clip: string; frame: number; t: number; task: "front-knee" | "back-knee" | "shoulder";
  prompt: string; joints: [number, number, number]; model2d: number; model3d: number;
}

function localMinima(v: number[], below: number, w: number, gap: number, sign = 1): number[] {
  const out: number[] = [];
  for (let i = w; i < v.length - w; i++) {
    const x = sign * v[i]!;
    if (!(x < sign * below)) continue;
    let ok = true;
    for (let o = -w; o <= w && ok; o++) if (o && sign * v[i + o]! < x) ok = false;
    if (!ok) continue;
    if (out.length && i - out.at(-1)! < gap) { if (x < sign * v[out.at(-1)!]!) out[out.length - 1] = i; continue; }
    out.push(i);
  }
  return out;
}

const [out, cacheDir, listFile, ...idArgs] = process.argv.slice(2);
if (!out || !cacheDir || !listFile) throw new Error("usage: make-frames.ts <out dir> <cache dir> <video list.tsv> [id ...]");
const videos = Object.fromEntries(readFileSync(listFile, "utf8").split(/\r?\n/).filter((l) => l && !l.startsWith("#")).map((l) => l.split("\t") as [string, string]));
const ids = idArgs.length ? idArgs : Object.keys(videos);
mkdirSync(`${out}/frames`, { recursive: true });
const items: Item[] = [];
for (const id of ids) {
  const cf = `${cacheDir}/${id}.pf.json.gz`;
  if (!existsSync(cf) || !videos[id]) continue;
  const d = JSON.parse(gunzipSync(readFileSync(cf)).toString());
  const fps = d.fps ?? 15;
  const fr: F[] = d.frames.map((a: number[]) => (a.length > 1 ? unpackDiagFrame(a) : null));
  const w = Math.round(0.4 * fps), gap = Math.round(1.2 * fps);
  const add = (i: number, task: Item["task"], joints: [number, number, number], prompt: string) => {
    const f = fr[i]!;
    const file = `${id}_f${String(i).padStart(4, "0")}_${task}.jpg`;
    if (!existsSync(`${out}/frames/${file}`)) execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-ss", (f.t / 1000).toFixed(3), "-i", videos[id]!, "-frames:v", "1", "-q:v", "2", `${out}/frames/${file}`]);
    items.push({ file, clip: id, frame: i, t: f.t, task, prompt, joints, model2d: Math.round(ang2(P(f, joints[0]), P(f, joints[1]), P(f, joints[2])) * 10) / 10, model3d: Math.round(ang3(f.world[joints[0]]!, f.world[joints[1]]!, f.world[joints[2]]!) * 10) / 10 });
  };
  if (/lunge|own-ex-(1|9)$/.test(id)) {
    const knee = fr.map((f) => {
      const v: number[] = [];
      if (seen(f, LH, LK, LA)) v.push(ang2(P(f!, LH), P(f!, LK), P(f!, LA)));
      if (seen(f, RH, RK, RA)) v.push(ang2(P(f!, RH), P(f!, RK), P(f!, RA)));
      return v.length ? Math.min(...v) : NaN;
    });
    for (const i of localMinima(knee, 120, w, gap)) {
      const f = fr[i]!;
      if (!seen(f, LH, RH, LK, RK, LA, RA, NOSE, LS, RS)) continue;
      const lFront = P(f, LA).x * facing(f) > P(f, RA).x * facing(f);
      add(i, "front-knee", lFront ? [LH, LK, LA] : [RH, RK, RA], "FRONT leg: click the hip, then the knee, then the ankle");
      add(i, "back-knee", lFront ? [RH, RK, RA] : [LH, LK, LA], "BACK leg: click the hip, then the knee, then the ankle");
    }
  }
  if (/shoulder-flexion|own-ex-4$/.test(id)) {
    // Shoulder angle at the top of each raise: hip, shoulder, wrist on the arm that is raised higher.
    const raise = fr.map((f) => {
      const v: number[] = [];
      if (seen(f, LH, LS, LW)) v.push(ang2(P(f!, LH), P(f!, LS), P(f!, LW)));
      if (seen(f, RH, RS, RW)) v.push(ang2(P(f!, RH), P(f!, RS), P(f!, RW)));
      return v.length ? Math.max(...v) : NaN;
    });
    for (const i of localMinima(raise, 70, w, gap, -1)) {
      const f = fr[i]!;
      const l = seen(f, LH, LS, LW) ? ang2(P(f, LH), P(f, LS), P(f, LW)) : -1, r = seen(f, RH, RS, RW) ? ang2(P(f, RH), P(f, RS), P(f, RW)) : -1;
      add(i, "shoulder", l >= r ? [LH, LS, LW] : [RH, RS, RW], "RAISED arm: click the hip, then the shoulder, then the wrist (same side)");
    }
  }
}
writeFileSync(`${out}/manifest.json`, JSON.stringify(items, null, 1));
// The annotation page gets the file names and prompts only: never the model's numbers or points.
// MAX=<n>: an evenly spread sample per task for the marker (the manifest keeps every frame), in a mixed order.
const max = Number(process.env.MAX ?? 0);
const pick = (task: Item["task"], n: number) => { const a = items.filter((x) => x.task === task); return n <= 0 || a.length <= n ? a : Array.from({ length: n }, (_, k) => a[Math.floor((k * a.length) / n)]!); };
const sample = max ? [...pick("front-knee", Math.round(max * 0.35)), ...pick("back-knee", Math.round(max * 0.35)), ...pick("shoulder", max - 2 * Math.round(max * 0.35))] : items;
const mixed = sample.map((x, k) => ({ x, k: (k * 7919) % 104729 })).sort((a, b) => a.k - b.k).map((a) => a.x);
writeFileSync(`${out}/frames/tasks.json`, JSON.stringify(mixed.map(({ file, prompt }) => ({ file, prompt }))));
console.log(`${items.length} frames (${items.filter((x) => x.task !== "shoulder").length} knee, ${items.filter((x) => x.task === "shoulder").length} shoulder) -> ${out}`);
