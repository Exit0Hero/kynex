/**
 * Sprint 3 Day 3, S3-4 (criteria bench/results/2026-12-31-sprint3-day3/CRITERIA.md). SIMULATED. Arm raise peak error
 * broken into depth, shoulder-centre drift, hidden joints and other, with common random numbers (components mask).
 *   node bench/sprint-3/arm-breakdown.ts [combined|occlusion] [seedFrom-seedTo]
 */
import { PoseSmoother } from "../../lib/motion-experimental/src/filters.ts";
import type { RepRecord } from "../../lib/motion-experimental/src/tracker.ts";
import { generate, PERTURBATIONS, type Perturbations, type Speed } from "../src/synthetic.ts";
import { runPipeline } from "../src/pipeline.ts";
import { matchReps } from "../src/score.ts";

const set = process.argv[2] ?? "combined";
const [s0, s1] = (process.argv[3] ?? "501-540").split("-").map(Number) as [number, number];
const base = PERTURBATIONS[set]!;
type C = NonNullable<Perturbations["components"]>;
const OFF: C = { depth: false, torso: false, hidden: false, other: false };
const variants: Record<string, C> = {
  clean: OFF, depth: { ...OFF, depth: true }, "shoulder-centre drift": { ...OFF, torso: true },
  "hidden joints": { ...OFF, hidden: true }, other: { ...OFF, other: true }, all: { depth: true, torso: true, hidden: true, other: true },
};
const q = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))]! : NaN; };
const err: Record<string, number[]> = {}, byFps: Record<string, number[]> = {};
const found: Record<string, number> = {};
let labelled = 0;
for (const [name, comp] of Object.entries(variants))
  for (const sides of ["alternating", "left"] as const)
    for (const speed of ["slow", "normal", "fast"] as Speed[])
      for (const fps of [15, 30])
        for (let seed = s0; seed <= s1; seed++) {
          const seq = generate({ exercise: "shoulder-abduction", fps, speed, seed, sides, perturb: { ...base, components: comp } });
          const out = runPipeline("shoulder-abduction", seq.frames, { filter: new PoseSmoother({ keepUnsmoothed: true }), peakRefinement: true });
          const recs = out.events.flatMap((e) => (e.type === "rep" || e.type === "partial" ? [e.rep as RepRecord] : []));
          const { pairs } = matchReps(recs as never, seq.labels.reps);
          if (name === "clean") labelled += seq.labels.reps.filter((l) => l.kind !== "none").length;
          for (const [p, l] of pairs) {
            if (l.kind === "none" || typeof l.peakValue !== "number") continue;
            const e = Math.abs((p as unknown as RepRecord).peak - l.peakValue);
            (err[name] ??= []).push(e); (byFps[`${name} ${fps}fps`] ??= []).push(e);
            found[name] = (found[name] ?? 0) + 1;
          }
        }
const mse = (xs: number[]) => xs.reduce((a, b) => a + b * b, 0) / xs.length;
const clean = mse(err.clean!);
const comps = ["depth", "shoulder-centre drift", "hidden joints", "other"];
const excess = Object.fromEntries(comps.map((c) => [c, mse(err[c]!) - clean]));
const sum = comps.reduce((a, c) => a + excess[c]!, 0), total = mse(err.all!) - clean;
const out = [
  `# Arm raise error breakdown, set "${set}", seeds ${s0}-${s1} (SIMULATED)`, "",
  `labelled counted reps per variant: ${labelled}`, "",
  "| Variant | reps matched | median deg | p95 deg | MSE deg^2 | excess over clean | share |", "|---|---|---|---|---|---|---|",
  ...Object.keys(variants).map((v) => {
    const x = err[v]!, ex = v === "clean" ? "" : (mse(x) - clean).toFixed(2), sh = comps.includes(v) ? `${((100 * excess[v]!) / sum).toFixed(1)} %` : "";
    return `| ${v} | ${found[v] ?? 0} | ${q(x, 0.5).toFixed(2)} | ${q(x, 0.95).toFixed(2)} | ${mse(x).toFixed(2)} | ${ex} | ${sh} |`;
  }),
  "", `sum of component excesses ${sum.toFixed(2)}; excess with all on ${total.toFixed(2)}; difference ${((100 * (sum - total)) / total).toFixed(1)} % of the all-on excess (S3-4a: within 10 %)`,
  "", "by frame rate (median / p95 deg, n):",
  ...Object.keys(byFps).sort().map((k) => `- ${k}: ${q(byFps[k]!, 0.5).toFixed(2)} / ${q(byFps[k]!, 0.95).toFixed(2)} (${byFps[k]!.length})`),
];
console.log(out.join("\n"));
