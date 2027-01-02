/**
 * Sprint 3 Day 5 (criteria bench/results/2026-12-31-sprint3-day5/CRITERIA.md), rule S3-8. SIMULATED.
 * Test-retest of the weekly assessment on synthetic people whose true range is identical in both sessions, through the
 * Day 2-4 path (reliable episodes only). SEM = SD(difference of a side's active-range medians) / sqrt 2;
 * MDC95 = 1.96 x sqrt 2 x SEM. In "val" mode the engine's weekly verdict is applied to every pair (false change rate).
 * Measurement noise only; a person's day-to-day variation needs the real-person study (C2, PENDING).
 *   node bench/sprint-3/repeatability.ts dev|val
 */
import { PoseSmoother } from "../../lib/motion-experimental/src/filters.ts";
import { ExerciseTracker } from "../../lib/motion-experimental/src/tracker.ts";
import { getExercise } from "../../lib/motion-experimental/src/exercises/index.ts";
import { makeRecord, protocolFor, protocolHash, summarise, trialsFromEpisodes, weeklyVerdicts, type AssessmentRecord } from "../../lib/motion-experimental/src/assessment/index.ts";
import { generate, PERTURBATIONS, type ScenarioSpec } from "../src/synthetic.ts";

const mode = process.argv[2] === "val" ? "val" : "dev";
const [A0, B0] = mode === "dev" ? [201, 301] : [501, 521];
const PAIRS = 20;
const PEAKS: Record<string, { full: number; limited: number }> = { squat: { full: 90, limited: 30 }, "shoulder-abduction": { full: 145, limited: 50 }, marching: { full: 75, limited: 35 } };
const laterality = (ex: string) => (ex === "squat" ? "bilateral" : "alternating") as "bilateral" | "alternating";

async function session(ex: ScenarioSpec["exercise"], peak: number, set: string, fps: number, seed: number, prev: AssessmentRecord | null) {
  const seq = generate({ exercise: ex, fps, speed: "normal", seed, reps: ex === "squat" ? 4 : 8, fixedPeak: peak, perturb: PERTURBATIONS[set] });
  const tr = new ExerciseTracker(getExercise(ex)!, { peakRefinement: true, measurementEpisodes: true });
  const filter = new PoseSmoother({ keepUnsmoothed: true });
  for (const f of seq.frames) tr.update(filter.apply(f));
  const { trials } = trialsFromEpisodes(tr.finish().measurement!.episodes);
  const summaries = summarise(ex, "deg", trials, null);
  const p = protocolFor(ex, { view: "front", laterality: laterality(ex) });
  return makeRecord({
    kind: prev ? "weekly" : "baseline", week: prev ? 1 : 0, createdAt: "2026-12-31T00:00:00Z", exerciseId: ex, protocolId: p.id, protocolHash: await protocolHash(p), engineVersion: "s3d5",
    calibration: { accepted: true, reasons: [], sides: [], turnDeg: 0, view: "front", shoulderToTorso: null }, summaries, evidence: { tier: "SIMULATED", clinicallyValidated: false },
  }, prev);
}
const sd = (xs: number[]) => { const m = xs.reduce((a, b) => a + b, 0) / xs.length; return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, xs.length - 1)); };
const out = [`# Day 5 repeatability (${mode} pairs, seeds ${A0}-${A0 + PAIRS - 1} vs ${B0}-${B0 + PAIRS - 1}; SIMULATED)`, "",
  "| Exercise | Person | Pairs (side values) | SEM deg | MDC95 deg | Insufficient confidence | False change |", "|---|---|---|---|---|---|---|"];
const pooled: Record<string, { diffs: number[]; n: number; fc: number; ic: number }> = {};
for (const ex of ["squat", "shoulder-abduction", "marching"] as ScenarioSpec["exercise"][])
  for (const who of ["full", "limited"] as const) {
    const diffs: number[] = []; let n = 0, fc = 0, ic = 0;
    for (const set of Object.keys(PERTURBATIONS)) for (const fps of [15, 30]) for (let k = 0; k < PAIRS; k++) {
      const a = await session(ex, PEAKS[ex]![who], set, fps, A0 + k, null);
      const b = await session(ex, PEAKS[ex]![who], set, fps, B0 + k, a);
      for (const sa of a.summaries) {
        const sb = b.summaries.find((s) => s.side === sa.side);
        if (sa.usable && sb?.usable && sa.trials >= 3 && sb.trials >= 3 && sa.activeRange && sb.activeRange) diffs.push(sb.activeRange.median - sa.activeRange.median);
      }
      if (mode === "val") for (const v of weeklyVerdicts(a, [b])) { n++; if (v.verdict === "improvement" || v.verdict === "possible deterioration") fc++; if (v.verdict === "insufficient confidence") ic++; }
    }
    const sem = sd(diffs) / Math.SQRT2;
    out.push(`| ${ex} | ${who} | ${diffs.length} | ${sem.toFixed(2)} | ${(1.96 * Math.SQRT2 * sem).toFixed(2)} | ${mode === "val" ? `${ic} of ${n}` : "-"} | ${mode === "val" ? `${fc} of ${n} (${((100 * fc) / Math.max(1, n)).toFixed(1)} %)` : "-"} |`);
    const P = (pooled[ex] ??= { diffs: [], n: 0, fc: 0, ic: 0 }); P.diffs.push(...diffs); P.n += n; P.fc += fc; P.ic += ic;
    console.error(out.at(-1));
  }
out.push("", "## Per exercise, full and limited pooled", "", "| Exercise | Side values | SEM | MDC95 | MDC95 rounded up to 0.5 | False change | Insufficient confidence |", "|---|---|---|---|---|---|---|");
for (const [ex, P] of Object.entries(pooled)) {
  const sem = sd(P.diffs) / Math.SQRT2, mdc = 1.96 * Math.SQRT2 * sem;
  out.push(`| ${ex} | ${P.diffs.length} | ${sem.toFixed(2)} | ${mdc.toFixed(2)} | ${(Math.ceil(mdc * 2) / 2).toFixed(1)} | ${mode === "val" ? `${P.fc} of ${P.n} (${((100 * P.fc) / Math.max(1, P.n)).toFixed(1)} %)` : "-"} | ${mode === "val" ? `${P.ic} of ${P.n}` : "-"} |`);
}
console.log(out.join("\n"));
