/**
 * Synthetic suite: every exercise x speed x frame rate x perturbation x seed, through the experimental tracker with a
 * chosen landmark filter. Writes bench/out/<name>.json and .md.
 *
 *   node bench/run-synthetic.ts [--filter experimental|none] [--exercise squat,shoulder-abduction]
 *     [--fps 10,15,20,25,30,60] [--speed slow,normal,fast] [--perturb clean,noise,spikes,irregular,occlusion,combined]
 *     [--seeds 101-110] [--name my-run]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PoseSmoother } from "../lib/motion-experimental/src/filters.ts";
import { EXTRA_PERTURBATIONS, generate, PERTURBATIONS, type ScenarioSpec, type Speed } from "./src/synthetic.ts";
import { runPipeline, type FrameFilter } from "./src/pipeline.ts";
import { aggregate, scoreSequence, type SequenceScore } from "./src/score.ts";
import { nodeMeta } from "./src/meta.ts";
import { AGG_HEADER, AGG_RULE, aggRow, metaBlock } from "./src/report.ts";

const args = new Map<string, string>();
for (let i = 2; i < process.argv.length; i += 2) args.set(process.argv[i]!.replace(/^--/, ""), process.argv[i + 1] ?? "");
const list = (k: string, d: string) => (args.get(k) ?? d).split(",").filter(Boolean);
const seedsArg = args.get("seeds") ?? "101-110";
const [s0, s1] = seedsArg.split("-").map(Number);
const seeds = Array.from({ length: (s1 ?? s0!) - s0! + 1 }, (_, i) => s0! + i);
const filterName = args.get("filter") ?? "experimental";
const engine = (args.get("engine") ?? "experimental") as "original" | "experimental";
const swapGuard = args.get("swap-guard") === "1";
const swapRestore = args.get("swap-restore") === "1";
const wholeRep = args.get("whole-rep") === "1";
// Sprint 3: extra tracker options as JSON (e.g. {"measurementEpisodes":true}); absent = unchanged.
const trackerOptions = args.get("tracker-opts") ? (JSON.parse(args.get("tracker-opts")!) as Record<string, unknown>) : undefined;
const sides = (args.get("sides") ?? "alternating") as "alternating" | "left";
const ALL_P = { ...PERTURBATIONS, ...EXTRA_PERTURBATIONS };
// experimental-refined: the engine's smoother keeping unsmoothed landmarks + tracker rep peak refinement.
const refine = filterName === "experimental-refined";
const makeFilter = (): FrameFilter | null | undefined =>
  filterName === "none" ? null : engine === "original" ? undefined : new PoseSmoother(refine ? { keepUnsmoothed: true } : {});

const rows: { key: string; scores: SequenceScore[] }[] = [];
const all: SequenceScore[] = [];
for (const exercise of list("exercise", "squat,shoulder-abduction") as ScenarioSpec["exercise"][])
  for (const perturb of list("perturb", Object.keys(PERTURBATIONS).join(",")))
    for (const speed of list("speed", "slow,normal,fast") as Speed[])
      for (const fps of list("fps", "10,15,20,25,30,60").map(Number)) {
        const scores: SequenceScore[] = [];
        for (const seed of seeds) {
          const seq = generate({ exercise, fps, speed, seed, perturb: ALL_P[perturb], ...(sides === "left" ? { sides } : {}) });
          const out = runPipeline(exercise, seq.frames, { filter: makeFilter(), peakRefinement: refine, engine, swapGuard, swapRestore, wholeRep, ...(trackerOptions ? { trackerOptions } : {}) });
          scores.push(scoreSequence(out, seq.labels));
        }
        rows.push({ key: `${exercise} ${perturb} ${speed} ${fps}fps`, scores });
        all.push(...scores);
      }

const meta = nodeMeta({ engine, pipeline: `engine=${engine} filter=${filterName}`, dataset: `synthetic seeds ${seedsArg}`, switches: { measurementSmoothing: filterName !== "none", repPeakRefinement: refine, limbSwapGuard: swapGuard, limbSwapRestore: swapRestore, wholeRep, sides } });
const name = args.get("name") ?? `synthetic-${filterName}`;
const outDir = join(dirname(fileURLToPath(import.meta.url)), "out");
mkdirSync(outDir, { recursive: true });
const md = [`# Synthetic benchmark: ${name}`, "", metaBlock(meta), "", AGG_HEADER, AGG_RULE, aggRow("ALL", aggregate(all)), ...rows.map((r) => aggRow(r.key, aggregate(r.scores)))].join("\n");
writeFileSync(join(outDir, `${name}.md`), md + "\n");
writeFileSync(join(outDir, `${name}.json`), JSON.stringify({ meta, overall: aggregate(all), rows: rows.map((r) => ({ key: r.key, ...aggregate(r.scores) })) }, null, 1));
console.log(md.split("\n").slice(0, 12).join("\n"));
console.log(`\n${rows.length} rows written to bench/out/${name}.md`);
