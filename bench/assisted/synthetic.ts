/**
 * P5.1 criterion E2/E3: the injected-error benchmark of bench/multimodel/sim.ts (same generator, seeds, error model),
 * guard + live verification replayed through the real verifier (bench/assisted/harness.ts) with the Phase 2 simulated
 * secondary (sees the true pose; noise 0.006, 10% joints missing, 5% gross errors of 0.12), latency 80-250 ms.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { generate, type Speed } from "../src/synthetic.ts";
import { gauss, rng } from "../src/stats.ts";
import { runPipeline } from "../src/pipeline.ts";
import { aggregate, scoreSequence, type SequenceScore } from "../src/score.ts";
import { AGG_HEADER, AGG_RULE, aggRow } from "../src/report.ts";
import { HOLD_MS, JointJumpGuard } from "../../lib/motion-experimental/src/joint-jump.ts";
import { COCO_TO_MEDIAPIPE } from "../../lib/motion-experimental/src/secondary/adapters.ts";
import type { Point3, PoseFrame } from "../../lib/motion-experimental/src/types.ts";
import { runAssisted } from "./harness.ts";

const ERR: Record<string, number[]> = { squat: [25, 26, 27, 28], "shoulder-abduction": [13, 14, 15, 16] };
const conds: Record<string, { guard: () => JointJumpGuard; verify: boolean }> = {
  "D time-aware guard + bridging": { guard: () => new JointJumpGuard({ adaptive: true }), verify: false },
  "D + live verification": { guard: () => new JointJumpGuard({ adaptive: true }), verify: true },
  "E secondary-assisted + verification": { guard: () => new JointJumpGuard({ adaptive: true, secondaryAssisted: true }), verify: true },
};
const rows: string[] = [], summary: string[] = [];
for (const noErr of [false, true]) for (const [name, c] of Object.entries(conds)) {
  const scores: SequenceScore[] = [];
  let ef = 0, acc = 0, fr = 0, av = 0;
  for (const exercise of ["squat", "shoulder-abduction"] as const) for (const speed of ["slow", "normal", "fast"] as Speed[]) for (const fps of [15, 30]) for (let seed = 101; seed <= 108; seed++) {
    const spec = { exercise, fps, speed, seed };
    const base = generate({ ...spec, perturb: { noise: 0.004 } });
    const clean = generate({ ...spec, perturb: {} });
    const r = rng(spec.seed * 104729 + spec.fps);
    const err = new Map<number, number>();
    const frames = base.frames.map((f) => ({ ...f, image: [...f.image], world: [...f.world] }));
    const dur = frames.at(-1)!.t - frames[0]!.t;
    for (let e = 0; e < (noErr ? 0 : Math.round((dur / 60000) * 4)); e++) {
      const start = r() * dur, len = 300 + 600 * r(), j = ERR[exercise]![Math.floor(r() * 4)]!;
      const mag = 0.06 + 0.08 * r(), ang = r() * 2 * Math.PI, dx = mag * Math.cos(ang), dy = mag * Math.sin(ang);
      frames.forEach((f, k) => {
        if (f.t < start || f.t > start + len) return;
        err.set(k, j);
        f.image[j] = { ...f.image[j]!, x: f.image[j]!.x + dx, y: f.image[j]!.y + dy, visibility: 0.99 };
        f.world[j] = { ...f.world[j]!, x: f.world[j]!.x + dx * 2.4, y: f.world[j]!.y - dy * 2.4, visibility: 0.99 };
      });
    }
    const idx = new Map(frames.map((f, k) => [f, k] as const));
    const sr = rng(seed * 31 + fps);
    const res = await runAssisted(frames, (f) => {
      const truth = clean.frames[idx.get(f)!]!;
      const obs: Point3[] = Array.from({ length: 33 }, () => ({ x: NaN, y: NaN, z: NaN, visibility: 0 }));
      for (const i of COCO_TO_MEDIAPIPE) {
        if (sr() < 0.1) continue;
        const gross = sr() < 0.05 ? 0.12 : 0, a = sr() * 2 * Math.PI;
        obs[i] = { x: truth.image[i]!.x + 0.006 * gauss(sr) + gross * Math.cos(a), y: truth.image[i]!.y + 0.006 * gauss(sr) + gross * Math.sin(a), z: NaN, visibility: 0.85 };
      }
      return obs;
    }, { guard: c.guard, verify: c.verify, latencyMs: 80 + 170 * sr() });
    res.out.forEach((f, k) => { const j = err.get(k); if (j !== undefined) { ef++; if ((f.image[j]!.visibility ?? 0) >= 0.5) acc++; } });
    const pr = runPipeline(exercise, res.out, { trackerOptions: { suspectGraceMs: HOLD_MS } });
    av += pr.trace.filter((p) => Number.isFinite(exercise === "squat" ? p.l : Math.max(p.l, p.r))).length; fr += res.out.length;
    scores.push(scoreSequence(pr, base.labels));
  }
  const label = `${name}${noErr ? " (no errors)" : ""}`;
  rows.push(aggRow(label, aggregate(scores)));
  summary.push(`| ${label} | ${noErr ? "–" : `${(100 * acc / ef).toFixed(1)}% (${acc}/${ef})`} | ${(100 * av / fr).toFixed(1)}% |`);
}
const md = ["# P5.1 synthetic injected errors with live verification replayed (SYNTHETIC)", "", AGG_HEADER, AGG_RULE, ...rows, "", "| Condition | Error frames accepted | Metric available |", "|---|---|---|", ...summary].join("\n");
const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "out");
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, "assisted-synthetic.md"), md + "\n");
console.log(md);
