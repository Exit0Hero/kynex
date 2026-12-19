// DEVELOPMENT DIAGNOSTIC ONLY (Stage 3A): metrics per scenario x verification interval from composite.html results, and
// delivered frames as kynex-multi-pf/1 caches (one pose or none per frame) for the live movement chain (rep counts).
// Usage: node analyze3a.mjs <resultsDir> <mpfOutDir>
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs"; import { gzipSync } from "node:zlib";
const [dir, mpf] = process.argv.slice(2); mkdirSync(mpf, { recursive: true });
const d2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const rows = [];
for (const f of readdirSync(dir).filter((x) => x.endsWith(".json") && !x.startsWith("smoke"))) {
  const { label, bench: b } = JSON.parse(readFileSync(`${dir}/${f}`, "utf8"));
  if (!b || b.state !== "done") { rows.push({ label, error: b?.error ?? "no data" }); continue; }
  const { ke, K, FPS } = b.cfg, DT = 1000 / FPS, T = b.truth;
  for (const r of b.runs) {
    const F = r.frames;
    // Wrong person: delivered torso nearer a non-patient truth than the patient's (or patient absent while someone else is there).
    const wrong = F.filter((x, k) => x.d && T[k].others.length && (!T[k].patient || Math.min(...T[k].others.map((o) => d2(x.d, o))) < d2(x.d, T[k].patient))).length;
    const pres = F.filter((_, k) => T[k].patient), avail = pres.length ? pres.filter((x) => x.d).length / pres.length : null;
    const after = F.slice(ke);
    const firstTwoAfter = after.findIndex((x) => x.p === 2);
    const firstSeen = after.findIndex((x) => x.n >= 2);
    const firstWithheld = after.findIndex((x) => !x.d);
    let interruptions = 0, run = 0, runs = [];
    F.forEach((x, k) => { if (!x.d) run++; else { if (run && k > run) { interruptions++; runs.push(run * DT); } run = 0; } });
    rows.push({ scenario: label, V: r.V, wrongFrames: wrong, availPct: avail == null ? null : Math.round(avail * 100),
      blindMs: firstTwoAfter < 0 ? null : Math.round(firstTwoAfter * DT), detectSecondMs: firstSeen < 0 ? null : Math.round(firstSeen * DT),
      withholdMs: firstWithheld < 0 ? null : Math.round(firstWithheld * DT), interruptions, maxRecoveryMs: runs.length ? Math.round(Math.max(...runs)) : 0,
      readiness: F.filter((x) => x.rd).length, twoShare: Math.round(100 * F.filter((x) => x.p === 2).length / K), meanModelMs: Math.round(F.reduce((t, x) => t + x.ms, 0) / K * 10) / 10 });
    const frames = F.map((x) => (x.pf ? [x.pf] : []));
    writeFileSync(`${mpf}/subject_001_squat_good_front_${label.replace(/-/g, "_")}_v${r.V}.mpf.json.gz`, gzipSync(JSON.stringify({ format: "kynex-multi-pf/1", numPoses: 1, source: `adaptive-3a ${label} V=${r.V}`, fps: FPS, frames })));
  }
}
rows.sort((a, b) => (a.scenario + String(a.V).padStart(4)).localeCompare(b.scenario + String(b.V).padStart(4)));
for (const r of rows) console.log(JSON.stringify(r));
