// Offline study: stability of body-turn estimates (hip, shoulder, mean, 1 s median of mean). No engine change.
import { readFileSync, readdirSync } from "node:fs"; import { gunzipSync } from "node:zlib";
const E = "D:/dev/kynex-wt/view/lib/motion-experimental/src";
const { unpackDiagFrame } = await import(`file:///${E}/replay.ts`); const { PoseSmoother } = await import(`file:///${E}/filters.ts`);
const RAD = 180 / Math.PI;
const pair = (f: any, a: number, b: number) => { const pa = f.world[a], pb = f.world[b]; if (!pa || !pb || Math.min(f.image[a].visibility, f.image[b].visibility) < 0.5) return null; return Math.atan2(Math.abs(pa.z - pb.z), Math.abs(pa.x - pb.x)) * RAD; };
const pct = (v: number[], q: number) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.floor(q * (s.length - 1))]! : NaN; };
const spread = (v: number[]) => Math.round(pct(v, 0.9) - pct(v, 0.1));
function study(name: string, frames: number[][]) {
  const sm = new PoseSmoother(); const H: number[] = [], S: number[] = [], M: number[] = [], MED: number[] = [], AG: number[] = []; const win: { t: number; v: number }[] = [];
  for (const pf of frames) { if (!pf || pf.length < 3) continue; const f = sm.apply(unpackDiagFrame(pf)); const h = pair(f, 23, 24), s = pair(f, 11, 12);
    if (h !== null) H.push(h); if (s !== null) S.push(s); if (h !== null && s !== null) AG.push(Math.abs(h - s));
    const m = h !== null && s !== null ? (h + s) / 2 : h ?? s; if (m === null) continue; M.push(m);
    win.push({ t: pf[0]!, v: m }); while (win[0]!.t < pf[0]! - 1000) win.shift(); MED.push(pct(win.map((x) => x.v), 0.5)); }
  console.log([name, "hip " + spread(H), "shoulder " + spread(S), "mean " + spread(M), "median1s " + spread(MED), "hip-sh disagree p50/p90 " + Math.round(pct(AG, .5)) + "/" + Math.round(pct(AG, .9)), "median p50 " + Math.round(pct(MED, .5))].join(" | "));
}
const ix = JSON.parse(readFileSync("D:/dev/kynex-datasets/index.json", "utf8"));
for (const [id, v] of Object.entries<any>(ix.videos)) if (/lunge|squat-63807725|elbow/.test(id)) { try { study(id, JSON.parse(gunzipSync(readFileSync(`D:/dev/kynex-datasets/cache/pf/${v.sha}.pf.json.gz`)).toString()).frames); } catch {} }
const PD = "D:/dev/kynex-fixtures/phone-2026-12-12-physical/"; const files = readdirSync(PD).filter((f) => f.startsWith("session-")).sort((a, b) => +a.match(/run(\d+)/)![1] - +b.match(/run(\d+)/)![1]);
const N: Record<number, string> = { 0: "phone squat", 1: "phone lunge", 2: "phone calf", 8: "phone shoulder-flexion", 10: "phone elbow", 4: "phone glute-bridge" };
for (const [i, n] of Object.entries(N)) study(n, JSON.parse(readFileSync(PD + files[+i], "utf8")).run.frames.filter((x: any) => x.pf).map((x: any) => x.pf));
