// Calf-raise measurement consistency (27 Dec 2026): the same kind of raise read in different recordings. For each counted
// raise: the engine's cm reading, and the pieces it is made of, plus scale-free measures (ankle rise as a share of the
// shin length and of the foot length in the picture), so a difference can be traced to scaling (the model's torso length
// vs the picture torso), camera set-up (how large and where the person is in the picture) or the movement itself.
//   node bench/camera/audit/calf-consistency.ts diag <diag.json.gz> <run>      (phone sessions; raises from rep-analysis)
//   node bench/camera/audit/calf-consistency.ts video <poses.pf.json.gz> <moves.jsonl> <clip>
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { unpackDiagFrame } from "../../../lib/motion-experimental/src/replay.ts";
import { img, torso2, torso3, nearSide, wld } from "../../../lib/motion-experimental/src/geometry.ts";
import { LM } from "../../../lib/motion-experimental/src/landmarks.ts";
import type { PoseFrame } from "../../../lib/motion-experimental/src/types.ts";

const [mode, a, b, c] = process.argv.slice(2) as [string, string, string, string?];
let frames: { t: number; f: PoseFrame }[] = [], reps: { start: number; end: number; cm: number | null }[] = [];
if (mode === "diag") {
  const d = JSON.parse(gunzipSync(readFileSync(a)).toString());
  const r = d.runs.filter((x: { frames: unknown[] }) => x.frames.length)[Number(b)];
  frames = r.frames.filter((x: { pf?: unknown }) => x.pf).map((x: { start: number; pf: number[] }) => ({ t: x.start, f: unpackDiagFrame(x.pf) }));
  reps = r.events.filter((e: { kind: string; value: { classification?: string } }) => e.kind === "rep-analysis" && e.value.classification?.startsWith("completed"))
    .map((e: { value: { start: number; end: number; depth: number } }) => ({ start: e.value.start, end: e.value.end, cm: e.value.depth * 3.5 }));
} else {
  const j = JSON.parse(gunzipSync(readFileSync(a)).toString()) as { fps: number; frames: number[][] };
  frames = j.frames.map((x, i) => ({ t: (i / j.fps) * 1000, f: unpackDiagFrame(x) }));
  reps = readFileSync(b, "utf8").trim().split("\n").map((l) => JSON.parse(l)).filter((m) => m.clip === c && String(m.outcome).startsWith("completed"))
    .map((m) => ({ start: m.start * 1000, end: m.end * 1000, cm: m.peak }));
}
const side = nearSide(frames[Math.floor(frames.length / 2)]!.f);
const A = LM[`${side}Ankle`], K = LM[`${side}Knee`], H = LM[`${side}Heel`], T = LM[`${side}FootIndex`];
const med = (xs: number[]) => { const s = xs.filter(Number.isFinite).sort((p, q) => p - q); return s[s.length >> 1] ?? NaN; };
const ys = frames.map((x) => img(x.f, A).y).sort((p, q) => p - q), floorY = ys[Math.floor(ys.length * 0.95)]!;
const stand = frames.filter((x) => Math.abs(img(x.f, A).y - floorY) < 0.004);
const shank = med(stand.map((x) => Math.hypot(img(x.f, K).x - img(x.f, A).x, img(x.f, K).y - img(x.f, A).y)));
const foot = med(stand.map((x) => Math.hypot(img(x.f, H).x - img(x.f, T).x, img(x.f, H).y - img(x.f, T).y)));
const t2 = med(stand.map((x) => torso2(x.f))), t3 = med(stand.map((x) => torso3(x.f)));
const vis = (i: number) => med(stand.map((x) => x.f.image[i]?.visibility ?? 0));
const aspect = stand[0]!.f.aspect;
console.log(`set-up: picture torso ${(t2 * 100).toFixed(1)} % of picture height-units, model torso ${(t3 * 100).toFixed(0)} cm -> ${(t3 / t2 * 100).toFixed(0)} cm per unit; shin ${(shank * 100).toFixed(1)}, foot ${(foot * 100).toFixed(1)} units; feet at ${(floorY * 100).toFixed(0)} % down the picture; aspect ${aspect?.toFixed(2)}; visibility ankle ${vis(A).toFixed(2)} heel ${vis(H).toFixed(2)} toe ${vis(T).toFixed(2)}`);
const rows = reps.map((rp) => {
  const inR = frames.filter((x) => x.t >= rp.start && x.t <= rp.end);
  const pk = inR.reduce((p, q) => (img(q.f, A).y < img(p.f, A).y ? q : p));
  // Standing level just before this raise (the person may have moved between raises): the lowest steady ankle level in
  // the 1.5 s before it starts; scale, shin and foot measured on the same frames.
  const pre = frames.filter((x) => x.t >= rp.start - 1500 && x.t < rp.start);
  const preY = pre.map((x) => img(x.f, A).y).sort((p, q) => p - q);
  const base = preY.length ? preY[Math.floor(preY.length * 0.8)]! : floorY;
  const st = pre.filter((x) => Math.abs(img(x.f, A).y - base) < 0.004);
  const sh = med(st.map((x) => Math.hypot(img(x.f, K).x - img(x.f, A).x, img(x.f, K).y - img(x.f, A).y))) || shank;
  const fo = med(st.map((x) => Math.hypot(img(x.f, H).x - img(x.f, T).x, img(x.f, H).y - img(x.f, T).y))) || foot;
  const sc = med(st.map((x) => torso3(x.f) / torso2(x.f))) || t3 / t2;
  const rise = base - img(pk.f, A).y;
  // Geometric calibration candidates (offline only): the picture rise scaled by the shin instead of the torso.
  //   shin3: the model's 3D knee-to-ankle length on the same standing frames.
  //   fixed: one shin length for this person (median of shin3 over every recording, given as SHIN_CM).
  const s3 = med(st.map((x) => { const k = wld(x.f, K), a = wld(x.f, A); return Math.hypot(k.x - a.x, k.y - a.y, k.z - a.z); }));
  const fixed = Number(process.env.SHIN_CM ?? NaN);
  return { cm: rp.cm, std: rise * sc * 100, shin: (rise / sh) * 100, foot: (rise / fo) * 100, s3cm: (rise / sh) * s3 * 100, fix: (rise / sh) * fixed, s3: s3 * 100 };
});
const fmt = (k: "cm" | "std" | "shin" | "foot" | "s3cm" | "fix" | "s3") => { const v = rows.map((r) => r[k] ?? NaN).filter(Number.isFinite); return `${med(v).toFixed(1)} (${Math.min(...v).toFixed(1)}-${Math.max(...v).toFixed(1)})`; };
console.log(`counted raises ${rows.length}: engine cm ${fmt("cm")} | rise at standing scale cm ${fmt("std")} | rise as % of shin ${fmt("shin")} | rise as % of foot length ${fmt("foot")} | model 3D shin cm ${fmt("s3")} | cm scaled by 3D shin ${fmt("s3cm")} | cm scaled by one fixed shin ${fmt("fix")}`);
