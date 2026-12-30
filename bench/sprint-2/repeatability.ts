/**
 * Sprint 2 Day 7, run 4 (criteria bench/results/2026-12-30-sprint2-day7/CRITERIA.md, rule R-1). SIMULATED.
 * Test-retest of the weekly assessment on a synthetic person whose true range is the same in both sessions: every rep
 * peaks at the same value (generator option fixedPeak), two sessions with different seeds (201-240 against 301-340),
 * squat (3 reps) and shoulder abduction alternating (6 reps, 3 per side), every disturbance set, normal speed, 15 and
 * 30 fps; a full-range person and a limited-range person. Each session goes through the patient pipeline and the
 * assessment engine (trials, summaries, record, compareToBaseline). Reports per exercise and condition:
 *   SEM = SD(difference of the active-range medians) / sqrt 2;  MDC95 = 1.96 x sqrt 2 x SEM;
 *   false-change rate = share of pairs called "beyond-uncertainty" although nothing changed (rule R-1: at most 5 %);
 *   not comparable = pairs where either session gave no usable measurement.
 * Measurement noise only: the person's own day-to-day variation is not in it (needs a physical test-retest study).
 *   node bench/sprint-2/repeatability.ts
 */
import { PoseSmoother } from "../../lib/motion-experimental/src/filters.ts";
import { compareToBaseline, makeRecord, protocolFor, protocolHash, summarise, trialsFrom, type AssessmentRecord, type SideSummary } from "../../lib/motion-experimental/src/assessment/index.ts";
import type { RepRecord } from "../../lib/motion-experimental/src/tracker.ts";
import { generate, PERTURBATIONS, type ScenarioSpec } from "../src/synthetic.ts";
import { runPipeline } from "../src/pipeline.ts";

const PAIRS = 40;
const PEAKS: Record<"squat" | "shoulder-abduction", { full: number; limited: number }> = { squat: { full: 90, limited: 50 }, "shoulder-abduction": { full: 145, limited: 100 } };

async function session(exercise: ScenarioSpec["exercise"], fixedPeak: number, perturb: string, fps: number, seed: number, prev: AssessmentRecord | null) {
  const seq = generate({ exercise, fps, speed: "normal", seed, reps: exercise === "squat" ? 3 : 6, fixedPeak, perturb: PERTURBATIONS[perturb] });
  const out = runPipeline(exercise, seq.frames, { filter: new PoseSmoother({ keepUnsmoothed: true }), peakRefinement: true });
  const recs = out.events.flatMap((e) => (e.type === "rep" || e.type === "partial" ? [e.rep as RepRecord] : []));
  const summaries: SideSummary[] = summarise(exercise, "deg", trialsFrom(recs, null), null);
  const p = protocolFor(exercise, { view: "front", laterality: exercise === "squat" ? "bilateral" : "alternating" });
  return makeRecord({
    kind: prev ? "weekly" : "baseline", week: prev ? 1 : 0, createdAt: "2026-12-30T00:00:00Z", exerciseId: exercise, protocolId: p.id, protocolHash: await protocolHash(p), engineVersion: "day7",
    calibration: { accepted: true, reasons: [], sides: [], turnDeg: 0, view: "front", shoulderToTorso: null }, summaries, evidence: { tier: "SIMULATED", clinicallyValidated: false },
  }, prev);
}

const sd = (xs: number[]) => { const m = xs.reduce((a, b) => a + b, 0) / xs.length; return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, xs.length - 1)); };
const lines = ["| Exercise | Person | Disturbance | fps | Pairs compared | SEM (deg) | MDC95 (deg) | Band used (median, deg) | False 'beyond' | Not comparable |", "|---|---|---|---|---|---|---|---|---|---|"];
const total: Record<string, { pairs: number; fc: number; nc: number; diffs: number[] }> = {};
for (const exercise of ["squat", "shoulder-abduction"] as const)
  for (const who of ["full", "limited"] as const)
    for (const perturb of Object.keys(PERTURBATIONS))
      for (const fps of [15, 30]) {
        const diffs: number[] = [], bands: number[] = []; let fc = 0, nc = 0, n = 0;
        for (let i = 0; i < PAIRS; i++) {
          const a = await session(exercise, PEAKS[exercise][who], perturb, fps, 201 + i, null);
          const b = await session(exercise, PEAKS[exercise][who], perturb, fps, 301 + i, a);
          for (const s of compareToBaseline(a, b).sides) {
            n++;
            if (s.verdict === "not-comparable") { nc++; continue; }
            if (s.verdict === "beyond-uncertainty") fc++;
            diffs.push(s.delta.activeRange!); bands.push(s.uncertainty!);
          }
        }
        const sem = diffs.length > 1 ? sd(diffs) / Math.SQRT2 : NaN;
        const band = bands.length ? [...bands].sort((x, y) => x - y)[bands.length >> 1]! : NaN;
        lines.push(`| ${exercise} | ${who} (${PEAKS[exercise][who]} deg) | ${perturb} | ${fps} | ${n} | ${sem.toFixed(2)} | ${(1.96 * Math.SQRT2 * sem).toFixed(2)} | ${band.toFixed(1)} | ${fc} (${(100 * fc / Math.max(1, n - nc)).toFixed(1)} %) | ${nc} |`);
        const k = `${exercise} ${who}`; const t = (total[k] ??= { pairs: 0, fc: 0, nc: 0, diffs: [] }); t.pairs += n; t.fc += fc; t.nc += nc; t.diffs.push(...diffs);
        console.error(lines[lines.length - 1]);
      }
const sum = ["| Exercise and person | Side comparisons | SEM (deg) | MDC95 (deg) | False 'beyond' (R-1 limit 5 %) | Not comparable |", "|---|---|---|---|---|---|",
  ...Object.entries(total).map(([k, t]) => { const sem = sd(t.diffs) / Math.SQRT2; return `| ${k} | ${t.pairs} | ${sem.toFixed(2)} | ${(1.96 * Math.SQRT2 * sem).toFixed(2)} | ${t.fc} (${(100 * t.fc / Math.max(1, t.pairs - t.nc)).toFixed(1)} %) | ${t.nc} |`; })];
console.log(["# Repeatability and minimum detectable change (SIMULATED; measurement noise only)", "", "## Summary", "", ...sum, "", "## By condition", "", ...lines].join("\n"));
