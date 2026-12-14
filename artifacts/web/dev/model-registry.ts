/**
 * DEVELOPMENT-ONLY demonstration of the Movement Intelligence V1 registry (not in the production build).
 * Choose a video file; every available model then runs ONE AT A TIME on the same N frames through
 * createModelRegistry().compare(). Results are left in window.__registry for bench/models/registry-demo.mjs.
 *   ?n=12  &models=mp-pose-full,movenet-lightning,...  (default: every model the registry lists, RTMW3D included,
 *   which the registry skips as unavailable)
 */
import { createModelRegistry, videoFrames } from "../src/lib/models/adapters.ts";

const q = new URLSearchParams(location.search);
const n = Number(q.get("n") ?? 12);
const log = (s: string) => { document.getElementById("log")!.textContent += `\n${s}`; };
const w = window as unknown as { __registry?: unknown };

document.getElementById("video")!.addEventListener("change", async (e) => {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (!file) return;
  const url = URL.createObjectURL(file);
  const reg = createModelRegistry();
  const ids = q.get("models")?.split(",") ?? reg.list().map((d) => d.id);
  const samples: Record<string, unknown[]> = {};
  const activeLog: (string | null)[] = [];
  const diags = [];
  for (const id of ids) {
    log(`running ${id}`);
    // compare() selects, runs every frame, then releases: record which model is active while each frame runs.
    const [d] = await reg.compare([id], () => videoFrames(url, n), (o) => {
      activeLog.push(reg.activeId);
      const s = samples[o.modelId] ??= [];
      if (s.length < 2) s.push({ frameId: o.frameId, t: o.t, latencyMs: o.latencyMs, notes: o.notes,
        sets: o.sets.map((x) => ({ label: x.label, space: x.space, confidenceKind: x.confidenceKind, n: x.landmarks.length, first: x.landmarks[0] })) });
    });
    diags.push(d ?? { modelId: id, skipped: reg.list().find((x) => x.id === id)?.availability });
    log(`  ${JSON.stringify(d ?? "skipped")}`);
  }
  w.__registry = { video: file.name, frames: n, activeAfter: reg.activeId, activeDuringFrames: [...new Set(activeLog)], descriptors: reg.list(), diagnostics: diags, samples };
  log("done");
});
