// Reproducible camera baseline (directive section 9, 28 Dec 2026). Runs the two existing benchmarks with the patient
// defaults and appends one machine-readable row to bench/results/history.jsonl:
//   1. RECORDED VIDEO: the labelled drive-dataset clips (eval-videos.ts, GPU Full landmarks; labels are count annotations
//      made before any engine output, not time-stamped human reps, so event-level precision/recall is NOT measured);
//   2. SYNTHETIC: the 2,160 generated sequences (run-synthetic.ts; generator labels, not real-world accuracy).
//
//   node bench/camera/baseline.ts [poses dir, default ../data/poses-gpu-full] [--no-write]
//
// The landmark files are private and stay outside git; only the summary numbers are committed.
import { execFileSync } from "node:child_process";
import { appendFileSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gitCommit } from "../src/meta.ts";
import { EXPERIMENTAL_SWITCHES } from "../../artifacts/web/src/lib/camera-switches.ts";

const repo = fileURLToPath(new URL("../../", import.meta.url));
const args = process.argv.slice(2);
const write = !args.includes("--no-write");
const poses = args.find((a) => !a.startsWith("--")) ?? join(repo, "../data/poses-gpu-full");
const ds = join(repo, "bench/results/2026-12-20-drive-dataset");
const tmp = mkdtempSync(join(tmpdir(), "kynex-baseline-"));
writeFileSync(join(tmp, "map.tsv"), readFileSync(join(ds, "map.tsv"), "utf8") + "\n" + readFileSync(join(ds, "map-neg.tsv"), "utf8"));

const node = (script: string, a: string[]) => execFileSync(process.execPath, [join(repo, script), ...a], { cwd: repo, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] });

node("bench/camera/eval-videos.ts", [poses, join(tmp, "map.tsv"), join(tmp, "clips.md"), join(ds, "labels.tsv")]);
const clips = JSON.parse(readFileSync(join(tmp, "clips.json"), "utf8")) as { id: string; split: string; full: number; partial: number; label: number | null; countErr: number | null; placed: boolean; coverage?: { assessableShare: number } }[];
const lab = clips.filter((c) => c.label !== null);
const neg = clips.filter((c) => c.split === "neg");
const perExercise: Record<string, { clips: number; exact: number; absErr: number }> = {};
for (const c of lab.filter((x) => x.split !== "neg")) {
  const ex = (c as { exercise?: string }).exercise ?? "?";
  const e = (perExercise[ex] ??= { clips: 0, exact: 0, absErr: 0 });
  e.clips++; if (c.countErr === 0) e.exact++; e.absErr += Math.abs(c.countErr!);
}
const shares = clips.map((c) => c.coverage?.assessableShare).filter((x): x is number => x !== undefined).sort((a, b) => a - b);

// Patient settings: measurement smoother keeping unsmoothed landmarks + rep peak refinement (on for every patient).
const syn = node("bench/run-synthetic.ts", ["--filter", "experimental-refined"]);
const all = syn.split("\n").find((l) => l.startsWith("| ALL"))?.split("|").map((s) => s.trim()) ?? [];

const row = {
  date: new Date().toISOString(),
  commit: gitCommit(repo),
  device: `${process.platform}-${process.arch}`, runtime: `node ${process.version}`, browser: "none (offline replay)",
  switches: EXPERIMENTAL_SWITCHES,
  recorded: {
    tier: "RECORDED VIDEO (count labels annotated before engine output; not human-timed reps)",
    dataset: "bench/results/2026-12-20-drive-dataset (map.tsv + map-neg.tsv, labels.tsv); landmarks GPU Full",
    clips: clips.length, labelled: lab.length, labelledReps: lab.reduce((s, c) => s + c.label!, 0),
    exact: lab.filter((c) => c.countErr === 0).length, absCountError: lab.reduce((s, c) => s + Math.abs(c.countErr!), 0),
    negativeClips: neg.length, falseRepsOnNegatives: neg.reduce((s, c) => s + c.full, 0),
    neverPlaced: clips.filter((c) => !c.placed).length,
    assessableShareMedian: shares.length ? shares[shares.length >> 1] : null,
    perExercise,
  },
  synthetic: { tier: "SYNTHETIC (generator labels)", dataset: "seeds 101-110", config: "patient (experimental-refined)", sequences: Number(all[2]), precision: all[3], recall: all[4], falsePositives: Number(all[5]), missed: Number(all[6]), fullOkPct: Number(all[8]), peakErrMedP95: all[10], lagMedP95Ms: all[12] },
  targets: { note: "proposed engineering targets (directive section 10), not clinical criteria", precisionPct: 95, recallPct: 95, falseRepsOnNegatives: 0 },
  limitations: "No time-stamped human rep annotations: event-level precision/recall on real video is not measurable yet. Exact-count share is a proxy.",
};
console.log(JSON.stringify(row, null, 1));
if (write) appendFileSync(join(repo, "bench/results/history.jsonl"), JSON.stringify(row) + "\n");
