// UI-PRMD (University of Idaho, doi 10.5281/zenodo.23104965, public domain PDDL 1.0): 10 people, 10 exercises, 10 repetitions done properly and 10 done wrongly on purpose, laboratory markers.
// Question: does the engine tell a movement it recognises from one that was done well? No video, so this tests the rules, not the camera (SIMULATED picture from real movement).
//   node prmd.ts <folder with "Movements" and "Incorrect Movements">       Marker positions sit on the skin: joints are estimated as the middle of the limb, good to a few centimetres.
import { existsSync, readdirSync, readFileSync } from "node:fs"; import { getExercise } from "../../../lib/motion-experimental/src/exercises/index.ts"; import { count, prepare } from "./confusion.ts"; import { picture, ready, type Markers } from "./ulred.ts";
type V = { x: number; y: number; z: number };
const mix = (a: V, b: V, k = 0.5): V => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k });
/** 39 markers of the standard full-body set, 100 a second, millimetres, z up -> joint centres in metres, y up, 31.25 a second (what ulred.ts expects). */
export function read(file: string): Markers[] {
  const L = readFileSync(file, "latin1").split(/\r?\n/).filter((l) => l.trim()).map((l) => l.split(/[,\s]+/).filter(Boolean).map(Number)), out: Markers[] = [];
  const first = L.find((r) => r.length >= 117 && r.slice(0, 117).every(Number.isFinite)); if (!first) return [];
  const P = (r: number[], i: number) => ({ x: r[i * 3]!, y: r[i * 3 + 1]!, z: r[i * 3 + 2]! }), h0 = [23, 24].map((i) => P(first, i)), b0 = [25, 26].map((i) => P(first, i)), fx = h0[0]!.x + h0[1]!.x - b0[0]!.x - b0[1]!.x, fy = h0[0]!.y + h0[1]!.y - b0[0]!.y - b0[1]!.y, n = Math.hypot(fx, fy) || 1, f = { x: fx / n, y: fy / n };
  for (let k = 0; Math.round(k * 3.2) < L.length; k++) {
    const r = L[Math.round(k * 3.2)]!; if (r.length < 117 || !r.slice(0, 117).every(Number.isFinite)) continue;
    const g = (i: number): V => { const p = P(r, i); return { x: (-f.y * p.x + f.x * p.y) / 1000, y: p.z / 1000, z: (f.x * p.x + f.y * p.y) / 1000 }; }, in_ = (a: V, side: number, m: number): V => ({ ...a, x: a.x - side * m });
    const asisL = g(23), asisR = g(24), psis = mix(g(25), g(26)), asis = mix(asisL, asisR), hip = (s: V): V => { const c = mix(asis, psis, 0.35), w = mix(asis, s, 0.7); return { x: c.x + (w.x - asis.x), y: c.y - 0.08, z: c.z + (w.z - asis.z) }; };
    const m: Markers = { Head: mix(mix(g(0), g(1)), mix(g(2), g(3))), Neck: mix(g(4), g(6)), LHip: hip(asisL), RHip: hip(asisR), LShoulder: { ...g(9), y: g(9).y - 0.045 }, RShoulder: { ...g(16), y: g(16).y - 0.045 }, LElbow: g(11), RElbow: g(18), LWrist: mix(g(13), g(14)), RWrist: mix(g(20), g(21)), LPalm: g(15), RPalm: g(22), LKnee: in_(g(28), 1, 0.045), RKnee: in_(g(34), -1, 0.045), LAnkle: in_(g(30), 1, 0.035), RAnkle: in_(g(36), -1, 0.035) };
    out.push(m);
  }
  return out;
}
const TASKS: [string, string, string, number[]][] = [["m01", "deep squat", "squat", [0]], ["m03", "inline lunge", "forward-lunge", [0, 90, -90]], ["m05", "sit to stand", "sit-to-stand", [0]], ["m06", "standing straight leg raise", "hip-flexion", [0]], ["m07", "shoulder abduction", "shoulder-abduction", [0]], ["m08", "shoulder extension", "shoulder-extension", [90, -90]], ["m09", "shoulder rotation", "shoulder-external-rotation", [0]]];
if (process.argv[1]?.endsWith("prmd.ts")) {
  const root = process.argv[2]!;
  for (const [m, name, id, turns] of TASKS) { let d: ReturnType<typeof getExercise>; try { d = getExercise(id); } catch { d = undefined as never; } if (!d) { console.log(`${name}: no exercise called ${id}`); continue; }
    for (const [lab, sub, ext] of [["done properly", "Movements/Vicon/Positions", ""], ["done wrongly ", "Incorrect Movements/Vicon/Positions", "_inc"]] as const) { const T = { people: 0, rep: 0, full: 0, clean: 0 }, F: Record<string, number> = {}; if (!existsSync(`${root}/${sub}`)) { console.log("missing", sub); continue; }
      for (const f of readdirSync(`${root}/${sub}`).filter((x) => x.startsWith(m) && x.endsWith(`positions${ext}.txt`))) { const ms = read(`${root}/${sub}/${f}`); if (!ms.length) continue; T.people++; let best: { rep: number; full: number; clean: number; f: Record<string, number> } | null = null;
        for (const turn of turns) { const c = count(prepare(picture(ready(ms, d.setup?.position ?? "standing"), turn) as never), d, { rightMovement: true, exerciseIdentity: true }), full = c.full as unknown as { faults: string[] }[], g: Record<string, number> = {}; for (const r of full) for (const x of r.faults) g[x] = (g[x] ?? 0) + 1; const b = { rep: full.length + c.shallow.length, full: full.length, clean: full.filter((r) => !r.faults.length).length, f: g }; if (!best || b.rep > best.rep) best = b; }
        T.rep += best!.rep; T.full += best!.full; T.clean += best!.clean; for (const [k, v] of Object.entries(best!.f)) F[k] = (F[k] ?? 0) + v; }
      console.log(`${name} (${id}), ${lab}: ${T.people} people, about ${T.people * 10} repetitions | recognised ${T.rep} | full ${T.full} | full with no fault ${T.clean} | faults ${JSON.stringify(F)}`); } }
}
