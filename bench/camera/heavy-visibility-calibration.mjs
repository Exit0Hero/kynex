// Heavy visibility calibration (23 Dec 2026). Per-joint quantile mapping of one model's visibility onto another's
// distribution, fitted on paired frames (same clip, same timestamp, both found a person) of the clips named in
// --fit. Positions are untouched. Criteria: bench/results/2026-12-23-heavy-calibration/CRITERIA.md.
// usage: node heavy-visibility-calibration.mjs fit <refDir> <srcDir> <ids.txt> <map.json>
//        node heavy-visibility-calibration.mjs apply <srcDir> <map.json> <outDir>
// Files: kynex-diag-pf/1 (frames: [t, aspect, 33 x (x,y,z,vis,presence), 33 x (wx,wy,wz,vis)]).
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import { join } from "node:path";
const N = 33, IMG = 2, WORLD = 2 + 5 * N, KNOTS = 101;
const load = (f) => JSON.parse(gunzipSync(readFileSync(f)));
const visIdx = (j) => [IMG + 5 * j + 3, WORLD + 4 * j + 3];
const quantiles = (a) => { const s = [...a].sort((x, y) => x - y); return Array.from({ length: KNOTS }, (_, k) => s[Math.min(s.length - 1, Math.round((k / (KNOTS - 1)) * (s.length - 1)))]); };
/** Piecewise-linear map from src quantile knots to ref quantile knots (monotone; flat runs take their mean). */
const mapVal = (v, src, ref) => {
  if (v <= src[0]) return ref[0];
  if (v >= src[KNOTS - 1]) return ref[KNOTS - 1];
  let lo = 0, hi = KNOTS - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (src[m] <= v) lo = m; else hi = m; }
  const span = src[hi] - src[lo];
  return span <= 0 ? ref[lo] : ref[lo] + ((v - src[lo]) / span) * (ref[hi] - ref[lo]);
};
const [cmd, ...a] = process.argv.slice(2);
if (cmd === "fit") {
  const [refDir, srcDir, idsFile, out] = a;
  const ids = readFileSync(idsFile, "utf8").split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  const ref = Array.from({ length: N }, () => [[], []]), src = Array.from({ length: N }, () => [[], []]);
  let pairs = 0;
  for (const id of ids) {
    const fr = join(refDir, `${id}.pf.json.gz`), fs_ = join(srcDir, `${id}.pf.json.gz`);
    if (!existsSync(fr) || !existsSync(fs_)) continue;
    const full = (f) => f && f.length >= WORLD + 4 * N;
    const byT = new Map(load(fr).frames.filter(full).map((f) => [f[0], f]));
    for (const g of load(fs_).frames) {
      const f = full(g) && byT.get(g[0]);
      if (!f) continue;
      pairs++;
      for (let j = 0; j < N; j++) visIdx(j).forEach((i, w) => { ref[j][w].push(f[i]); src[j][w].push(g[i]); });
    }
  }
  const map = { fittedOn: ids, pairs, knots: KNOTS, joints: Array.from({ length: N }, (_, j) => ({ image: { src: quantiles(src[j][0]), ref: quantiles(ref[j][0]) }, world: { src: quantiles(src[j][1]), ref: quantiles(ref[j][1]) } })) };
  writeFileSync(out, JSON.stringify(map));
  const med = (q) => q[50].toFixed(3);
  console.log(`fitted on ${ids.length} clips, ${pairs} paired frames`);
  for (const j of [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) console.log(`joint ${j}: image vis median src ${med(map.joints[j].image.src)} -> ref ${med(map.joints[j].image.ref)}`);
} else if (cmd === "apply") {
  const [srcDir, mapFile, outDir] = a;
  const map = JSON.parse(readFileSync(mapFile, "utf8"));
  mkdirSync(outDir, { recursive: true });
  let n = 0;
  for (const name of readdirSync(srcDir).filter((f) => f.endsWith(".pf.json.gz"))) {
    const d = load(join(srcDir, name));
    d.frames = d.frames.map((g) => {
      if (!g || g.length < WORLD + 4 * N) return g; // no person in this frame ([]): leave it empty
      const h = g.slice();
      for (let j = 0; j < N; j++) {
        const [ii, wi] = visIdx(j), m = map.joints[j];
        h[ii] = Math.round(mapVal(g[ii], m.image.src, m.image.ref) * 1e4) / 1e4;
        h[wi] = Math.round(mapVal(g[wi], m.world.src, m.world.ref) * 1e4) / 1e4;
      }
      return h;
    });
    d.meta = { ...(d.meta ?? {}), visibilityCalibration: { map: mapFile.split(/[\\/]/).pop(), fittedOnClips: map.fittedOn.length } };
    writeFileSync(join(outDir, name), gzipSync(JSON.stringify(d)));
    n++;
  }
  console.log(`calibrated ${n} files -> ${outDir}`);
} else { console.error("usage: fit <refDir> <srcDir> <ids.txt> <map.json> | apply <srcDir> <map.json> <outDir>"); process.exit(2); }
