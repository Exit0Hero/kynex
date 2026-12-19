const R = JSON.parse(require("fs").readFileSync(process.argv[2])).results, st = process.argv[3] ?? "live";
const g = {}; for (const r of R) { const k = r.source === "multiview" ? `${r.exercise}/${r.view}` : `phone/${r.exercise}`; (g[k] ??= []).push(r); }
const avg = (a) => { a = a.filter((x) => x != null && Number.isFinite(x)); return a.length ? (a.reduce((x, y) => x + y) / a.length).toFixed(2) : "-"; };
const sum = (o) => o ? Object.values(o).reduce((x, y) => x + y, 0) : 0;
console.log("group n | tracked | avail ank/heel/toe/nose/ears | jit foot p50/p90 knee p90 | footCVw heelCVw thighCVw | lenJump/min feet,legs | swap/min ank,knee,wrist | 2d3d knee,elbow p50 | neck d2p90");
for (const [k, a] of Object.entries(g).sort()) {
  const s = a.map((r) => r[st]);
  const L = (b, w) => avg(s.map((x) => x.lengthCV[b]?.[w]));
  const J = (b) => avg(s.map((x) => (x.lengthJumpsPerMin[b] ?? 0)));
  console.log([k, a.length, avg(a.map((r) => r.tracked / r.frames)),
    ["ankles", "heels", "toes", "nose", "ears"].map((x) => avg(s.map((y) => y.availability[x]))).join("/"),
    `${avg(s.map((x) => x.jitterTorso.foot?.p50))}/${avg(s.map((x) => x.jitterTorso.foot?.p90))} ${avg(s.map((x) => x.jitterTorso.knee?.p90))}`,
    `${avg([L("footL", "world"), L("footR", "world")].map(Number))} ${avg([L("heelL", "world"), L("heelR", "world")].map(Number))} ${avg([L("thighL", "world"), L("thighR", "world")].map(Number))}`,
    `${(+J("footL") + +J("footR") + +J("heelL") + +J("heelR")).toFixed(1)},${(+J("thighL") + +J("thighR") + +J("shankL") + +J("shankR")).toFixed(1)}`,
    ["ankles", "knees", "wrists"].map((x) => avg(s.map((y) => y.swapsPerMin[x] ?? 0))).join(","),
    `${avg(s.map((x) => x.angle2d3dAbsDiff.knee?.p50))},${avg(s.map((x) => x.angle2d3dAbsDiff.elbow?.p50))}`,
    avg(s.map((x) => x.cervical?.d2p90))].join(" | "));
}
