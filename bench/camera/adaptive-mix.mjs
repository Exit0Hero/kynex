// Adaptive Full + Heavy simulation (23 Dec 2026). Per frame: Full's landmarks, unless Full is unsure (no person, or
// >= 2 of the 12 limb joints with image visibility in [0.3, 0.7]); then the other model's landmarks for that frame
// (same timestamp), when it has a person. Criteria: bench/results/2026-12-23-adaptive-full-heavy/CRITERIA.md.
// usage: node adaptive-mix.mjs <fullDir> <heavyDir> <outDir>   (prints the share of frames that used Heavy per clip)
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import { join } from "node:path";
const N = 33, LEN = 2 + 5 * N + 4 * N, LIMB = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
const load = (f) => JSON.parse(gunzipSync(readFileSync(f)));
const has = (f) => Array.isArray(f) && f.length >= LEN;
const unsure = (f) => !has(f) || LIMB.filter((j) => { const v = f[2 + 5 * j + 3]; return v >= 0.3 && v <= 0.7; }).length >= 2;
const [fullDir, heavyDir, outDir] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
let all = 0, used = 0;
const rows = [];
for (const name of readdirSync(fullDir).filter((f) => f.endsWith(".pf.json.gz"))) {
  if (!existsSync(join(heavyDir, name))) continue;
  const d = load(join(fullDir, name)), h = load(join(heavyDir, name));
  const byT = new Map(h.frames.filter(has).map((f) => [f[0], f]));
  let n = 0, u = 0;
  d.frames = d.frames.map((f) => {
    n++;
    const t = has(f) ? f[0] : null;
    if (!unsure(f)) return f;
    // A no-person Full frame has no timestamp of its own: find Heavy's frame by position in the clip instead.
    const g = t !== null ? byT.get(t) : h.frames[n - 1];
    if (has(g)) { u++; return g; }
    return f;
  });
  d.meta = { ...(d.meta ?? {}), adaptiveMix: { heavyFrames: u, frames: n } };
  writeFileSync(join(outDir, name), gzipSync(JSON.stringify(d)));
  all += n; used += u; rows.push([name.replace(".pf.json.gz", ""), (100 * u / Math.max(1, n)).toFixed(1)]);
}
console.log(`frames ${all}, Heavy used on ${used} (${(100 * used / all).toFixed(1)} %)`);
for (const [id, p] of rows) console.log(`${id}\t${p} %`);
