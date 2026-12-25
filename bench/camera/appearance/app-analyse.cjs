// Frozen criteria CC-1..CC-4 (docs/camera-evidence/2026-12-25_clothing-colour-criteria.md). Usage: node app-analyse.cjs real1.json real2.json -- composite.json
const fs = require("fs"); const args = process.argv.slice(2); const k = args.indexOf("--");
const real = args.slice(0, k), comp = args.slice(k + 1);
const hel = (a, b) => Math.sqrt(Math.max(0, 1 - a.reduce((s, x, i) => s + Math.sqrt(x * b[i]), 0)));
const desc = (p) => p.top && p.legs ? [p.top, p.legs] : p.top ? [p.top] : null;
const dist = (a, b) => { const n = Math.min(a.length, b.length); let s = 0; for (let i = 0; i < n; i++) s += hel(a[i], b[i]); return s / n; };
const q = (arr, f) => { const s = [...arr].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(f * s.length))] : NaN; };
function certain(file) {
  const A = JSON.parse(fs.readFileSync(file)); const out = [];
  for (const r of A.rows) { if (r.people.length !== 2) continue; const [a, b] = [...r.people].sort((x, y) => x.cx - y.cx);
    if (!desc(a) || !desc(b)) continue; if (b.cx - a.cx <= 2 * Math.max(a.sw, b.sw)) continue; out.push({ t: r.t, L: a, R: b }); }
  return { A, out };
}
const within = [], report = [];
for (const f of real) {
  const { A, out } = certain(f); let pass = 0, n = 0; const w = [], bt = [];
  for (const fr of out) { const prev = out.filter((x) => x.t >= fr.t - 1200 && x.t <= fr.t - 800).at(-1); if (!prev) continue;
    const between = dist(desc(fr.L), desc(fr.R)), wl = dist(desc(fr.L), desc(prev.L)), wr = dist(desc(fr.R), desc(prev.R));
    w.push(wl, wr); bt.push(between); n++; if (between > wl && between > wr) pass++; }
  within.push(...w);
  // CC-2: squat bottoms (2-D knee < 120) vs that person's standing mean (knee > 160)
  let p2 = 0, n2 = 0;
  for (const side of ["L", "R"]) { const st = out.filter((x) => x[side].knee > 160).map((x) => desc(x[side]));
    if (!st.length) continue; const mean = st[0].map((_, j) => st[0][j].map((__, i) => st.reduce((s, d) => s + (d[j]?.[i] ?? 0), 0) / st.length));
    for (const fr of out) if (fr[side].knee < 120) { n2++; const other = side === "L" ? "R" : "L"; if (dist(desc(fr[side]), mean) < dist(desc(fr[side]), desc(fr[other]))) p2++; } }
  report.push({ clip: f.split(/[\\/]/).pop(), frames: A.rows.length, twoPerson: A.rows.filter((r) => r.people.length === 2).length, positionCertain: out.length, cc1Frames: n,
    cc1Pct: n ? +(100 * pass / n).toFixed(1) : null, withinMed: +q(w, 0.5).toFixed(3), withinP95: +q(w, 0.95).toFixed(3), betweenMed: +q(bt, 0.5).toFixed(3), betweenP5: +q(bt, 0.05).toFixed(3),
    cc2Frames: n2, cc2Pct: n2 ? +(100 * p2 / n2).toFixed(1) : null, msMed: +q(A.rows.map((r) => r.ms), 0.5).toFixed(2), msP95: +q(A.rows.map((r) => r.ms), 0.95).toFixed(2) });
}
const thr = q(within, 0.95);
for (const f of comp) { const { A, out } = certain(f); const abst = out.filter((fr) => dist(desc(fr.L), desc(fr.R)) < thr).length;
  report.push({ clip: f.split(/[\\/]/).pop(), composite: true, positionCertain: out.length, threshold: +thr.toFixed(3), cc3AbstainPct: out.length ? +(100 * abst / out.length).toFixed(1) : null,
    betweenMed: +q(out.map((fr) => dist(desc(fr.L), desc(fr.R))), 0.5).toFixed(3), msMed: +q(A.rows.map((r) => r.ms), 0.5).toFixed(2) }); }
console.log(JSON.stringify(report, null, 1));
