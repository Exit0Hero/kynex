/**
 * Sprint 2 Day 7, run 3 (criteria bench/results/2026-12-30-sprint2-day7/CRITERIA.md). RECORDED VIDEO, development clips
 * (the 8 locked clips are exposed: SPLITS.md). Every combination of IA, WR, LR and RR (16), plus SU and CR alone, through
 * bench/camera/eval-videos.ts on the 65 clips, compared with the Sprint 1 baseline run (clips-before.json): exact counts,
 * total count error, false reps on the 14 no-exercise clips, and per counted baseline rep (matched by more than half
 * overlap) whether it was discarded, changed side or had its start or end moved, plus new reps.
 *   node bench/sprint-2/clip-combos.ts <out-dir>
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const OUT = process.argv[2] ?? "bench/out/clip-combos";
mkdirSync(OUT, { recursive: true });
const D = process.env.KYNEX_DATA ?? "C:/Users/kanch/kynex-lab/data", B = process.env.KYNEX_BASELINE ?? "C:/Users/kanch/kynex-lab/baselines/sprint-1-471ffd50";
const MAP = `${B}/ref/map-all.tsv`, LABELS = "bench/results/2026-12-20-drive-dataset/labels.tsv";
type Pred = { startMs: number; endMs: number; full: boolean; side: string | null };
type Row = { id: string; label: number | null; countErr: number | null; full: number; predictions: Pred[] };
const base = JSON.parse(readFileSync(`${B}/ref/clips-before.json`, "utf8")) as Row[];

const feat = { IA: { ANCHOR: "1", ANCHOR_AXIS: "sideways" }, WR: { WR: "2" }, LR: { GUARDS: "subject,integrity,swaprestore" }, RR: { OPTS: { reacquiredReference: true } } } as const;
const runs: { name: string; env: Record<string, string> }[] = [];
for (let b = 0; b < 16; b++) {
  const on = (["IA", "WR", "LR", "RR"] as const).filter((_, i) => b & (1 << i));
  const env: Record<string, string> = {};
  for (const k of on) for (const [n, v] of Object.entries(feat[k])) env[n] = typeof v === "string" ? v : JSON.stringify(v);
  runs.push({ name: on.length ? on.join("+") : "all off", env });
}
runs.push({ name: "SU", env: { OPTS: JSON.stringify({ sideModeUnassessed: true }) } }, { name: "CR", env: { OPTS: JSON.stringify({ repLocalReference: "steadiest" }) } });

const lines = ["| Combination | Exact (of 36) | Total count error | False reps (14 no-exercise clips) | Full reps counted | Baseline reps discarded | Side changes | New reps | Reps with moved start or end (>0.4 s) |", "|---|---|---|---|---|---|---|---|---|"];
for (const r of runs) {
  const file = `${OUT}/${r.name.replace(/\+/g, "-").replace(/ /g, "")}.md`;
  execFileSync("node", ["bench/camera/eval-videos.ts", `${D}/poses-gpu-full`, MAP, file, LABELS], { env: { ...process.env, ...r.env }, stdio: "ignore" });
  const rows = JSON.parse(readFileSync(file.replace(/\.md$/, ".json"), "utf8")) as Row[];
  const lab = rows.filter((x) => x.label !== null);
  const exact = lab.filter((x) => x.countErr === 0).length, err = lab.reduce((s, x) => s + Math.abs(x.countErr!), 0);
  const fp = rows.filter((x) => x.label === 0).reduce((s, x) => s + x.full, 0), full = rows.reduce((s, x) => s + x.full, 0);
  let disc = 0, side = 0, added = 0, moved = 0;
  for (const x of rows) {
    const b0 = base.find((y) => y.id === x.id)!;
    const bf = b0.predictions.filter((p) => p.full), nf = x.predictions.filter((p) => p.full);
    const near = (p: Pred, q: Pred) => Math.min(p.endMs, q.endMs) - Math.max(p.startMs, q.startMs) > 0.5 * Math.min(p.endMs - p.startMs, q.endMs - q.startMs);
    for (const p of bf) { const q = nf.find((n) => near(n, p)); if (!q) disc++; else { if (q.side !== p.side) side++; if (Math.abs(q.startMs - p.startMs) > 400 || Math.abs(q.endMs - p.endMs) > 400) moved++; } }
    added += nf.filter((n) => !bf.some((p) => near(n, p))).length;
  }
  lines.push(`| ${r.name} | ${exact} | ${err} | ${fp} | ${full} | ${disc} | ${side} | ${added} | ${moved} |`);
  console.error(lines[lines.length - 1]);
}
writeFileSync(`${OUT}/README.md`, `# 65 development clips, every combination (RECORDED VIDEO; hand counts; Sprint 1 baseline 28/36, error 24, 0 false reps)\n\n${lines.join("\n")}\n`);
console.log(lines.join("\n"));
