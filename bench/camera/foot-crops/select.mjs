// Foot-visibility test, step 1: pick standing stretches with the whole foot in the picture, and the cut heights. No rule is run here.
//   node bench/camera/foot-crops/select.mjs <poses dir> <list.tsv: id, video> <out.json> [append]
// Selection (fixed): first 3 s stretch where one standing person has shoulders above hips, hips above knees, knees above ankles, both knees
// at least 160 deg in the picture, ankles moving less than 2 % of picture height, and both toes at 95 % of the height or higher.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs"; import { join } from "node:path"; import { gunzipSync } from "node:zlib";
const [poses, list, out, append] = process.argv.slice(2), LEN = 3000, rows = append ? JSON.parse(readFileSync(out, "utf8")) : [];
const med = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
const vids = new Map(readFileSync(list, "utf8").split(/\r?\n/).filter(Boolean).map((l) => l.split("\t")));
for (const file of readdirSync(poses).filter((f) => f.endsWith(".pf.json.gz") && !f.includes("crdownload")).sort()) {
  const id = file.replace(".pf.json.gz", ""), v = vids.get(id); if (!v || !existsSync(v)) continue;
  const fr = JSON.parse(gunzipSync(readFileSync(join(poses, file)))).frames, P = (f, k) => ({ x: f[2 + k * 5] * f[1], y: f[3 + k * 5] });
  const ang = (a, b, c) => { const u = [a.x - b.x, a.y - b.y], w = [c.x - b.x, c.y - b.y]; return Math.acos((u[0] * w[0] + u[1] * w[1]) / (Math.hypot(...u) * Math.hypot(...w))) * 180 / Math.PI; };
  const good = (f) => f.length > 1 && [[11, 23, 25, 27, 31], [12, 24, 26, 28, 32]].every(([s, h, k, a, t]) => { const [S, H, K, A, T] = [s, h, k, a, t].map((i) => P(f, i)); return S.y < H.y && H.y < K.y && K.y < A.y && ang(H, K, A) >= 160 && T.y <= 0.95; });
  for (let i = 0; i < fr.length; i++) { const w = []; for (let j = i; j < fr.length && fr[j][0] - fr[i][0] <= LEN; j++) w.push(fr[j]);
    if (w.at(-1)[0] - w[0][0] < LEN - 100) break; if (!w.every(good)) continue;
    const a = w.map((f) => Math.max(P(f, 27).y, P(f, 28).y)); if (Math.max(...a) - Math.min(...a) > 0.02) continue;
    const ankle = med(a), toe = med(w.map((f) => Math.max(P(f, 31).y, P(f, 32).y))), knee = med(w.map((f) => Math.max(P(f, 25).y, P(f, 26).y)));
    rows.push({ id, video: v, from: fr[i][0] / 1000, ankle, toe, knee }); break; }
}
writeFileSync(out, JSON.stringify(rows, null, 1)); for (const r of rows) console.log(r.id, r.from.toFixed(1), "knee", r.knee.toFixed(3), "ankle", r.ankle.toFixed(3), "toe", r.toe.toFixed(3));
