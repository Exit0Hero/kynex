/**
 * Sprint 3 Day 4 (criteria bench/results/2026-12-31-sprint3-day4/CRITERIA.md), rules S3-6 and S3-7. SIMULATED.
 * Every episode classed fully seen / partly seen / hidden by the tracker; only reliable (fully seen, inside the view
 * limit) episodes are included. Bands: 95th percentile of included active-range error on development seeds 101-140,
 * rounded up to 0.5 deg; coverage judged on validation seeds 501-540.
 *   node bench/sprint-3/occlusion-study.ts            (bands from dev, judged on val)
 */
import { PoseSmoother } from "../../lib/motion-experimental/src/filters.ts";
import { ExerciseTracker, type SessionResult } from "../../lib/motion-experimental/src/tracker.ts";
import { getExercise } from "../../lib/motion-experimental/src/exercises/index.ts";
import type { MovementEpisode } from "../../lib/motion-experimental/src/measurement/episodes.ts";
import { generate, PERTURBATIONS, type ScenarioSpec } from "../src/synthetic.ts";

const EX: ScenarioSpec["exercise"][] = ["squat", "shoulder-abduction", "marching"];
const SETS = Object.keys(PERTURBATIONS);
const q = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))]! : NaN; };
const truthExcursion = (truth: { t: number; v: number }[], a: number, b: number) => {
  const w = truth.filter((x) => x.t >= a && x.t <= b).map((x) => x.v);
  if (w.length < 2) return NaN;
  return Math.max(...w.map((v) => Math.abs(v - w[0]!)));
};
function run(exercise: string, seq: ReturnType<typeof generate>): SessionResult {
  const tr = new ExerciseTracker(getExercise(exercise)!, { peakRefinement: true, measurementEpisodes: true });
  const filter = new PoseSmoother({ keepUnsmoothed: true });
  for (const f of seq.frames) tr.update(filter.apply(f));
  return tr.finish();
}
type Row = { ex: string; set: string; cls: MovementEpisode["visibility"]; included: boolean; err: number };
function collect(s0: number, s1: number): Row[] {
  const rows: Row[] = [];
  for (const ex of EX) for (const set of SETS) for (const fps of [15, 30]) for (let seed = s0; seed <= s1; seed++) {
    const seq = generate({ exercise: ex, fps, speed: "normal", seed, perturb: PERTURBATIONS[set] });
    const eps = run(ex, seq).measurement!.episodes;
    for (const lab of seq.labels.reps) {
      const hit = eps.find((e) => e.startMs <= lab.endMs && e.endMs >= lab.startMs && (!lab.side || e.side === lab.side) && e.status === "measured");
      if (!hit) continue;
      const tx = truthExcursion(seq.labels.truth ?? [], lab.startMs - 300, lab.endMs + 300);
      if (!Number.isFinite(tx)) continue;
      rows.push({ ex, set, cls: hit.visibility, included: hit.reliable, err: Math.abs(hit.activeRange! - tx) });
    }
  }
  return rows;
}
const dev = collect(101, 140), val = collect(501, 540);
const out: string[] = ["# Day 4 occlusion study (SIMULATED): bands from seeds 101-140, judged on 501-540", ""];
const bands: Record<string, number> = {};
out.push("## S3-7 bands (exercise x front view x fully seen)", "", "| Exercise | Band (deg) | dev trials | dev p95 | val trials | val p95 | val covered | Pass |", "|---|---|---|---|---|---|---|---|");
let s37 = true;
for (const ex of EX) {
  const d = dev.filter((r) => r.ex === ex && r.included).map((r) => r.err), v = val.filter((r) => r.ex === ex && r.included).map((r) => r.err);
  const band = Math.ceil(q(d, 0.95) * 2) / 2; bands[ex] = band;
  const cov = v.filter((e) => e <= band).length / v.length, vp = q(v, 0.95);
  const ok = cov >= 0.95 && band >= vp; s37 &&= ok;
  out.push(`| ${ex} | ${band.toFixed(1)} | ${d.length} | ${q(d, 0.95).toFixed(2)} | ${v.length} | ${vp.toFixed(2)} | ${(100 * cov).toFixed(1)} % | ${ok ? "pass" : "FAIL"} |`);
}
out.push("", `**S3-7: ${s37 ? "PASS" : "FAIL"}**`, "", "## S3-6 occlusion and combined sets (seeds 501-540)", "",
  "| Exercise | Episodes | fully seen | partly seen | hidden | hidden included | included | included beyond band | % | Pass |", "|---|---|---|---|---|---|---|---|---|---|");
let s36 = true;
for (const ex of EX) {
  const r = val.filter((x) => x.ex === ex && (x.set === "occlusion" || x.set === "combined"));
  const c = (k: string) => r.filter((x) => x.cls === k).length;
  const hiddenIn = r.filter((x) => x.cls === "hidden" && x.included).length;
  const inc = r.filter((x) => x.included), beyond = inc.filter((x) => x.err > bands[ex]!).length, pct = inc.length ? (100 * beyond) / inc.length : 0;
  const ok = hiddenIn === 0 && pct <= 5; s36 &&= ok;
  out.push(`| ${ex} | ${r.length} | ${c("fully-seen")} | ${c("partly-seen")} | ${c("hidden")} | ${hiddenIn} | ${inc.length} | ${beyond} | ${pct.toFixed(1)} | ${ok ? "pass" : "FAIL"} |`);
}
out.push("", `**S3-6: ${s36 ? "PASS" : "FAIL"}**`, "", "## Error by class (all sets, seeds 501-540): median / p95 deg (n)", "");
for (const ex of EX) for (const cls of ["fully-seen", "partly-seen", "hidden"]) {
  const e = val.filter((x) => x.ex === ex && x.cls === cls).map((x) => x.err);
  out.push(`- ${ex} ${cls}: ${e.length ? `${q(e, 0.5).toFixed(2)} / ${q(e, 0.95).toFixed(2)} (${e.length})` : "none"}`);
}
out.push("", "## Included episodes by set (seeds 501-540): kept of matched, p95 deg", "");
for (const ex of EX) for (const set of SETS) {
  const r = val.filter((x) => x.ex === ex && x.set === set), inc = r.filter((x) => x.included).map((x) => x.err);
  out.push(`- ${ex} ${set}: ${inc.length} of ${r.length} kept, p95 ${q(inc, 0.95).toFixed(2)}`);
}
console.log(out.join("\n"));
