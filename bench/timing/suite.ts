/**
 * P4.2 timing robustness (SYNTHETIC): identical trajectories at 5-60 fps and under timing faults, guards B (Phase 2),
 * C (Phase 3 v2), D (Phase 4 time-aware). Smooth movement (false flags) and injected confident errors (same model as
 * bench/multimodel/sim.ts) are reported separately; rep counting with each guard (+ tracker bridging for C and D).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { generate, type Speed } from "../src/synthetic.ts";
import { rng } from "../src/stats.ts";
import { runPipeline } from "../src/pipeline.ts";
import { aggregate, scoreSequence, type SequenceScore } from "../src/score.ts";
import { HOLD_MS, JointJumpGuard } from "../../lib/motion-experimental/src/joint-jump.ts";
import { PoseIntegrity } from "../../artifacts/web/src/lib/pose-integrity.ts";
import type { PoseFrame } from "../../lib/motion-experimental/src/types.ts";

const ERR: Record<string, number[]> = { squat: [25, 26, 27, 28], "shoulder-abduction": [13, 14, 15, 16] };
type Fault = (f: PoseFrame[], r: () => number) => PoseFrame[];
const FAULTS: Record<string, Fault> = {
  none: (f) => f,
  "random drops 30%": (f, r) => f.filter(() => r() >= 0.3),
  "variable intervals (drop 0-2 of 3)": (f, r) => f.filter(() => r() >= 0.45),
  "duplicate timestamps 10%": (f, r) => f.flatMap((x) => (r() < 0.1 ? [x, { ...x }] : [x])),
  "out-of-order 5%": (f, r) => { const o = [...f]; for (let i = 1; i < o.length; i++) if (r() < 0.05) [o[i - 1], o[i]] = [o[i]!, o[i - 1]!]; return o; },
  "short freezes (300 ms every 5 s)": (f) => f.filter((x) => x.t % 5000 >= 300),
  "long freezes (1.5 s every 10 s)": (f) => f.filter((x) => x.t % 10000 >= 1500),
};
const GUARDS: Record<string, () => JointJumpGuard> = { B: () => new JointJumpGuard(), C: () => new JointJumpGuard({ adaptive: "v2" }), D: () => new JointJumpGuard({ adaptive: true }) };

/** Speed change: a slow sequence followed by a fast one (same seed), joined in time. */
function sequence(exercise: "squat" | "shoulder-abduction", fps: number, speed: Speed | "slow->fast", seed: number, inject: boolean) {
  const parts = speed === "slow->fast" ? [generate({ exercise, fps, speed: "slow", seed, perturb: { noise: 0.004 } }), generate({ exercise, fps, speed: "fast", seed, perturb: { noise: 0.004 } })] : [generate({ exercise, fps, speed, seed, perturb: { noise: 0.004 } })];
  const frames: PoseFrame[] = []; const reps = [] as (typeof parts)[number]["labels"]["reps"]; let off = 0;
  for (const p of parts) { for (const f of p.frames) frames.push({ ...f, t: f.t + off, image: [...f.image], world: [...f.world] }); for (const rp of p.labels.reps) reps.push({ ...rp, startMs: rp.startMs + off, peakMs: rp.peakMs + off, endMs: rp.endMs + off }); off = frames.at(-1)!.t + 1000 / fps; }
  const err = new Map<PoseFrame, number>();
  if (inject) {
    const r = rng(seed * 104729 + fps); const dur = frames.at(-1)!.t;
    for (let e = 0; e < Math.round((dur / 60000) * 4); e++) {
      const start = r() * dur, len = 300 + 600 * r(), j = ERR[exercise]![Math.floor(r() * 4)]!;
      const mag = 0.06 + 0.08 * r(), ang = r() * 2 * Math.PI;
      for (const f of frames) if (f.t >= start && f.t <= start + len) { err.set(f, j); f.image[j] = { ...f.image[j]!, x: f.image[j]!.x + mag * Math.cos(ang), y: f.image[j]!.y + mag * Math.sin(ang), visibility: 0.99 }; }
    }
  }
  return { frames, err, labels: { ...parts[0]!.labels, reps } };
}

const rows: string[] = [];
const cases: [string, number, string][] = [];
for (const fps of [5, 10, 15, 20, 25, 30, 60]) cases.push([`${fps} fps`, fps, "none"]);
for (const fault of Object.keys(FAULTS).filter((k) => k !== "none")) cases.push([`30 fps, ${fault}`, 30, fault]);
cases.push(["30 fps, speed change slow->fast", 30, "speed"]);
for (const [label, fps, fault] of cases) {
  const cells: string[] = [];
  for (const g of Object.keys(GUARDS)) {
    let smoothFlag = 0, smoothN = 0, errN = 0, errAcc = 0;
    const scores: SequenceScore[] = [];
    for (const exercise of ["squat", "shoulder-abduction"] as const) for (const speed of (fault === "speed" ? ["slow->fast"] : ["slow", "normal", "fast"]) as (Speed | "slow->fast")[]) for (let seed = 101; seed <= 104; seed++) {
      const r = rng(seed * 31 + fps);
      for (const inject of [false, true]) {
        const s = sequence(exercise, fps, speed, seed, inject);
        const frames = (FAULTS[fault] ?? FAULTS.none!)(s.frames, r);
        const guard = GUARDS[g]!(), integ = new PoseIntegrity();
        const out: PoseFrame[] = [];
        for (const f of frames) {
          const o = guard.apply(integ.apply(f));
          out.push(o.frame);
          if (!inject) { smoothN++; if (o.jumped.length) smoothFlag++; }
          else { const j = s.err.get(f); if (j !== undefined) { errN++; if ((o.frame.image[j]!.visibility ?? 0) >= 0.5) errAcc++; } }
        }
        if (inject) {
          // Rep counting needs increasing time: drop out-of-order/duplicate frames for the tracker only.
          let last = -Infinity; const mono = out.filter((f) => (f.t > last ? ((last = f.t), true) : false));
          scores.push(scoreSequence(runPipeline(exercise, mono, g === "B" ? {} : { trackerOptions: { suspectGraceMs: HOLD_MS } }), s.labels));
        }
      }
    }
    const a = aggregate(scores);
    cells.push(`${(100 * smoothFlag / smoothN).toFixed(1)}% | ${(100 * errAcc / Math.max(1, errN)).toFixed(1)}% | ${(100 * a.recall).toFixed(1)} / ${a.falsePositives} / ${a.interruptions}`);
  }
  rows.push(`| ${label} | ${cells.join(" | ")} |`);
  console.error(label, "done");
}
const md = ["# Timing robustness of the joint-jump guards (SYNTHETIC)", "",
  "Per guard: smooth-movement frames flagged (false flags) | injected-error frames accepted | with injected errors: rep recall % / false reps / interruptions (B without bridging; C and D with tracker bridging).",
  "Squat + arm raise, slow/normal/fast, seeds 101-104; injected errors as bench/multimodel/sim.ts.", "",
  "| Case | B flags | B accepted | B recall/FP/int | C flags | C accepted | C recall/FP/int | D flags | D accepted | D recall/FP/int |",
  "|---|---|---|---|---|---|---|---|---|---|", ...rows].join("\n");
const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "out");
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, "timing-suite.md"), md + "\n");
console.log(md);
