/**
 * Movement Lab: run the day-3 orchestrator on a recorded video. Frames are decoded first (identical input whatever
 * the plan), then offered to the orchestrator at the recording's own pace, so a busy orchestrator supersedes frames
 * exactly as it would live. Real inference only; experimental, never used by exercise sessions.
 */
import { orchestration } from "@kynex/motion-experimental";
import { createAdapters, videoFrames } from "./adapters.ts";

export interface RunOptions { frames: number; seconds: number; budgetMs: number; maxSide?: number; toleranceDiag?: number; view?: "front" | "side" | "unknown" }
export interface RunResult {
  exerciseId: string;
  plan: orchestration.PlanEntry[];
  frames: orchestration.OrchestratedFrame[];
  skips: orchestration.SkipRecord[];
  stats: orchestration.OrchestratorStats;
  latencyP50: Record<string, number>;
  warmupMs: Record<string, number>;
  setupMs: number;
}

export async function runOrchestration(exerciseId: string, url: string, opts: RunOptions, onFrame?: (f: orchestration.OrchestratedFrame) => void): Promise<RunResult> {
  const decoded = [];
  for await (const f of videoFrames(url, opts.frames, opts.seconds, opts.maxSide ?? 960)) decoded.push(f);
  const frames: orchestration.OrchestratedFrame[] = [], skips: orchestration.SkipRecord[] = [];
  const orch = new orchestration.Orchestrator(createAdapters(), { budgetMs: opts.budgetMs, ...(opts.toleranceDiag ? { toleranceDiag: opts.toleranceDiag } : {}), onFrame: (f) => { frames.push(f); onFrame?.(f); }, onSkip: (s) => skips.push(s) });
  const t0 = performance.now();
  orch.setView(opts.view);
  await orch.setExercise(exerciseId);
  const setupMs = performance.now() - t0;
  // Offer frames at their capture times (relative), like a live camera.
  const start = performance.now(), base = decoded[0]?.t ?? 0;
  for (const f of decoded) {
    const wait = start + (f.t - base) - performance.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    orch.submit(f);
  }
  await orch.flush();
  const plan = orch.plan();
  const latencyP50 = Object.fromEntries(orch.estimates());
  await orch.stop();
  return { exerciseId, plan, frames, skips, stats: { ...orch.stats }, latencyP50, warmupMs: Object.fromEntries(orch.warmupMs), setupMs };
}
