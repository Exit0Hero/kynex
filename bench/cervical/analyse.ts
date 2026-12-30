// DEVELOPMENT ONLY. Known-angle check of the face model, and replay of recordings through the engine.
//   node bench/cervical/analyse.ts <out dir of face-run.mjs>
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { CervicalEngine, cervicalConfig, headFromFaceMatrix, inverse, mul, toAngles, type CervicalMovement } from "../../lib/motion-experimental/src/cervical/index.ts";
import { PoseSmoother } from "../../lib/motion-experimental/src/filters.ts";
import type { PoseFrame } from "../../lib/motion-experimental/src/types.ts";

const dir = process.argv[2]!;
const load = (f: string) => JSON.parse(readFileSync(join(dir, f), "utf8"));
const stat = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return `n ${s.length}, mean ${(s.reduce((a, b) => a + b, 0) / s.length).toFixed(2)}, 95th ${s[Math.ceil(s.length * 0.95) - 1]!.toFixed(2)}, worst ${s.at(-1)!.toFixed(2)}`; };

console.log("== C6 known roll of real pictures (turning the picture clockwise leans the head to the patient's left)");
const all: number[] = [], cross: number[] = [], mirrorYaw: number[] = [], bySize: Record<number, number[]> = {};
let shown = 0, found = 0;
for (const f of readdirSync(dir).filter((x) => x.startsWith("rolled-"))) {
  const r = load(f) as { a: number; mirror: boolean; m: number[] | null }[];
  const at = (a: number, mirror: boolean) => { const x = r.find((y) => y.a === a && y.mirror === mirror)?.m; return x ? headFromFaceMatrix(x) : null; };
  const errs: string[] = [];
  for (const mirror of [false, true]) {
    const zero = at(0, mirror);
    for (const a of [-30, -20, -10, 10, 20, 30]) {
      if (!zero) continue;
      shown++;
      const q = at(a, mirror);
      if (!q) continue;
      found++;
      const d = toAngles(mul(q, inverse(zero)));
      all.push(Math.abs(d.roll - a)); (bySize[Math.abs(a)] ??= []).push(Math.abs(d.roll - a)); cross.push(Math.abs(d.yaw), Math.abs(d.pitch));
      errs.push(`${a}:${d.roll.toFixed(1)}`);
    }
  }
  const p = at(0, false), m = at(0, true);
  if (p && m) mirrorYaw.push(Math.abs(toAngles(p).yaw + toAngles(m).yaw), Math.abs(toAngles(p).roll + toAngles(m).roll), Math.abs(toAngles(p).pitch - toAngles(m).pitch));
  if (errs.length) console.log(f.slice(7, -5).padEnd(10), errs.join("  "));
}
console.log("roll error:", stat(all), "| found", found, "of", shown);
for (const [k, v] of Object.entries(bySize)) console.log(`  at ${k}:`, stat(v));
console.log("leak into turn and nod:", stat(cross));
console.log("same face mirrored, disagreement:", stat(mirrorYaw));

console.log("\n== ear line (pose model) against head roll (face model), both against the picture, head turned under 15 degrees");
{
  const bins: Record<number, { ears: number[]; eyes: number[]; ids: Set<string> }> = {};
  for (const f of readdirSync(dir).filter((x) => x.startsWith("clips-"))) for (const x of load(f) as { a: number; i: number[][] | null; m: number[] | null }[]) {
    const q = x.m && headFromFaceMatrix(x.m);
    if (!q || !x.i) continue;
    const h = toAngles(q), line = (l: number, r: number) => (Math.atan2(x.i![l]![1]! - x.i![r]![1]!, (x.i![l]![0]! - x.i![r]![0]!) * x.a) * 180) / Math.PI;
    if (Math.abs(h.yaw) > 15) continue;
    const s = Math.sign(h.roll) || 1, b = (bins[Math.floor(Math.abs(h.roll) / 10) * 10] ??= { ears: [], eyes: [], ids: new Set() });
    b.ears.push(line(7, 8) * s - Math.abs(h.roll)); b.eyes.push(line(2, 5) * s - Math.abs(h.roll)); b.ids.add(f.slice(6, -5));
  }
  const mean = (v: number[]) => (v.reduce((a, b) => a + b, 0) / v.length).toFixed(1).padStart(6);
  for (const [k, v] of Object.entries(bins)) console.log(`  face ${k}-${Number(k) + 10}: ears ${mean(v.ears)}, eyes ${mean(v.eyes)} degrees off on average (n ${v.ears.length}, clips ${[...v.ids].join(" ")})`);
}
console.log("\n== recordings (no reference angles: plausibility only)");
const pt = (v: number[]) => ({ x: v[0]!, y: v[1]!, z: v[2]!, visibility: v[3]! });
const jitter: Record<string, number[]> = {};
for (const f of readdirSync(dir).filter((x) => x.startsWith("clips-"))) {
  const r = load(f) as { t: number; a: number; i: number[][] | null; w: number[][] | null; m: number[] | null }[];
  const id = f.slice(6, -5), faces = r.filter((x) => x.m).length / r.length;
  for (const move of (id.startsWith("lat") ? ["lateral-flexion"] : ["rotation", "lateral-flexion"]) as CervicalMovement[]) for (const face of [true, false]) {
    if (move === "rotation" && !face) continue;
    const e = new CervicalEngine(cervicalConfig(move)), sm = new PoseSmoother(), recent: number[] = [];
    let best = Infinity;
    for (const x of r) {
      const raw: PoseFrame | null = x.i && x.w ? { t: x.t, aspect: x.a, image: x.i.map(pt), world: x.w.map(pt) } : null;
      const l = e.update(raw ? sm.apply(raw) : null, face ? { head: x.m ? headFromFaceMatrix(x.m) : null } : {}, x.t);
      if (l.phase === "calibration-invalid") e.recalibrate();
      if (l.angle === null) recent.length = 0; else recent.push(l.angle);
      if (recent.length >= 12) { const w = recent.slice(-12), m = w.reduce((a, b) => a + b, 0) / 12; best = Math.min(best, Math.sqrt(w.reduce((a, b) => a + (b - m) ** 2, 0) / 12)); }
    }
    const k = `${move} ${face ? "face" : "flat"}`;
    if (best < Infinity) (jitter[k] ??= []).push(best);
    console.log(id.padEnd(6), k.padEnd(21), `face ${Math.round(faces * 100)}%`.padEnd(10), e.repetitions.map((q) => `${q.direction[0]}${q.romDegrees ?? "-"}(${q.confidence.level.slice(0, 3)})`).join(" ") || `none; ${e.snapshot().phase} ${e.snapshot().problem ?? ""}`);
  }
}
console.log("\n== C2 steadiest second of each recording, standard deviation in degrees");
for (const [k, v] of Object.entries(jitter)) console.log(k.padEnd(22), stat(v));
