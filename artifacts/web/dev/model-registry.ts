/**
 * DEVELOPMENT-ONLY demonstration of the Movement Intelligence V1 registry (not in the production build).
 * Choose a video file; every available model then runs ONE AT A TIME on the same N frames through
 * createModelRegistry().compare(). Results are left in window.__registry for bench/models/registry-demo.mjs.
 *   ?n=12  &models=mp-pose-full,movenet-lightning,...  (default: every model the registry lists, RTMW3D included,
 *   which the registry skips as unavailable)
 */
import { modelAnatomy, type models } from "@kynex/motion-experimental";
import { createModelRegistry, RegionalAdapter, videoFrames } from "../src/lib/models/adapters.ts";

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
  const all: models.ModelObservation[] = [];
  for (const id of ids) {
    log(`running ${id}`);
    // compare() selects, runs every frame, then releases: record which model is active while each frame runs.
    const [d] = await reg.compare([id], () => videoFrames(url, n), (o) => {
      activeLog.push(reg.activeId);
      all.push(o);
      const s = samples[o.modelId] ??= [];
      if (s.length < 2) s.push({ frameId: o.frameId, t: o.t, latencyMs: o.latencyMs, notes: o.notes,
        sets: o.sets.map((x) => ({ label: x.label, space: x.space, confidenceKind: x.confidenceKind, n: x.landmarks.length, first: x.landmarks[0] })) });
    });
    diags.push(d ?? { modelId: id, skipped: reg.list().find((x) => x.id === id)?.availability });
    log(`  ${JSON.stringify(d ?? "skipped")}`);
  }
  // Anatomical interface on the same frames: per-model status counts and pairwise disagreement (never averaged).
  const anat = all.filter((o) => modelAnatomy.LAYOUT_OF[o.modelId]).map((o) => modelAnatomy.toAnatomical(o));
  const counts: Record<string, Record<string, number>> = {};
  for (const a of anat) {
    const c = counts[a.modelId] ??= { frames: 0, observed: 0, uncertain: 0, derived: 0, unavailable: 0, unmapped: 0 };
    c.frames++; c.unavailable += a.unavailable.length; c.unmapped += a.unmapped.length;
    for (const p of a.points) c[p.status]! += 1;
  }
  const dis = modelAnatomy.disagreements(anat);
  const byPair: Record<string, { n: number; medianRel: number; definitionDiffers: number }> = {};
  const groups = new Map<string, typeof dis>();
  for (const d of dis) { const k = `${d.a.modelId}|${d.b.modelId}`; groups.set(k, [...(groups.get(k) ?? []), d]); }
  for (const [k, g] of groups) { const r = g.map((d) => d.relative).sort((a, b) => a - b); byPair[k] = { n: g.length, medianRel: r[Math.floor(r.length / 2)]!, definitionDiffers: g.filter((d) => d.definitionDiffers).length }; }
  // Crop check: re-run the hand model on a crop around frame 0's first hand and compare the mapped wrist.
  let cropCheck: unknown = "skipped";
  const h0 = all.find((o) => o.modelId === "mp-hand" && o.frameId === 0)?.sets.find((s) => s.space === "image-normalized");
  if (h0) {
    const f = (await videoFrames(url, n).next()).value as models.ModelInput;
    const xs = h0.landmarks.map((l) => l.x * f.width), ys = h0.landmarks.map((l) => l.y * f.height);
    const side = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) * 2.5;
    const cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
    const roi = { x: Math.round(Math.max(0, cx - side / 2)), y: Math.round(Math.max(0, cy - side / 2)), width: Math.round(side), height: Math.round(side) };
    const ad = new RegionalAdapter("mp-hand");
    await ad.init();
    const o = await ad.infer({ ...f, roi });
    await ad.dispose(); (f.image as ImageBitmap).close();
    const near = o.sets.filter((s) => s.space === "image-normalized").map((s) => Math.hypot((s.landmarks[0]!.x - h0.landmarks[0]!.x) * f.width, (s.landmarks[0]!.y - h0.landmarks[0]!.y) * f.height));
    cropCheck = { roi, handsInCrop: near.length, wristOffsetPx: Math.min(...near), notes: o.notes };
  }
  w.__registry = { anatomy: { counts, disagreementByPair: byPair, cropCheck }, video: file.name, frames: n, activeAfter: reg.activeId, activeDuringFrames: [...new Set(activeLog)], descriptors: reg.list(), diagnostics: diags, samples };
  log("done");
});
