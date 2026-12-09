/**
 * Adaptive secondary-model verification: end-to-end SYNTHETIC simulation on identical input.
 *
 * Assumptions (stated, not measured; they decide the result):
 *  - Primary "confident errors": episodes (4 per minute, 300-900 ms) in which one measured joint (squat: a knee or
 *    ankle; arm raise: an elbow or wrist) is placed 0.06-0.14 image units away (world x 2.4 m/unit) while the primary
 *    still reports visibility 0.99. On top: the usual landmark noise.
 *  - Secondary model: sees the true pose (independent of the primary's error) with noise 0.006, misses 10% of joints,
 *    places 5% of joints grossly wrong (0.12), latency 80-250 ms, 2D only.
 * Pipelines compared on the same frames:
 *  B  consolidated experimental: PoseIntegrity (on by default in the experimental engine) -> smoother -> tracker
 *  D  B + adaptive orchestration (low-confidence and anatomy triggers) + veto-only arbitration
 *  Da D + low-rate audit switch
 *  G  B + joint jump guard (primary-only, no second model)
 *  GD G + adaptive orchestration triggered by the guard's flags + veto-only arbitration
 *  G2 Phase 3 adaptive joint-jump guard (JointJumpGuard({ adaptive: true }))
 *  G2T G2 + tracker bridging of guard-suspect joints (TrackerOptions.suspectGraceMs = HOLD_MS)
 *  G3 Phase 4 time-aware guard (JointJumpGuard({ adaptive: true }); G2 is now { adaptive: "v2" })
 *  G3T G3 + tracker bridging
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { generate, type ScenarioSpec, type Speed } from "../src/synthetic.ts";
import { runPipeline } from "../src/pipeline.ts";
import { aggregate, scoreSequence, type SequenceScore } from "../src/score.ts";
import { gauss, rng } from "../src/stats.ts";
import { AGG_HEADER, AGG_RULE, aggRow, metaBlock } from "../src/report.ts";
import { nodeMeta } from "../src/meta.ts";
import { PoseIntegrity } from "../../artifacts/web/src/lib/pose-integrity.ts";
import { AdaptiveOrchestrator, type SecondaryKind } from "../../lib/motion-experimental/src/secondary/orchestrator.ts";
import { applyVeto, judge, type Arbitration, type SecondarySample } from "../../lib/motion-experimental/src/secondary/arbitration.ts";
import { COCO_TO_MEDIAPIPE } from "../../lib/motion-experimental/src/secondary/adapters.ts";
import type { Point3, PoseFrame } from "../../lib/motion-experimental/src/types.ts";
import { getExercise } from "../../lib/motion-experimental/src/exercises/index.ts";
import { HOLD_MS, JointJumpGuard } from "../../lib/motion-experimental/src/joint-jump.ts";

type Cond = "B" | "D" | "Da" | "G" | "GD" | "G2" | "G2T" | "G3" | "G3T";
const ERR_JOINTS: Record<ScenarioSpec["exercise"], number[]> = { squat: [25, 26, 27, 28], "shoulder-abduction": [13, 14, 15, 16] };

export interface SimResult { score: SequenceScore; errorFrames: number; contaminated: number; frames: number; available: number; dispatches: number; durationS: number }

export function simulate(spec: ScenarioSpec, cond: Cond): SimResult {
  const base = generate({ ...spec, perturb: { noise: 0.004 } });
  const clean = generate({ ...spec, perturb: {} });
  const r = rng(spec.seed * 104729 + spec.fps);
  // Inject confident errors into a copy of the primary stream.
  const err = new Map<number, number>(); // frame index -> joint in error
  const frames = base.frames.map((f) => ({ ...f, image: [...f.image], world: [...f.world] }));
  const dur = frames.at(-1)!.t - frames[0]!.t;
  const episodes = process.env.SIM_NO_ERRORS === "1" ? 0 : Math.round((dur / 60000) * 4);
  for (let e = 0; e < episodes; e++) {
    const start = r() * dur, len = 300 + 600 * r(), j = ERR_JOINTS[spec.exercise][Math.floor(r() * 4)]!;
    const mag = 0.06 + 0.08 * r(), ang = r() * 2 * Math.PI, dx = mag * Math.cos(ang), dy = mag * Math.sin(ang);
    frames.forEach((f, k) => {
      if (f.t < start || f.t > start + len) return;
      err.set(k, j);
      f.image[j] = { ...f.image[j]!, x: f.image[j]!.x + dx, y: f.image[j]!.y + dy, visibility: 0.99 };
      f.world[j] = { ...f.world[j]!, x: f.world[j]!.x + dx * 2.4, y: f.world[j]!.y - dy * 2.4, visibility: 0.99 };
    });
  }
  const integrity = new PoseIntegrity();
  const def = getExercise(spec.exercise)!;
  const need = { requiredJoints: [...new Set([...def.required("left"), ...def.required("right")])] };
  const guard = cond === "G" || cond === "GD" ? new JointJumpGuard() : cond === "G2" || cond === "G2T" ? new JointJumpGuard({ adaptive: "v2" }) : cond === "G3" || cond === "G3T" ? new JointJumpGuard({ adaptive: true }) : null;
  const orch = cond === "B" || cond === "G" || cond === "G2" || cond === "G2T" || cond === "G3" || cond === "G3T" ? null : new AdaptiveOrchestrator(["movenet-lightning", "rtmpose"] as SecondaryKind[], need, { audit: cond === "Da" });
  let pending: { kind: SecondaryKind; source: PoseFrame; k: number; arrive: number; lat: number } | null = null;
  let latest: { sample: SecondarySample; judged: Arbitration } | null = null;
  const out: PoseFrame[] = [];
  let contaminated = 0;
  frames.forEach((f, k) => {
    const intact = integrity.apply(f);
    const g = guard ? guard.apply(intact) : null;
    const checked = g ? g.frame : intact;
    const flag = checked.image.some((p, i) => p.visibility === 0 && (f.image[i]!.visibility ?? 0) > 0);
    let cur = checked;
    if (orch) {
      if (pending && f.t >= pending.arrive) {
        const truth = clean.frames[pending.k]!;
        const obs: Point3[] = Array.from({ length: 33 }, () => ({ x: NaN, y: NaN, z: NaN, visibility: 0 }));
        for (const i of COCO_TO_MEDIAPIPE) {
          if (r() < 0.1) continue;
          const gross = r() < 0.05 ? 0.12 : 0;
          const a = r() * 2 * Math.PI;
          obs[i] = { x: truth.image[i]!.x + 0.006 * gauss(r) + gross * Math.cos(a), y: truth.image[i]!.y + 0.006 * gauss(r) + gross * Math.sin(a), z: NaN, visibility: 0.85 };
        }
        const sample: SecondarySample = { kind: pending.kind, source: pending.source, candidates: [obs] };
        const judged = judge(sample);
        orch.completed(pending.kind, pending.lat, { compared: judged.compared, disputed: judged.disputed });
        latest = { sample, judged };
        pending = null;
      }
      orch.observePrimary({ t: f.t, costMs: 25, visibility: checked.image.map((p) => p.visibility ?? 0), anatomyFlag: flag });
      const d = orch.decide(f.t);
      if (d) { const lat = 80 + 170 * r(); pending = { kind: d.kind, source: checked, k, arrive: f.t + lat, lat }; }
      if (latest) cur = applyVeto(checked, latest.sample, latest.judged).frame;
    }
    const j = err.get(k);
    if (j !== undefined && (cur.image[j]!.visibility ?? 0) >= 0.5) contaminated++;
    out.push(cur);
  });
  const res = runPipeline(spec.exercise, out, cond === "G2T" || cond === "G3T" ? { trackerOptions: { suspectGraceMs: HOLD_MS } } : {});
  const available = res.trace.filter((p) => Number.isFinite(spec.exercise === "squat" ? p.l : Math.max(p.l, p.r))).length;
  return { score: scoreSequence(res, base.labels), errorFrames: err.size, contaminated, frames: out.length, available, dispatches: orch ? Object.values(orch.dispatches).reduce((a, b) => a + b, 0) : 0, durationS: dur / 1000 };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const seeds = [101, 102, 103, 104, 105, 106, 107, 108];
  const rows: string[] = [];
  const summary: string[] = [];
  for (const cond of (process.env.SIM_CONDS ?? "B,D,Da,G,GD,G2,G2T").split(",") as Cond[]) {
    const scores: SequenceScore[] = [];
    let ef = 0, ct = 0, fr = 0, av = 0, dis = 0, dur = 0;
    for (const exercise of ["squat", "shoulder-abduction"] as const) for (const speed of ["slow", "normal", "fast"] as Speed[]) for (const fps of [15, 30]) for (const seed of seeds) {
      const s = simulate({ exercise, fps, speed, seed }, cond);
      scores.push(s.score); ef += s.errorFrames; ct += s.contaminated; fr += s.frames; av += s.available; dis += s.dispatches; dur += s.durationS;
    }
    rows.push(aggRow(cond, aggregate(scores)));
    summary.push(`| ${cond} | ${(100 * ct / Math.max(1, ef)).toFixed(1)}% (${ct}/${ef}) | ${(100 * av / fr).toFixed(1)}% | ${(dis / (dur / 60)).toFixed(1)} |`);
  }
  const meta = nodeMeta({ pipeline: "B: integrity; D: + adaptive secondary veto; Da: + audit", dataset: "synthetic, confident primary errors + simulated secondary (see sim.ts)", switches: {} });
  const md = [
    "# Adaptive secondary verification (SYNTHETIC simulation)", "", metaBlock(meta), "",
    "Assumptions: see bench/multimodel/sim.ts header. The secondary model is simulated, not run.", "",
    AGG_HEADER, AGG_RULE, ...rows, "",
    "| Condition | Error frames still visible to the tracker | Frames with the metric available | Secondary inferences per minute |", "|---|---|---|---|", ...summary,
  ].join("\n");
  const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "out");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, process.env.SIM_NO_ERRORS === "1" ? "multimodel-sim-noerrors.md" : "multimodel-sim.md"), md + "\n");
  console.log(md);
}
