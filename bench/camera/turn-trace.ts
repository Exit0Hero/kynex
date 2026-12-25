// DEVELOPMENT ONLY: per-clip distribution of the body-turn estimate used by the tracker's view gate (hips, falling back
// to shoulders), alongside the shoulder-only turn, from world landmarks. Diagnoses view-gate flicker.
// usage: node bench/camera/turn-trace.ts <clip.pf.json.gz>... [--trace]
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { unpackDiagFrame } from "../../lib/motion-experimental/src/replay.ts";
import { bodyTurn } from "../../lib/motion-experimental/src/geometry.ts";
import type { PoseFrame } from "../../lib/motion-experimental/src/types.ts";
const files = process.argv.slice(2).filter((a) => !a.startsWith("--")), trace = process.argv.includes("--trace");
const RAD = 180 / Math.PI;
const pairTurn = (f: PoseFrame, a: number, b: number) => {
  const pa = f.world[a], pb = f.world[b];
  if (!pa || !pb || (f.image[a]?.visibility ?? 0) < 0.5 || (f.image[b]?.visibility ?? 0) < 0.5) return null;
  return Math.atan2(Math.abs(pa.z - pb.z), Math.abs(pa.x - pb.x)) * RAD;
};
const q = (v: number[], p: number) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))]!.toFixed(0) : "-"; };
for (const file of files) {
  const j = JSON.parse(gunzipSync(readFileSync(file)).toString()) as { frames: number[][] };
  const gate: number[] = [], sh: number[] = [];
  j.frames.forEach((a, k) => {
    if (a.length <= 1) return;
    const f = unpackDiagFrame(a), g = bodyTurn(f), s = pairTurn(f, 11, 12);
    if (g !== null) gate.push(g); if (s !== null) sh.push(s);
    if (trace && k % 3 === 0) console.log(`${(f.t / 1000).toFixed(1)}s gate ${g?.toFixed(0) ?? "-"} hips ${pairTurn(f, 23, 24)?.toFixed(0) ?? "-"} shoulders ${s?.toFixed(0) ?? "-"}`);
  });
  console.log(`${file.split(/[\\/]/).pop()!.replace(".pf.json.gz", "").padEnd(26)} gate p10/50/90 ${q(gate, .1)}/${q(gate, .5)}/${q(gate, .9)}  shoulders ${q(sh, .1)}/${q(sh, .5)}/${q(sh, .9)}  frames ${gate.length}`);
}
