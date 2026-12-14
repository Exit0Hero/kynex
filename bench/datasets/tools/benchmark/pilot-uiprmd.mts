// Pilot: UI-PRMD Kinect skeleton -> (a) reference stability, (b) movement logic of both engines vs the protocol count.
// Skeleton replay bypasses the camera, the pose model and person tracking: it is NOT RGB camera accuracy.
//   npx tsx pilot-uiprmd.mts <kynexRepo> <outDir>
import { mkdirSync, writeFileSync } from "node:fs"; import { gzipSync } from "node:zlib"; import { execFileSync } from "node:child_process";
import { convert } from "../../ui-prmd/uiprmd.mts";
import { loadUiprmd, EXERCISES } from "./adapter-uiprmd.mts";
import * as M from "./metrics.mts";
const [REPO = "D:/dev/kynex-wt/integrated", OUT = "D:/dev/kynex-datasets/derived/ui-prmd"] = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });
const TSX = process.execPath, CLI = `${REPO}/node_modules/.pnpm/node_modules/tsx/dist/cli.mjs`;
const LIMBS: [string, number, number][] = [["L upper arm", 7, 8], ["L forearm", 8, 9], ["R upper arm", 11, 12], ["R forearm", 12, 13], ["L thigh", 14, 15], ["L shin", 15, 16], ["R thigh", 18, 19], ["R shin", 19, 20]];
const rows: Record<string, unknown>[] = [];
for (const m of Object.keys(EXERCISES)) for (let k = 1; k <= 10; k++) {
  const s = `s${String(k).padStart(2, "0")}`;
  let obs; try { obs = loadUiprmd(m, s); } catch { rows.push({ seq: `${m}_${s}`, error: "missing file" }); continue; }
  const t = obs.frames.map((f) => f.t), P = obs.frames.map((f) => f.kp3d);
  const height = Math.max(...P[0]!.map((p) => p[1]!)) - Math.min(...P[0]!.map((p) => p[1]!));
  const still = M.stationaryMask(P, t, 0.05 * height); // reference speed < 5 % of body height per second
  const limb = Object.fromEntries(LIMBS.map(([n, a, b]) => {
    const L = P.map((J) => M.dist(J[a]!, J[b]!));
    return [n, { still: +M.cv(L.filter((_, i) => still[i])).toFixed(3), moving: +M.cv(L.filter((_, i) => !still[i])).toFixed(3) }];
  }));
  // Left/right shoulder abduction angle in the frontal plane from the reference (hip-shoulder-elbow), for context.
  const abd = (side: "L" | "R") => P.map((J) => M.angle(side === "L" ? J[14]!.slice(0, 2) : J[18]!.slice(0, 2), side === "L" ? J[7]!.slice(0, 2) : J[11]!.slice(0, 2), side === "L" ? J[8]!.slice(0, 2) : J[12]!.slice(0, 2)));
  const knee = (side: "L" | "R") => P.map((J) => side === "L" ? M.angle(J[14]!, J[15]!, J[16]!) : M.angle(J[18]!, J[19]!, J[20]!));
  const range = (a: (number | null)[]) => { const v = a.filter((x): x is number => x !== null); return [Math.round(Math.min(...v)), Math.round(Math.max(...v))]; };
  const pfPath = `${OUT}/${m}_${s}.pf.json.gz`;
  writeFileSync(pfPath, gzipSync(JSON.stringify(convert(obs.raw, obs.exercise.view, 30, obs.rawAngles))));
  writeFileSync(`${OUT}/${m}_${s}.obs.json.gz`, gzipSync(JSON.stringify({ ...obs, raw: undefined, rawAngles: undefined })));
  const run = (kind: "experimental" | "original") => {
    const src = `${REPO}/lib/${kind === "original" ? "motion" : "motion-experimental"}/src`;
    const out = execFileSync(TSX, [CLI, new URL("../replay.mts", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"), src, pfPath, obs.exercise.kynex!, ...(kind === "original" ? ["original"] : [])], { maxBuffer: 1 << 24 }).toString().trim().split("\n").pop()!;
    const j = JSON.parse(out); return { full: j.full, partial: j.partial, uncertain: j.uncertain, placed: j.firstPlacedMs !== null, err: M.countError(j.full, obs.reps.count).error };
  };
  rows.push({ seq: `${m}_${s}`, split: obs.split, frames: P.length, stillShare: +(still.filter(Boolean).length / still.length).toFixed(2), limbCV: limb,
    abdRangeL: range(abd("L")), abdRangeR: range(abd("R")), kneeRangeL: range(knee("L")), kneeRangeR: range(knee("R")), heightUnits: Math.round(height), experimental: run("experimental"), original: run("original") });
  process.stderr.write(".");
}
writeFileSync(`${OUT}/pilot-uiprmd.json`, JSON.stringify(rows, null, 1));
console.log(`\nsequences ${rows.length}, errors ${rows.filter((r) => r.error).length}`);
