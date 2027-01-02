// Pose model against laboratory motion capture, 8 physiotherapy exercises, 8 people (Zenodo 10408307, CC BY 4.0). node hpe-qualisys.mjs <3D-HPE-dataset folder>
// The dataset holds the pose model's 3D joints (30 a second, one camera) and Qualisys markers (100 a second) of the moving limb. Compared: the limb's angle from vertical (squat: the knee angle).
// The two clocks are not stored together, so the best time shift is found per file (this hides delay, it does not hide size errors). Offset = mean difference; movement = error in each repetition's range.
import { readdirSync, readFileSync } from "node:fs";
const dir = process.argv[2], D = 180 / Math.PI, NAMES = { 1: "shoulder flexion", 2: "shoulder abduction", 3: "elbow flexion", 4: "shoulder press", 5: "hip abduction", 6: "squat (knee)", 7: "march (thigh)", 8: "seated knee extension" };
const PAIR = { 1: [0, 2], 2: [0, 2], 3: [2, 4], 4: [0, 2], 5: [8, 10], 6: [6, 8, 10], 7: [6, 8], 8: [8, 10] }; // joint order: shoulders, elbows, wrists, hips, knees, ankles (left, right)
const vert = (a, b, up) => Math.acos(Math.max(-1, Math.min(1, up * (a[1] - b[1]) / Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])))) * D; // 0 = hanging straight down
const ang = (a, b, c) => { const u = a.map((x, i) => x - b[i]), v = c.map((x, i) => x - b[i]); return Math.acos(Math.max(-1, Math.min(1, u.reduce((s, x, i) => s + x * v[i], 0) / Math.hypot(...u) / Math.hypot(...v)))) * D; };
const smooth = (x, w) => x.map((_, i) => { const s = x.slice(Math.max(0, i - w), i + w + 1); return s.reduce((a, b) => a + b, 0) / s.length; }), med = (x) => [...x].sort((a, b) => a - b)[x.length >> 1], q = (x, p) => [...x].sort((a, b) => a - b)[Math.min(x.length - 1, Math.floor(p * x.length))];
const all = {};
for (const f of readdirSync(`${dir}/data_pos_qualisys`)) {
  const e = f[1], rows = (p) => readFileSync(p, "utf8").split(/\r?\n/).map((l) => l.trim().split(/\s+/).map(Number)).filter((r) => r.length > 3 && r.every(Number.isFinite));
  const qs = rows(`${dir}/data_pos_qualisys/${f}`).map((r) => Array.from({ length: r.length / 3 }, (_, k) => [r[3 * k], r[3 * k + 2], r[3 * k + 1]])), mp = rows(`${dir}/data_pos_mediapipe/${f}`);
  let best = null;
  const top = (m) => m.map((_, k) => k).sort((a, b) => med(qs.map((r) => r[b][1])) - med(qs.map((r) => r[a][1]))), o = e === "6" ? top(qs[0]) : null;
  const ref0 = qs.map((m) => (e === "6" ? ang(m[o[0]], m[o[1]], m[o[2]]) : Math.hypot(...m[0].map((x, i) => x - m[1][i])) > 50 ? vert(m[0], m[1], 1) : NaN));
  // the marker order inside a file is not fixed, so both directions are tried and the better match kept
  for (const ref1 of e === "6" ? [ref0] : [ref0, ref0.map((x) => 180 - x)]) {
  const ref = smooth(Array.from({ length: Math.floor((ref1.length * 30) / 100) }, (_, i) => ref1[Math.round((i * 100) / 30)]).map((x, i, a) => (Number.isFinite(x) ? x : a[i - 1] ?? 0)), 1);
  for (const side of [0, 1]) { const P = (r, j) => [r[1 + 3 * (j + side)], r[2 + 3 * (j + side)], r[3 + 3 * (j + side)]], k = PAIR[e], est = smooth(mp.map((r) => (e === "6" ? ang(P(r, k[0]), P(r, k[1]), P(r, k[2])) : vert(P(r, k[0]), P(r, k[1]), -1))), 1);
    for (let lag = -(est.length >> 1); lag < ref.length - (est.length >> 1); lag++) { let n = 0, sx = 0, sy = 0, xx = 0, yy = 0, xy = 0; for (let i = 0; i < est.length; i += 3) { const y = ref[i + lag]; if (y === undefined) continue; const x = est[i]; n++; sx += x; sy += y; xx += x * x; yy += y * y; xy += x * y; }
      if (n < est.length / 4) continue; const r = (n * xy - sx * sy) / Math.sqrt((n * xx - sx * sx) * (n * yy - sy * sy)); if (!best || r > best.r) best = { r, lag, side, est, ref }; } } }
  const pairs = best.est.map((x, i) => [x, best.ref[i + best.lag]]).filter((p) => p[1] !== undefined), d = pairs.map(([x, y]) => x - y), off = med(d), y = pairs.map((p) => p[1]), x = pairs.map((p) => p[0]), range = (a) => q(a, 0.97) - q(a, 0.03);
  (all[e] ??= []).push({ f, r: best.r, off, rms: Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length), shape: Math.sqrt(d.reduce((s, v) => s + (v - off) ** 2, 0) / d.length), ref: range(y), est: range(x), hi: q(x, 0.97) - q(y, 0.97), lo: q(x, 0.03) - q(y, 0.03) });
}
console.log("exercise | files matched (r>=0.9) | true range | pose range | range error median [min..max] | error at the top | error at rest | moment-to-moment error");
for (const [e, l] of Object.entries(all)) { const g = l.filter((x) => x.r >= 0.9), m = (k) => med(g.map((x) => x[k])).toFixed(0), er = g.map((x) => x.est - x.ref); if (!g.length) { console.log(NAMES[e], `0/${l.length}`, l.map((x) => x.r.toFixed(2)).join(" ")); continue; } console.log(`${NAMES[e]} | ${g.length}/${l.length} | ${m("ref")} | ${m("est")} | ${med(er).toFixed(0)} [${Math.min(...er).toFixed(0)}..${Math.max(...er).toFixed(0)}] | ${m("hi")} | ${m("lo")} | ${m("rms")}`); if (process.env.V) for (const x of l) console.log("   ", x.f, x.r.toFixed(3), "ref", x.ref.toFixed(0), "pose", x.est.toFixed(0), "off", x.off.toFixed(0)); }
