// University of Liverpool Rehabilitation Exercise Dataset (doi 10.17638/datacat.liverpool.ac.uk/2729, CC BY 4.0): 10 people, 22 exercises, laboratory MARKERS at joint centres.
// 1 or 3 repetitions a file (normal, fast, slow). There is no video, so the picture is re-made here from the side the exercise asks for: no lens effect, no hidden joints, no camera or
// pose-model error. That makes it a test of WHAT is measured and recognised, not of the camera. Only one head point exists: neck exercises cannot be tested. Heels and toes are drawn in.
// S01-S05 development, S06-S10 verification.
import { existsSync, readFileSync } from "node:fs";
import type { PoseFrame } from "../../../lib/motion-experimental/src/types.ts";
type V = { x: number; y: number; z: number };
export type Markers = Record<string, V>;
export const FPS = 250 / 8;
export function markers(dir: string, subject: string, name: string): Markers[] {
  const f = `${dir}/${subject}/marker/clean/${name}${subject}.amc`; if (!existsSync(f)) return [];
  const out: Markers[] = []; let cur: Markers | null = null, n = 0;
  for (const l of readFileSync(f, "utf8").split(/\r?\n/)) { const p = l.trim().split(/\s+/); if (p.length === 1 && /^\d+$/.test(p[0]!)) { cur = n++ % STEP === 0 ? {} : null; if (cur) out.push(cur); } else if (cur && p.length === 4) cur[p[0]!] = { x: +p[1]!, y: +p[2]!, z: +p[3]! }; }
  return out.filter((m) => Object.keys(m).length >= 18 && Object.values(m).every((v) => [v.x, v.y, v.z].every(Number.isFinite)));
}
/** Marker files hold 250 positions a second; every 8th is used. */
export const STEP = 8;
/** turnDeg: 0 = facing the camera, 90 = the person's left side towards the camera's right (side view). */
export function picture(ms: Markers[], turnDeg = 0): PoseFrame[] {
  if (!ms.length) return []; const r = (turnDeg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r), m0 = ms[0]!, cx = (m0.LHip!.x + m0.RHip!.x) / 2, cz = (m0.LHip!.z + m0.RHip!.z) / 2, H = 2.4, aspect = 0.75;
  const floor = Math.min(...ms.flatMap((m) => [m.LAnkle!.y, m.RAnkle!.y])) - 0.07;
  return ms.map((m, k) => {
    const P = (v: V): V => { const x = -(v.x - cx), y = -(v.y - floor), z = v.z - cz; return { x: x * c + z * s, y, z: z * c - x * s }; }, g = (n: string) => P(m[n]!), lh = g("LHip"), rh = g("RHip"), hd = g("Head"), nk = g("Neck");
    const ax = lh.x - rh.x, az = lh.z - rh.z, n = Math.hypot(ax, az) || 1, left = { x: ax / n, z: az / n }, fwd = { x: left.z, z: -left.x }, at = (p: V, f: number, l: number, y: number): V => ({ x: p.x + fwd.x * f + left.x * l, y: p.y + y, z: p.z + fwd.z * f + left.z * l });
    const w: V[] = Array.from({ length: 33 }, () => at(hd, 0.08, 0, 0.1)), set = (i: number, v: V) => { w[i] = v; };
    void nk; set(7, at(hd, 0, 0.075, 0.1)); set(8, at(hd, 0, -0.075, 0.1)); for (const i of [1, 2, 3]) set(i, at(hd, 0.07, 0.03, 0.07)); for (const i of [4, 5, 6]) set(i, at(hd, 0.07, -0.03, 0.07)); set(9, at(hd, 0.07, 0.02, 0.14)); set(10, at(hd, 0.07, -0.02, 0.14));
    (["L", "R"] as const).forEach((S, o) => { set(11 + o, g(`${S}Shoulder`)); set(13 + o, g(`${S}Elbow`)); set(15 + o, g(`${S}Wrist`)); for (const i of [17, 19, 21]) set(i + o, g(`${S}Palm`)); set(23 + o, g(`${S}Hip`)); set(25 + o, g(`${S}Knee`)); const a = g(`${S}Ankle`); set(27 + o, a); set(29 + o, at(a, -0.04, 0, 0.05)); set(31 + o, at(a, 0.15, 0, 0.06)); });
    const hx = (lh.x + rh.x) / 2, hy = (lh.y + rh.y) / 2, hz = (lh.z + rh.z) / 2;
    return { t: (k * 1000) / FPS, aspect, world: w.map((v) => ({ x: v.x - hx, y: v.y - hy, z: v.z - hz, visibility: 0.99 })), image: w.map((v) => ({ x: 0.5 + v.x / H / aspect, y: 0.9 + v.y / H, z: v.z / H / aspect, visibility: 0.99, presence: 0.99 })) } as unknown as PoseFrame;
  });
}
/** The recordings start moving at once; a patient first gets into position and holds still. Holds the exercise's own starting position for `ms`, then plays on from that picture. */
export function ready(ms: Markers[], position: string, hold = 4000): Markers[] {
  if (!ms.length) return ms; const early = ms.slice(0, Math.floor(ms.length * 0.45)), hip = (m: Markers) => (m.LHip!.y + m.RHip!.y) / 2, hands = (m: Markers) => m.LWrist!.y + m.RWrist!.y, top = Math.max(...early.map(hip)), low = early.reduce((a, m) => (hip(m) < hip(a) ? m : a));
  const sits = hip(low) < 0.75 * top, standing = early.slice(0, 130).filter((m) => hip(m) > 0.97 * top), at = position === "seated" && sits ? ms.indexOf(low) : ms.indexOf((standing.length ? standing : early).reduce((a, m) => (hands(m) < hands(a) - 0.005 ? m : a)));
  return [...Array.from({ length: Math.round((hold / 1000) * FPS) }, () => ms[at]!), ...ms.slice(at)];
}
