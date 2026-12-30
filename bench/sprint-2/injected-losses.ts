// Sprint 2 Day 5: tracking losses inserted into the 65 real clips (definition of 29 Dec,
// bench/results/2026-12-29-whole-rep/RESULT-solo-interruptions.md). Every second counted rep of the Sprint 1 baseline
// run has its frames blanked from pos (share of the rep) for ms; the other counted reps are its clean neighbours.
//   node bench/sprint-2/injected-losses.ts [NAME=VALUE ...] [--out dir]
// NAME=VALUE pairs are passed to eval-videos as environment (e.g. WR=2 LOSS_RECOVERY=1). Reports, per (pos, ms):
// interrupted reps kept, clean reps kept, invented reps (counted reps matching no baseline rep).
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const BASE = process.env.KYNEX_BASELINE ?? "C:/Users/kanch/kynex-lab/baselines/sprint-1-471ffd50";
const DATA = process.env.KYNEX_DATA ?? "C:/Users/kanch/kynex-lab/data";
const args = process.argv.slice(2);
const oi = args.indexOf("--out");
const OUT = oi >= 0 ? args[oi + 1]! : `${process.env.TEMP ?? "/tmp"}/kynex-injected`;
const env: Record<string, string> = {};
for (const a of args.filter((_, i) => i !== oi && i !== oi + 1)) { const [k, v] = a.split("="); env[k!] = v ?? ""; }
mkdirSync(OUT, { recursive: true });

type Pred = { startMs: number; endMs: number; full: boolean };
type Clip = { id: string; predictions: Pred[] };
const spans = `${BASE}/ref/clips-before.json`;
const base = JSON.parse(readFileSync(spans, "utf8")) as Clip[];
const overlap = (a: Pred, b: Pred) => Math.min(a.endMs, b.endMs) - Math.max(a.startMs, b.startMs);

const POS = [["start", 0.1], ["middle", 0.5], ["end", 0.9]] as const;
const MS = [100, 300, 600, 1500];
const rows: { pos: string; ms: number; interrupted: number; interruptedOf: number; clean: number; cleanOf: number; invented: number }[] = [];
for (const [pname, pos] of POS) for (const ms of MS) {
  const md = `${OUT}/inj-${pname}-${ms}.md`;
  execFileSync(process.execPath, ["bench/camera/eval-videos.ts", `${DATA}/poses-gpu-full`, `${BASE}/ref/map-all.tsv`, md, "bench/results/2026-12-20-drive-dataset/labels.tsv"],
    { cwd: ROOT, env: { ...process.env, ...env, INJECT: JSON.stringify({ spans, pos, ms }) }, stdio: ["ignore", "ignore", "ignore"] });
  const run = JSON.parse(readFileSync(md.replace(/\.md$/, ".json"), "utf8")) as Clip[];
  let interrupted = 0, interruptedOf = 0, clean = 0, cleanOf = 0, invented = 0;
  for (const b of base) {
    const ref = b.predictions.filter((p) => p.full);
    const got = (run.find((c) => c.id === b.id)?.predictions ?? []).filter((p) => p.full);
    const used = new Set<number>();
    ref.forEach((r, k) => {
      const hit = got.findIndex((g, gi) => !used.has(gi) && overlap(g, r) > 0);
      if (hit >= 0) used.add(hit);
      if (k % 2 === 1) { interruptedOf++; if (hit >= 0) interrupted++; } else { cleanOf++; if (hit >= 0) clean++; }
    });
    invented += got.length - used.size;
  }
  rows.push({ pos: pname, ms, interrupted, interruptedOf, clean, cleanOf, invented });
  console.error(`${pname} ${ms}: interrupted ${interrupted}/${interruptedOf} clean ${clean}/${cleanOf} invented ${invented}`);
}
const sum = (k: "interrupted" | "interruptedOf" | "clean" | "cleanOf" | "invented") => rows.reduce((s, r) => s + r[k], 0);
const shortRows = rows.filter((r) => r.ms < 1500);
const lines = [`# Injected losses, ${JSON.stringify(env)}`, "", "| Loss at | Length | Interrupted kept | Clean kept | Invented |", "|---|---|---|---|---|",
  ...rows.map((r) => `| ${r.pos} | ${r.ms} ms | ${r.interrupted}/${r.interruptedOf} | ${r.clean}/${r.cleanOf} | ${r.invented} |`), "",
  `Short losses (< 1.5 s): interrupted reps discarded ${shortRows.reduce((s, r) => s + r.interruptedOf - r.interrupted, 0)} of ${shortRows.reduce((s, r) => s + r.interruptedOf, 0)}; clean reps lost ${shortRows.reduce((s, r) => s + r.cleanOf - r.clean, 0)}; invented ${shortRows.reduce((s, r) => s + r.invented, 0)}.`,
  `All lengths: invented ${sum("invented")}.`];
writeFileSync(`${OUT}/INJECTED.md`, lines.join("\n") + "\n");
console.log(lines.join("\n"));
