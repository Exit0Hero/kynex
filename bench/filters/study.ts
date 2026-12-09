/**
 * Measurement-filter study. Protocol (fixed before any evaluation run):
 *
 * 1. TUNING set: seeds 1-4; squat and shoulder abduction; slow/normal/fast; 15 and 30 fps; perturbations noise, spikes,
 *    irregular, occlusion. Each filter family's parameters are chosen by grid search on this set only, minimising
 *      J = |peak error| mean (deg) + 0.05 x lag median (ms) + 2 x stationary metric SD (deg)
 *          + 100 x (1 - recall) + 100 x (1 - precision) + 30 x (1 - full accuracy) + 30 x (1 - partial accuracy)
 *    (100 ms of lag weighs like 5 deg of peak error; 1 deg of still jitter like 2 deg of peak error).
 * 2. EVALUATION set: seeds 101-108, all of 10/15/20/25/30/60 fps, all speeds, all perturbations including "combined"
 *    (never seen in tuning; higher noise). Reported per filter overall and per condition.
 * Evidence: SYNTHETIC only. A filter is a candidate for the engine only if it also wins on recordings with reference
 * labels and passes a physical check; synthetic results alone never select it.
 *
 *   node bench/filters/study.ts tune <family>     # family: oneEuro | oneEuroConf | velocity | kalman
 *   node bench/filters/study.ts eval              # needs out/tune-*.json for every family
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { generate, PERTURBATIONS, type ScenarioSpec, type Sequence, type Speed } from "../src/synthetic.ts";
import { runPipeline, type FrameFilter } from "../src/pipeline.ts";
import { aggregate, scoreSequence, type Aggregate, type SequenceScore } from "../src/score.ts";
import { mean } from "../src/stats.ts";
import { nodeMeta } from "../src/meta.ts";
import { AGG_HEADER, AGG_RULE, aggRow, metaBlock } from "../src/report.ts";
import { currentOneEuro, kalmanCV, oneEuro, raw, velocityAdaptive, type KalmanParams, type OneEuroParams, type VelocityParams } from "./filters.ts";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "out");
mkdirSync(OUT, { recursive: true });
const EX: ScenarioSpec["exercise"][] = ["squat", "shoulder-abduction"];
const SPEEDS: Speed[] = ["slow", "normal", "fast"];

function specs(seeds: number[], fps: number[], perturb: string[]): { spec: ScenarioSpec; cell: string }[] {
  const out: { spec: ScenarioSpec; cell: string }[] = [];
  for (const exercise of EX) for (const pn of perturb) for (const speed of SPEEDS) for (const f of fps) for (const seed of seeds)
    out.push({ spec: { exercise, fps: f, speed, seed, perturb: PERTURBATIONS[pn] }, cell: `${exercise}|${pn}|${speed}|${f}` });
  return out;
}

export function objective(a: Aggregate, scores: SequenceScore[]): number {
  const absErr = mean(scores.flatMap((s) => s.peakErr.map(Math.abs)));
  return absErr + 0.05 * (a.lagMedianMs ?? 0) + 2 * (a.stillMetricSd ?? 0) + 100 * (1 - a.recall) + 100 * (1 - a.precision) + 30 * (1 - a.fullAcc) + 30 * (1 - a.partialAcc);
}

function evaluate(seqs: Sequence[], make: () => FrameFilter | null): SequenceScore[] {
  return seqs.map((s) => scoreSequence(runPipeline(s.spec.exercise, s.frames, { filter: make() }), s.labels));
}

type Family = "oneEuro" | "oneEuroConf" | "velocity" | "kalman";
type Cand = { name: string; params: unknown; make: () => FrameFilter };

function grid(family: Family): Cand[] {
  const c: Cand[] = [];
  if (family === "oneEuro")
    for (const minCutoff of [0.5, 1, 2, 3]) for (const beta of [0.5, 2, 5, 15, 40]) {
      const p: OneEuroParams = { minCutoff, beta };
      c.push({ name: `oe mc${minCutoff} b${beta}`, params: p, make: () => oneEuro(p) });
    }
  if (family === "oneEuroConf") {
    const base = JSON.parse(readFileSync(join(OUT, "tune-oneEuro.json"), "utf8")).best.params as OneEuroParams;
    for (const confPower of [0, 1, 2]) for (const gate of [0, 4, 8]) {
      if (!confPower && !gate) continue;
      const p: OneEuroParams = { ...base, confPower, gate };
      c.push({ name: `oe+conf${confPower} gate${gate}`, params: p, make: () => oneEuro(p) });
    }
  }
  if (family === "velocity")
    for (const fMin of [0.5, 1, 2]) for (const fMax of [4, 8, 16]) for (const cc of [2, 4]) {
      const p: VelocityParams = { fMin, fMax, c: cc };
      c.push({ name: `vel ${fMin}-${fMax} c${cc}`, params: p, make: () => velocityAdaptive(p) });
    }
  if (family === "kalman")
    for (const q of [2, 8, 30, 100]) for (const r of [0.005, 0.015, 0.04]) for (const gate of [0, 4]) {
      const p: KalmanParams = { q, r, gate };
      c.push({ name: `kf q${q} r${r} g${gate}`, params: p, make: () => kalmanCV(p) });
    }
  return c;
}

const [phase, family] = process.argv.slice(2);
if (phase === "tune") {
  const seqs = specs([1, 2, 3, 4], [15, 30], ["noise", "spikes", "irregular", "occlusion"]).map((x) => generate(x.spec));
  const results: { name: string; params: unknown; J: number; agg: Aggregate }[] = [];
  for (const cand of grid(family as Family)) {
    const scores = evaluate(seqs, cand.make);
    const agg = aggregate(scores);
    results.push({ name: cand.name, params: cand.params, J: objective(agg, scores), agg });
    console.log(`${cand.name.padEnd(28)} J ${objective(agg, scores).toFixed(2)}  recall ${(100 * agg.recall).toFixed(1)} full ${(100 * agg.fullAcc).toFixed(1)} partial ${(100 * agg.partialAcc).toFixed(1)} |err| med ${agg.peakAbsMedian.toFixed(2)} lag ${agg.lagMedianMs} still ${agg.stillMetricSd?.toFixed(2)}`);
  }
  results.sort((a, b) => a.J - b.J);
  writeFileSync(join(OUT, `tune-${family}.json`), JSON.stringify({ family, sequences: seqs.length, best: results[0], all: results }, null, 1));
  console.log(`best ${results[0]!.name} J ${results[0]!.J.toFixed(2)}`);
} else if (phase === "eval") {
  const tuned = (f: Family) => existsSync(join(OUT, `tune-${f}.json`)) ? JSON.parse(readFileSync(join(OUT, `tune-${f}.json`), "utf8")).best as { name: string; params: unknown } : null;
  const filters: { label: string; params: unknown; make: () => FrameFilter | null }[] = [
    { label: "unfiltered", params: null, make: () => raw() },
    { label: "current One Euro (engine)", params: { minCutoff: 1.2, beta: 0.05, units: "per coordinate unit" }, make: () => currentOneEuro() },
  ];
  const add = (f: Family, label: string, mk: (p: unknown) => FrameFilter) => {
    const b = tuned(f);
    if (b) filters.push({ label: `${label} (${b.name})`, params: b.params, make: () => mk(b.params) });
    else console.log(`skipped ${f}: not tuned yet (run: tune ${f})`);
  };
  add("oneEuro", "tuned One Euro", (p) => oneEuro(p as OneEuroParams));
  add("oneEuroConf", "confidence-aware One Euro", (p) => oneEuro(p as OneEuroParams));
  add("velocity", "velocity-adaptive", (p) => velocityAdaptive(p as VelocityParams));
  add("kalman", "Kalman CV", (p) => kalmanCV(p as KalmanParams));
  const only = process.argv[3];
  const list = specs([101, 102, 103, 104, 105, 106, 107, 108], [10, 15, 20, 25, 30, 60], Object.keys(PERTURBATIONS));
  const res: Record<string, { overall: Aggregate; cells: Record<string, SequenceScore[]> }> = {};
  for (const flt of filters) {
    if (only && !only.split(",").some((o) => flt.label.startsWith(o))) continue;
    const cells: Record<string, SequenceScore[]> = {};
    for (const { spec, cell } of list) {
      const s = generate(spec);
      (cells[cell] ??= []).push(scoreSequence(runPipeline(spec.exercise, s.frames, { filter: flt.make() }), s.labels));
    }
    res[flt.label] = { overall: aggregate(Object.values(cells).flat()), cells };
    console.log(aggRow(flt.label, res[flt.label]!.overall));
  }
  const by = (label: string, key: (cell: string) => string) => {
    const g: Record<string, SequenceScore[]> = {};
    for (const [cell, sc] of Object.entries(res[label]!.cells)) (g[key(cell)] ??= []).push(...sc);
    return g;
  };
  const meta = nodeMeta({ pipeline: "filter study (6 filters)", dataset: "synthetic eval seeds 101-108", switches: {} });
  const md: string[] = [`# Measurement filter study: evaluation`, "", metaBlock(meta), "", "Parameters chosen on tuning seeds 1-4 only (see study.ts header).", "", "## Overall", "", AGG_HEADER, AGG_RULE];
  for (const l of Object.keys(res)) md.push(aggRow(l, res[l]!.overall));
  for (const [title, key] of [["By perturbation", (c: string) => c.split("|")[1]!], ["By speed", (c: string) => c.split("|")[2]!], ["By frame rate", (c: string) => `${c.split("|")[3]} fps`], ["By exercise", (c: string) => c.split("|")[0]!]] as const) {
    md.push("", `## ${title}`, "", AGG_HEADER, AGG_RULE);
    for (const l of Object.keys(res)) for (const [k, sc] of Object.entries(by(l, key))) md.push(aggRow(`${k} · ${l}`, aggregate(sc)));
  }
  const name = only ? `filter-eval-${only.replace(/\W+/g, "_").slice(0, 40)}` : "filter-eval";
  writeFileSync(join(OUT, `${name}.md`), md.join("\n") + "\n");
  writeFileSync(join(OUT, `${name}.json`), JSON.stringify({ meta, filters: filters.map((f) => ({ label: f.label, params: f.params })), overall: Object.fromEntries(Object.entries(res).map(([k, v]) => [k, v.overall])) }, null, 1));
  console.log(`written out/${name}.md`);
} else {
  console.log("usage: study.ts tune <oneEuro|oneEuroConf|velocity|kalman> | eval [filter-label-prefix]");
}
