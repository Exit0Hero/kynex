// UI-PRMD Kinect positions file -> kynex-diag-pf/1 (synthetic image + world), see MAPPING.md. Originals untouched.
//   npx tsx uiprmd.mts <positions.txt> <out.pf.json.gz> [front|side]
import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
export const PARENT = [-1, 0, 1, 2, 3, 4, 2, 6, 7, 8, 2, 10, 11, 12, 0, 14, 15, 16, 0, 18, 19, 20];
export const TO_MP: Record<number, number> = { 4: 0, 7: 11, 8: 13, 9: 15, 11: 12, 12: 14, 13: 16, 14: 23, 15: 25, 16: 27, 17: 31, 18: 24, 19: 26, 20: 28, 21: 32 };
export type V3 = [number, number, number];
/**
 * DEPRECATED for real UI-PRMD files (13 Dec): summing offsets WITHOUT rotation is only valid for the synthetic test.
 * Real Kinect "positions" are constant bone offsets in the parent's local frame; use fk() with the Angles file.
 */
export function absolute(row: number[]): V3[] {
  const out: V3[] = [];
  for (let j = 0; j < 22; j++) {
    const v: V3 = [row[3 * j]!, row[3 * j + 1]!, row[3 * j + 2]!];
    const p = PARENT[j]!;
    out.push(p < 0 ? v : [out[p]![0] + v[0], out[p]![1] + v[1], out[p]![2] + v[2]]);
  }
  return out.map(([x, y, z]) => [x / 1000, -y / 1000, z / 1000]);
}
/** Absolute joints -> packed frame (replay.ts unpackDiagFrame layout): t, aspect, 33 x (x,y,z,vis,presence), 33 x (x,y,z,vis). */
export function pack(t: number, J: V3[], view: "front" | "side", scale: { cx: number; cy: number; s: number }): number[] {
  const hip: V3 = [(J[14]![0] + J[18]![0]) / 2, (J[14]![1] + J[18]![1]) / 2, (J[14]![2] + J[18]![2]) / 2];
  const img: number[] = [], world: number[] = [];
  for (let k = 0; k < 33; k++) {
    const j = Number(Object.keys(TO_MP).find((q) => TO_MP[+q] === k) ?? -1);
    if (j < 0) { img.push(0, 0, 0, 0, 0); world.push(0, 0, 0, 0); continue; }
    const [x, y, z] = J[j]!;
    const h = view === "front" ? x : z; // horizontal axis in the picture
    img.push(scale.cx + (h - scale.cx0()) * scale.s, scale.cy + (y - scale.cy0()) * scale.s, 0, 0.99, 0.99);
    // Side view (13 Dec fix): the world skeleton must face sideways too, or the engine's 3D body-turn estimate sees a
    // front view (camera looks along world z): rotate 90 deg about the vertical, consistent with the image (h = z).
    if (view === "side") world.push(z - hip[2], y - hip[1], -(x - hip[0]), 0.99);
    else world.push(x - hip[0], y - hip[1], z - hip[2], 0.99);
  }
  return [Math.round(t), 1, ...img, ...world].map((v) => Math.round(v * 1e4) / 1e4);
}
type M3 = number[][];
const mm3 = (A: M3, B: M3) => A.map((r) => B[0]!.map((_, j) => r.reduce((s, x, k) => s + x * B[k]![j]!, 0)));
const mv3 = (A: M3, v: number[]) => A.map((r) => r.reduce((s, x, k) => s + x * v[k]!, 0));
const rx = (a: number): M3 => [[1, 0, 0], [0, Math.cos(a), -Math.sin(a)], [0, Math.sin(a), Math.cos(a)]];
const ry = (a: number): M3 => [[Math.cos(a), 0, Math.sin(a)], [0, 1, 0], [-Math.sin(a), 0, Math.cos(a)]];
const rz = (a: number): M3 => [[Math.cos(a), -Math.sin(a), 0], [Math.sin(a), Math.cos(a), 0], [0, 0, 1]];
/**
 * Forward kinematics (13 Dec): positions row = joint 0 absolute + bone offsets in the parent's local frame; angles row =
 * Euler angles in degrees, file order Y X Z, composed R = Ry*Rx*Rz, global R_j = R_parent*R_j, x_j = x_parent +
 * R_parent*offset_j. Convention SELECTED BY PLAUSIBILITY among 4 variants (head above feet in every frame; knees straight
 * 173-177 deg during standing shoulder abduction; deep-squat knee to 77 deg); the paper does not state it. Returns
 * file units (inferred cm) with y up.
 */
export function fk(pos: number[], ang: number[]): V3[] {
  const R: M3[] = [], X: V3[] = [];
  for (let j = 0; j < 22; j++) {
    const d = (k: number) => (ang[3 * j + k]! * Math.PI) / 180;
    const r = mm3(mm3(ry(d(0)), rx(d(1))), rz(d(2)));
    const off = [pos[3 * j]!, pos[3 * j + 1]!, pos[3 * j + 2]!];
    const p = PARENT[j]!;
    if (p < 0) { R[j] = r; X[j] = off as V3; continue; }
    R[j] = mm3(R[p]!, r);
    const w = mv3(R[p]!, off);
    X[j] = [X[p]![0] + w[0]!, X[p]![1] + w[1]!, X[p]![2] + w[2]!];
  }
  return X;
}
const parseRows = (text: string) => text.trim().split(/\r?\n/).map((l) => l.trim().split(/[\s,]+/).map(Number)).filter((r) => r.length >= 66 && r.every(Number.isFinite));
/** anglesText given: forward kinematics (real files). Without it: legacy offset summation (synthetic test only). */
export function convert(text: string, view: "front" | "side", hz = 30, anglesText?: string) {
  const rows = parseRows(text);
  const A = anglesText ? parseRows(anglesText) : null;
  // metres (file units inferred cm), y down, as absolute() returns
  const frames = A ? rows.map((r, i) => fk(r, A[i]!).map(([x, y, z]) => [x / 100, -y / 100, z / 100] as V3)) : rows.map(absolute);
  const ys = frames.flatMap((J) => J.map((p) => p[1])), hs = frames.flatMap((J) => J.map((p) => (view === "front" ? p[0] : p[2])));
  const [y0, y1] = [Math.min(...ys), Math.max(...ys)], [h0, h1] = [Math.min(...hs), Math.max(...hs)];
  const s = 0.7 / Math.max(1e-6, y1 - y0);
  const sc = { cx: 0.5, cy: 0.5, s, cx0: () => (h0 + h1) / 2, cy0: () => (y0 + y1) / 2 };
  return { format: "kynex-diag-pf/1", source: "ui-prmd (synthetic projection; not a camera observation)", fps: hz, frames: frames.map((J, i) => pack((i * 1000) / hz, J, view, sc as never)) };
}
if (process.argv[1]?.endsWith("uiprmd.mts") && process.argv[2]) {
  const [, , inp, out, view = "front"] = process.argv;
  writeFileSync(out!, gzipSync(JSON.stringify(convert(readFileSync(inp!, "utf8"), view as "front" | "side"))));
  console.log(`${out}: converted`);
}
