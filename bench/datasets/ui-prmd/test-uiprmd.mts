// Synthetic UI-PRMD-format check: 5 deep squats (Kinect layout, relative mm, y up) -> converter -> engine replay.
import { writeFileSync } from "node:fs"; import { gzipSync } from "node:zlib"; import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { PARENT, absolute, convert } from "./uiprmd.mts";
const frames: string[] = [];
for (let i = 0; i < 30 * 16; i++) {
  const t = i / 30, ph = t < 2 ? 0 : Math.max(0, Math.sin(((t - 2) / 2.8) * Math.PI)) ** 1 * (t < 2 + 5 * 2.8 ? 1 : 0);
  const k = ph * 1.6; // knee bend (rad)
  const thigh = 450, shin = 430, hipY = 950 - thigh * (1 - Math.cos(k)) - 0; // hips drop as knees bend
  const A: [number, number, number][] = [];
  const set = (j: number, x: number, y: number, z: number) => { A[j] = [x, y, z]; };
  set(0, 0, hipY, 2500); set(1, 0, hipY + 150, 2500); set(2, 0, hipY + 350, 2500); set(3, 0, hipY + 480, 2500); set(4, 0, hipY + 580, 2500); set(5, 0, hipY + 680, 2500);
  for (const [s, c, ua, fa, h] of [[1, 6, 7, 8, 9], [-1, 10, 11, 12, 13]]) { set(c!, s! * 80, hipY + 420, 2500); set(ua!, s! * 180, hipY + 420, 2500); set(fa!, s! * 190, hipY + 140, 2400); set(h!, s! * 190, hipY - 100, 2300); }
  for (const [s, ul, ll, f, to] of [[1, 14, 15, 16, 17], [-1, 18, 19, 20, 21]]) { set(ul!, s! * 100, hipY, 2500); set(ll!, s! * 110, hipY - thigh * Math.cos(k), 2500 - thigh * Math.sin(k)); set(f!, s! * 110, 80, 2500 - 0); set(to!, s! * 110, 30, 2350); }
  const rel = A.map((p, j) => (PARENT[j]! < 0 ? p : [p[0] - A[PARENT[j]!]![0], p[1] - A[PARENT[j]!]![1], p[2] - A[PARENT[j]!]![2]]));
  frames.push(rel.flat().join(","));
}
const txt = frames.join("\n");
// round trip: absolute() restores the absolute positions (y flipped, metres)
const back = absolute(frames[0]!.split(",").map(Number));
assert.ok(Math.abs(back[16]![1] - -0.08) < 1e-9, "left foot height restored");
const pf = convert(txt, "front");
writeFileSync("D:/dev/tmp/uiprmd-synth.pf.json.gz", gzipSync(JSON.stringify(pf)));
const out = execFileSync(process.execPath, ["D:/dev/kynex-wt/integrated/node_modules/.pnpm/tsx@4.23.15/node_modules/tsx/dist/cli.mjs", "D:/dev/kynex-datasets/tools/replay.mts", "D:/dev/kynex-wt/integrated/lib/motion-experimental/src", "D:/dev/tmp/uiprmd-synth.pf.json.gz", "squat"], { encoding: "utf8" });
console.log(out.trim());
