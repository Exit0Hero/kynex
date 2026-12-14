// UI-PRMD Kinect positions file -> kynex-diag-pf/1 (synthetic image + world), see MAPPING.md. Originals untouched.
//   npx tsx uiprmd.mts <positions.txt> <out.pf.json.gz> [front|side]
import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
export const PARENT = [-1, 0, 1, 2, 3, 4, 2, 6, 7, 8, 2, 10, 11, 12, 0, 14, 15, 16, 0, 18, 19, 20];
export const TO_MP: Record<number, number> = { 4: 0, 7: 11, 8: 13, 9: 15, 11: 12, 12: 14, 13: 16, 14: 23, 15: 25, 16: 27, 17: 31, 18: 24, 19: 26, 20: 28, 21: 32 };
export type V3 = [number, number, number];
/** One file row (66 numbers: 22 joints x xyz, mm; joint 0 absolute, others relative to parent) -> absolute metres, y down. */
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
    world.push(x - hip[0], y - hip[1], z - hip[2], 0.99);
  }
  return [Math.round(t), 1, ...img, ...world].map((v) => Math.round(v * 1e4) / 1e4);
}
export function convert(text: string, view: "front" | "side", hz = 30) {
  const rows = text.trim().split(/\r?\n/).map((l) => l.split(",").map(Number)).filter((r) => r.length >= 66 && r.every(Number.isFinite));
  const frames = rows.map(absolute);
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
