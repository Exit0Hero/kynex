// Sprint 2 Day 2 exploratory study (development data only) behind attempt 2: sideways start distance per exercise.
// Exploratory (development data only): horizontal-only start distance vs full distance.
process.env.NO_MAIN = "1";
const { AnchorSignals } = await import("./anchor-study.ts");
const { readFileSync, readdirSync, existsSync } = await import("node:fs");
const { gunzipSync } = await import("node:zlib");
const { unpackDiagFrame } = await import("../../lib/motion-experimental/src/replay.ts");
const { SubjectContinuity } = await import("../../artifacts/web/src/lib/subject-continuity.ts");
const { PoseIntegrity } = await import("../../artifacts/web/src/lib/pose-integrity.ts");
const { scoreSelection } = await import("../../bench/src/subject-score.ts");
const D = process.env.KYNEX_DATA ?? "C:/Users/kanch/kynex-lab/data", MAP = process.env.KYNEX_MAP ?? "C:/Users/kanch/kynex-lab/baselines/sprint-1-471ffd50/ref/map-all.tsv";
const cen = (f: any) => { const i = f.image, a = f.aspect ?? 1; const sx = ((i[11].x + i[12].x) / 2) * a, sy = (i[11].y + i[12].y) / 2, hx = ((i[23].x + i[24].x) / 2) * a, hy = (i[23].y + i[24].y) / 2; return { x: (sx + hx) / 2, y: (sy + hy) / 2, len: Math.hypot(sx - hx, sy - hy) }; };
class H { s: any = null; w: any[] = []; last = -1e9; next(f: any) { if (f.t - this.last > 500) { this.s = null; this.w = []; } this.last = f.t; const c = cen(f); if (!this.s) { this.w.push({ t: f.t, ...c }); if (f.t - this.w[0].t >= 1000) { const m = (k: string) => this.w.map((v) => v[k]).sort((a, b) => a - b)[this.w.length >> 1]; this.s = { x: m("x"), y: m("y"), len: m("len") }; } return null; } return Math.abs(c.x - this.s.x) / this.s.len; } }
const single: Record<string, number[]> = {};
for (const line of readFileSync(MAP, "utf8").split("\n").map((l: string) => l.replace(/\r$/, "").replace(/^\uFEFF/, "")).filter(Boolean)) {
  const [id, ex, split] = line.split("\t"); if (!ex || ex === "-" || split === "heldout") continue;
  const p = `${D}/poses-gpu-full/${id}.pf.json.gz`; if (!existsSync(p)) continue;
  const fr = JSON.parse(gunzipSync(readFileSync(p)).toString()).frames; const sc = new SubjectContinuity({ multiple: "withhold" }), ig = new PoseIntegrity(), h = new H();
  for (const a of fr) { if (a.length <= 1) { sc.select([]); continue; } const f = sc.select([unpackDiagFrame(a)]); if (!f) continue; const v = h.next(ig.apply(f)); if (v !== null) (single[ex] ??= []).push(v); }
}
const wrong: Record<string, number[]> = {}; let pat: number[] = [];
for (const s of ["identity-2026-12-25/walker", "identity-2026-12-25/same-ex", "hybrid-2026-12-25/A-ke60", "hybrid-2026-12-25/B-ke60", "hybrid-2026-12-25/A-ke61", "hybrid-2026-12-25/A-ke62"]) for (const fn of readdirSync(`${D}/${s}`).filter((x: string) => x.endsWith(".adaptive.json.gz"))) {
  const doc = JSON.parse(gunzipSync(readFileSync(`${D}/${s}/${fn}`)).toString()); if (doc.scenario === "substitution") continue;
  const sc = new SubjectContinuity({ multiple: "withhold" }), ig = new PoseIntegrity(), h = new H();
  for (let k = 0; k < doc.k; k++) { const sel = sc.select(doc.one[k].map((a: any) => unpackDiagFrame(a))); if (!sel) continue; const f = ig.apply(sel); const v = h.next(f); const c = cen(f); const { who } = scoreSelection(doc.truth[k], [c.x / (f.aspect ?? 1), c.y], f.aspect ?? 1); if (v === null) continue; if (who === "other" || who === "absent") (wrong[doc.scenario] ??= []).push(v); else if (who === "patient") pat.push(v); }
}
const q = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
console.log("single-person horizontal start distance by exercise: " + Object.keys(single).sort().map((e) => `${e} p99 ${q(single[e], 0.99).toFixed(2)} max ${Math.max(...single[e]).toFixed(2)}`).join("; "));
const all = Object.values(wrong).flat(); const sq = Math.max(...single["squat"]);
console.log(`other-person frames ${all.length}; above squat max ${sq.toFixed(2)}: ${all.filter((v) => v > sq).length}; above 1.1x squat max: ${all.filter((v) => v > 1.1 * sq).length}; composite patient frames above 1.1x squat max: ${pat.filter((v) => v > 1.1 * sq).length}/${pat.length}`);
console.log("by scenario: " + Object.keys(wrong).sort().map((s) => `${s} n=${wrong[s].length} median ${q(wrong[s], 0.5).toFixed(2)} max ${Math.max(...wrong[s]).toFixed(2)}`).join("; "));
