/**
 * Movement Lab: run the day-3 orchestrator on a recorded video. Frames are decoded first (identical input whatever
 * the plan), then offered to the orchestrator at the recording's own pace, so a busy orchestrator supersedes frames
 * exactly as it would live. Real inference only; experimental, never used by exercise sessions.
 */
import { orchestration, type models } from "@kynex/motion-experimental";
import { createAdapters, videoFrames } from "./adapters.ts";
import { prepareRecordedCapture } from "./capture-readiness.ts";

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
  readinessMs: number;
  preflightModels: string[];
}

export async function runOrchestration(exerciseId: string, url: string, opts: RunOptions, onFrame?: (f: orchestration.OrchestratedFrame) => void): Promise<RunResult> {
  const decoded: models.ModelInput[] = [];
  const frames: orchestration.OrchestratedFrame[] = [], skips: orchestration.SkipRecord[] = [];
  let recording = false, submitted = 0;
  const orch = new orchestration.Orchestrator(createAdapters(), { budgetMs: opts.budgetMs, ...(opts.toleranceDiag ? { toleranceDiag: opts.toleranceDiag } : {}), onFrame: (f) => { if (recording) { frames.push(f); onFrame?.(f); } }, onSkip: (s) => { if (recording) skips.push(s); } });
  try {
    for await (const f of videoFrames(url, opts.frames, opts.seconds, opts.maxSide ?? 960)) decoded.push(f);
    const t0 = performance.now();
    orch.setView(opts.view);
    await orch.setExercise(exerciseId);
    const setupMs = performance.now() - t0;
    const readyStart = performance.now();
    if (decoded[0]) await prepareRecordedCapture(orch, exerciseId, decoded[0], image => createImageBitmap(image as ImageBitmap));
    const readinessMs = performance.now() - readyStart;
    const preflightModels = [...orch.warmupMs.keys()];
    recording = true;
    const start = performance.now(), base = decoded[0]?.t ?? 0;
    for (const f of decoded) {
      const wait = start + (f.t - base) - performance.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      orch.submit(f);
      submitted++;
    }
    await orch.flush();
    return { exerciseId, plan: orch.plan(), frames, skips, stats: { ...orch.stats }, latencyP50: Object.fromEntries(orch.estimates()), warmupMs: Object.fromEntries(orch.warmupMs), setupMs, readinessMs, preflightModels };
  } finally {
    recording = false;
    for (const f of decoded.slice(submitted)) (f.image as ImageBitmap).close();
    await orch.stop();
  }
}
