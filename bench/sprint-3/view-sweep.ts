/**
 * Sprint 3 Day 3, S3-5 (criteria bench/results/2026-12-31-sprint3-day3/CRITERIA.md). SIMULATED. Peak error and reps
 * found by body turn and camera height, for squat, arm raise (alternating) and marching; view limit per exercise.
 *   node bench/sprint-3/view-sweep.ts [--json out.json]
 */
import { writeFileSync } from "node:fs";
import { PoseSmoother } from "../../lib/motion-experimental/src/filters.ts";
import { getExercise } from "../../lib/motion-experimental/src/exercises/index.ts";
import type { RepRecord } from "../../lib/motion-experimental/src/tracker.ts";
import { generate, PERTURBATIONS, type ScenarioSpec } from "../src/synthetic.ts";
import { runPipeline } from "../src/pipeline.ts";
import { matchReps } from "../src/score.ts";

const TURNS = [0, 15, 30, 45, 60, 75, 90], HEIGHTS = ["low", "waist", "high"] as const, SETS = ["noise", "combined"];
const EX: ScenarioSpec["exercise"][] = ["squat", "shoulder-abduction", "marching"];
const q = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))]! : NaN; };
type Cell = { p95: number; median: number; found: number; labelled: number; matched: number };
const cells: Record<string, Cell> = {};
for (const ex of EX) for (const turn of TURNS) for (const h of HEIGHTS) for (const set of SETS) {
  const errs: number[] = []; let labelled = 0;
  for (const fps of [15, 30]) for (let seed = 501; seed <= 520; seed++) {
    const seq = generate({ exercise: ex, fps, speed: "normal", seed, perturb: PERTURBATIONS[set], turn, cameraHeight: h });
    const out = runPipeline(ex, seq.frames, { filter: new PoseSmoother({ keepUnsmoothed: true }), peakRefinement: true });
    const recs = out.events.flatMap((e) => (e.type === "rep" || e.type === "partial" ? [e.rep as RepRecord] : []));
    labelled += seq.labels.reps.filter((l) => l.kind !== "none").length;
    for (const [p, l] of matchReps(recs as never, seq.labels.reps).pairs)
      if (l.kind !== "none" && typeof l.peakValue === "number") errs.push(Math.abs((p as unknown as RepRecord).peak - l.peakValue));
  }
  cells[`${ex}|${turn}|${h}|${set}`] = { p95: q(errs, 0.95), median: q(errs, 0.5), found: errs.length / labelled, labelled, matched: errs.length };
}
const lines: string[] = ["# View sweep (SIMULATED): peak error p95 deg / reps found, by body turn and camera height", ""];
const limits: Record<string, { intended: number; turns: number[]; min: number | null; max: number | null; refused: number[] }> = {};
for (const ex of EX) {
  const intended = getExercise(ex)!.view === "side" ? 90 : 0;
  lines.push(`## ${ex} (intended view ${intended} deg)`, "", `| turn | ${HEIGHTS.flatMap((h) => SETS.map((s) => `${h} ${s}`)).join(" | ")} |`, `|---|${HEIGHTS.flatMap(() => SETS.map(() => "---")).join("|")}|`);
  for (const turn of TURNS) lines.push(`| ${turn} | ${HEIGHTS.flatMap((h) => SETS.map((s) => { const c = cells[`${ex}|${turn}|${h}|${s}`]!; return c.matched ? `${c.p95.toFixed(1)} / ${(100 * c.found).toFixed(0)} %` : `refused (0 / ${c.labelled})`; })).join(" | ")} |`);
  const ok = (turn: number) => HEIGHTS.every((h) => SETS.every((s) => {
    const c = cells[`${ex}|${turn}|${h}|${s}`]!, r = cells[`${ex}|${intended}|waist|${s}`]!;
    return c.matched > 0 && c.p95 <= r.p95 + 2.0 && c.found >= 0.9 * r.found;
  }));
  const order = [...TURNS].sort((a, b) => Math.abs(a - intended) - Math.abs(b - intended));
  const turns: number[] = [];
  for (const t of order) { if (!ok(t)) break; turns.push(t); }
  const refused = TURNS.filter((t) => HEIGHTS.every((h) => SETS.every((s) => cells[`${ex}|${t}|${h}|${s}`]!.matched === 0)));
  limits[ex] = { intended, turns: turns.sort((a, b) => a - b), min: turns.length ? Math.min(...turns) : null, max: turns.length ? Math.max(...turns) : null, refused };
  lines.push("", `**View limit: ${turns.length ? `${limits[ex]!.min}-${limits[ex]!.max} deg body turn` : "none (fails at its own intended view)"}**; refused by the view gate at: ${refused.join(", ") || "none"}`, "");
}
console.log(lines.join("\n"));
const j = process.argv.indexOf("--json");
if (j > 0) writeFileSync(process.argv[j + 1]!, JSON.stringify({ cells, limits }, null, 1));
