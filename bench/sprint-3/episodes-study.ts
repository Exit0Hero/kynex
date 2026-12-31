/**
 * Sprint 3 Day 1-2 (criteria bench/results/2026-12-30-sprint3-day1/CRITERIA.md), rows S3-2a, S3-2b, S3-2c. SIMULATED.
 * Restricted synthetic people (every movement peaks at the same small value, generator option fixedPeak) through the
 * patient filter and the experimental tracker with measurementEpisodes on. Validation seeds 501-540 decide; development
 * seeds 101-140 are reported separately. Normal speed.
 *   node bench/sprint-3/episodes-study.ts [dev|val]
 */
import { PoseSmoother } from "../../lib/motion-experimental/src/filters.ts";
import { ExerciseTracker, type SessionResult } from "../../lib/motion-experimental/src/tracker.ts";
import { getExercise } from "../../lib/motion-experimental/src/exercises/index.ts";
import type { PoseFrame } from "../../lib/motion-experimental/src/types.ts";
import { generate, PERTURBATIONS, type ScenarioSpec } from "../src/synthetic.ts";

const split = process.argv[2] === "dev" ? "dev" : "val";
const [S0, S1] = split === "dev" ? [101, 140] : [501, 540];

function run(exercise: string, frames: (PoseFrame | null)[]): SessionResult {
  const tr = new ExerciseTracker(getExercise(exercise)!, { peakRefinement: true, measurementEpisodes: true });
  const filter = new PoseSmoother({ keepUnsmoothed: true });
  // The doubt flag is applied after the filter: PoseSmoother does not pass identityDoubt on (finding H18, recorded in the
  // result); this tests the episode rule itself, as with a smoother that keeps the flag.
  for (const f of frames) { if (!f) { tr.miss(); continue; } const g = filter.apply(f); tr.update(f.identityDoubt ? { ...g, identityDoubt: true } : g); }
  return tr.finish();
}
const q = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))]! : NaN; };
const truthExcursion = (truth: { t: number; v: number }[], a: number, b: number) => {
  const w = truth.filter((x) => x.t >= a && x.t <= b).map((x) => x.v);
  if (w.length < 2) return NaN;
  const base = w[0]!;
  return Math.max(...w.map((v) => Math.abs(v - base)));
};

const SETS = ["clean", "noise", "spikes", "irregular"];
const PEAKS: Record<"squat" | "shoulder-abduction", number[]> = { squat: [10, 15, 20, 30, 40], "shoulder-abduction": [20, 30, 50, 70] };
const out: string[] = [`# Episodes study (${split} seeds ${S0}-${S1})`, "", "## S3-2a detection and S3-2c accuracy", "",
  "| Exercise | Peak (deg) | fps | Set | Movements | Found (measured) | Found % | Not measurable (reason) | Active-range error median / p95 (deg) | Counted as reps |", "|---|---|---|---|---|---|---|---|---|---|"];
const all = { n: 0, found: 0, errs: [] as number[], n10: 0, found10: 0 };
const perPeak: Record<string, { n: number; found: number; errs: number[] }> = {};
for (const exercise of ["squat", "shoulder-abduction"] as const)
  for (const peak of PEAKS[exercise])
    for (const fps of [15, 30])
      for (const set of SETS) {
        let n = 0, found = 0, counted = 0; const errs: number[] = []; const reasons: Record<string, number> = {};
        for (let seed = S0; seed <= S1; seed++) {
          const seq = generate({ exercise, fps, speed: "normal", seed, reps: exercise === "squat" ? 3 : 6, fixedPeak: peak, perturb: PERTURBATIONS[set] } as ScenarioSpec);
          const r = run(exercise, seq.frames);
          counted += r.reps.length;
          const eps = r.measurement!.episodes;
          for (const lab of seq.labels.reps) {
            n++;
            const side = lab.side;
            const hit = eps.find((e) => e.startMs <= lab.endMs && e.endMs >= lab.startMs && (!side || e.side === side) && e.status === "measured");
            const any = eps.find((e) => e.startMs <= lab.endMs && e.endMs >= lab.startMs && (!side || e.side === side));
            if (hit) {
              found++;
              const tx = truthExcursion(seq.labels.truth ?? [], lab.startMs - 300, lab.endMs + 300);
              if (Number.isFinite(tx)) errs.push(hit.activeRange! - tx);
            } else if (any) reasons[any.reason ?? "?"] = (reasons[any.reason ?? "?"] ?? 0) + 1;
          }
        }
        const abs = errs.map(Math.abs);
        out.push(`| ${exercise} | ${peak} | ${fps} | ${set} | ${n} | ${found} | ${((100 * found) / n).toFixed(1)} | ${Object.entries(reasons).map(([k, v]) => `${k} ${v}`).join(", ") || "-"} | ${q(abs, 0.5).toFixed(2)} / ${q(abs, 0.95).toFixed(2)} | ${counted} |`);
        console.error(out.at(-1));
        all.n += n; all.found += found; all.errs.push(...abs);
        if (peak >= 10) { all.n10 += n; all.found10 += found; }
        const k = `${exercise} ${peak}`; const pp = (perPeak[k] ??= { n: 0, found: 0, errs: [] }); pp.n += n; pp.found += found; pp.errs.push(...abs);
      }
out.push("", "| Exercise and peak | Movements | Found % | Error median / p95 (deg) |", "|---|---|---|---|",
  ...Object.entries(perPeak).map(([k, v]) => `| ${k} | ${v.n} | ${((100 * v.found) / v.n).toFixed(1)} | ${q(v.errs, 0.5).toFixed(2)} / ${q(v.errs, 0.95).toFixed(2)} |`));
const s2a = (100 * all.found10) / all.n10, med = q(all.errs, 0.5), p95 = q(all.errs, 0.95);
out.push("", `**S3-2a** (movements of 10 deg or more found, at least 95 %): ${s2a.toFixed(1)} % of ${all.n10}: ${s2a >= 95 ? "PASS" : "FAIL"}`);
out.push(`**S3-2c** (active-range error median at most 1.7, p95 at most 7.5 deg): ${med.toFixed(2)} / ${p95.toFixed(2)}: ${med <= 1.7 && p95 <= 7.5 ? "PASS" : "FAIL"}`);

// S3-2b: still people (60 s) on every disturbance set; identity doubt and loss during movements.
out.push("", "## S3-2b still people and identity doubt / loss", "", "| Case | Exercise | Set | Sessions | Minutes | Measured episodes | Per 10 min |", "|---|---|---|---|---|---|---|");
let stillEps = 0, stillMin = 0, doubtBad = 0, doubtN = 0;
for (const exercise of ["squat", "shoulder-abduction"] as const)
  for (const set of Object.keys(PERTURBATIONS)) {
    let eps = 0, min = 0, n = 0;
    for (let seed = S0; seed <= S1; seed++) {
      const seq = generate({ exercise, fps: 30, speed: "normal", seed, reps: exercise === "squat" ? 17 : 20, fixedPeak: 0, perturb: PERTURBATIONS[set] } as ScenarioSpec);
      const r = run(exercise, seq.frames);
      eps += r.measurement!.episodes.filter((e) => e.status === "measured").length;
      min += (seq.frames.at(-1)!.t - seq.frames[0]!.t) / 60000; n++;
    }
    out.push(`| still | ${exercise} | ${set} | ${n} | ${min.toFixed(1)} | ${eps} | ${((10 * eps) / min).toFixed(2)} |`);
    stillEps += eps; stillMin += min;
  }
for (const exercise of ["squat", "shoulder-abduction"] as const)
  for (const kind of ["identity doubt", "loss"] as const) {
    let bad = 0, n = 0;
    for (let seed = S0; seed <= S1; seed++) {
      const seq = generate({ exercise, fps: 30, speed: "normal", seed, reps: exercise === "squat" ? 3 : 6, fixedPeak: exercise === "squat" ? 30 : 50, perturb: PERTURBATIONS.clean } as ScenarioSpec);
      // The middle 40 % of every movement is doubted (or its frames lost).
      const wins = seq.labels.reps.map((l) => [l.startMs + 0.3 * (l.endMs - l.startMs), l.startMs + 0.7 * (l.endMs - l.startMs)] as const);
      const frames = seq.frames.map((f) => { const inW = wins.some(([a, b]) => f.t >= a && f.t <= b); return inW ? (kind === "loss" ? null : { ...f, identityDoubt: true }) : f; });
      const r = run(exercise, frames);
      for (const e of r.measurement!.episodes) if (e.status === "measured" && wins.some(([a, b]) => e.startMs <= b && e.endMs >= a)) bad++;
      n += seq.labels.reps.length;
    }
    out.push(`| ${kind} during movement | ${exercise} | clean | ${n} movements | - | ${bad} measured over the doubt / loss | - |`);
    doubtBad += bad; doubtN += n;
  }
const rate = (10 * stillEps) / stillMin;
out.push("", `**S3-2b** still: ${stillEps} measured episodes in ${stillMin.toFixed(0)} minutes = ${rate.toFixed(2)} per 10 min (at most 1); doubt / loss: ${doubtBad} measured episodes over ${doubtN} doubted or lost movements (0 required): ${rate <= 1 && doubtBad === 0 ? "PASS" : "FAIL"}`);
console.log(out.join("\n"));
