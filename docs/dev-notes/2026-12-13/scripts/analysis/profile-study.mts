// Within-person stability of world-coordinate body dimensions (distance-invariant) across phone recordings.
import { readFileSync, readdirSync } from "node:fs";
const X = "D:/dev/kynex-wt/reacq/lib/motion-experimental/src"; const { unpackDiagFrame } = await import(`file:///${X}/replay.ts`);
const q = (v: number[], p: number) => { const s = [...v].sort((a, b) => a - b); return s[Math.floor(p * (s.length - 1))]!; };
const d3 = (a: any, b: any) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const mid = (a: any, b: any) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 });
const all: Record<string, number[]> = { shoulderW: [], torso: [], hipW: [] }; const meds: Record<string, number[]> = { shoulderW: [], torso: [], hipW: [] };
const winR: Record<string, number[]> = { shoulderW: [], torso: [], hipW: [] };
for (const dir of ["phone-2026-12-12-retest", "phone-2026-12-12-physical"]) {
  const D = `D:/dev/kynex-fixtures/${dir}/`;
  for (const f of readdirSync(D).filter((f) => f.startsWith("session-"))) {
    const P = JSON.parse(readFileSync(D + f, "utf8")).run.frames.filter((x: any) => x.pf).map((x: any) => unpackDiagFrame(x.pf));
    const m: Record<string, number[]> = { shoulderW: [], torso: [], hipW: [] };
    for (const p of P) { const w = p.world; if ([11, 12, 23, 24].some((i) => w[i].visibility < 0.5)) continue;
      m.shoulderW.push(d3(w[11], w[12])); m.hipW.push(d3(w[23], w[24])); m.torso.push(d3(mid(w[11], w[12]), mid(w[23], w[24]))); }
    for (const k of Object.keys(m)) { if (m[k]!.length < 30) continue; const md = q(m[k]!, 0.5); meds[k]!.push(md); for (const v of m[k]!) all[k]!.push(v / md);
      // 1 s windows (~13 frames) median vs session median: what a recovery check would see
      for (let i = 0; i + 13 <= m[k]!.length; i += 13) winR[k]!.push(q(m[k]!.slice(i, i + 13), 0.5) / md); }
  }
}
for (const k of Object.keys(all)) console.log(k, "session medians (m):", meds[k]!.map((x) => x.toFixed(3)).join(" "), "| frame/session ratio p1-p99:", q(all[k]!, .01).toFixed(2), q(all[k]!, .99).toFixed(2), "| 1s-window ratio p0.5-p99.5:", q(winR[k]!, .005).toFixed(2), q(winR[k]!, .995).toFixed(2), "min/max", Math.min(...winR[k]!).toFixed(2), Math.max(...winR[k]!).toFixed(2));
