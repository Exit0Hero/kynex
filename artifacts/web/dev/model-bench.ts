/**
 * DEVELOPMENT-ONLY model benchmark page (served by the Vite dev server; not part of the production build, which only
 * builds index.html). Runs ONE model per page load on identical frames from public/zz-devdata/<set>/ and leaves the
 * results in window.__bench for the Playwright driver (bench/models/run.mjs).
 *   ?model=mp-lite|mp-full|movenet-lightning|movenet-thunder  &set=squats|pose1  &n=65  &backend=webgl|wasm  &delegate=CPU|GPU
 * MoveNet runs through the app's real secondary worker and client (src/lib/secondary/).
 */
import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";
import { createSecondaryClient } from "../src/lib/secondary/secondary-worker.ts";
import { secondary } from "@kynex/motion-experimental";

const q = new URLSearchParams(location.search);
const model = q.get("model") ?? "movenet-lightning";
const set = q.get("set") ?? "squats";
const n = Number(q.get("n") ?? 65);
const fps = Number(q.get("fps") ?? (set === "squats" ? 5 : 30));
const log = (s: string) => { document.getElementById("log")!.textContent += `\n${s}`; };
type Out = { model: string; set: string; loadMs: number; backend: string; frames: { inferMs: number; pts: number[][] | null; world?: number[][] }[]; heapMB?: number; error?: string };
const w = window as unknown as { __bench?: Out };

async function frame(i: number): Promise<ImageBitmap> {
  const img = new Image();
  img.src = `/zz-devdata/${set}/f${String(i + 1).padStart(3, "0")}.png`;
  await img.decode();
  return createImageBitmap(img);
}

async function main() {
  const out: Out = { model, set, loadMs: 0, backend: "", frames: [] };
  try {
    if (model.startsWith("bp-")) {
      // BlazePose through Google's TF.js pipeline (@tensorflow-models/pose-detection), local model files.
      const tf = await import("@tensorflow/tfjs-core");
      const wasm = await import("@tensorflow/tfjs-backend-wasm");
      wasm.setWasmPaths("/tfjs/wasm/");
      await tf.setBackend("wasm"); await tf.ready();
      const pd = await import("@tensorflow-models/pose-detection");
      const t0 = performance.now();
      const kind = model.slice(3) as "full" | "heavy";
      const det = await pd.createDetector(pd.SupportedModels.BlazePose, { runtime: "tfjs", modelType: kind, enableSmoothing: q.get("smooth") === "1",
        detectorModelUrl: "/models/secondary/blazepose-detector.json", landmarkModelUrl: `/models/secondary/blazepose-${kind}.json` });
      out.loadMs = performance.now() - t0; out.backend = "tfjs-wasm";
      for (let i = 0; i < n; i++) {
        const bmp = await frame(i);
        const s = performance.now();
        const poses = await det.estimatePoses(bmp, {}, Math.round(i * (1000 / fps)) * 1000);
        const inferMs = performance.now() - s;
        const p = poses[0];
        out.frames.push({ inferMs, pts: p ? p.keypoints.map((k) => [k.x, k.y, k.score ?? 0]) : null });
        bmp.close();
      }
      det.dispose();
    } else if (model.startsWith("mp-")) {
      const t0 = performance.now();
      const delegate = (q.get("delegate") ?? "CPU") as "CPU" | "GPU";
      const fileset = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
      const lm = await PoseLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: `/models/pose_landmarker_${model.slice(3)}.task`, delegate },
        runningMode: "VIDEO", numPoses: 1, minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
      });
      out.loadMs = performance.now() - t0; out.backend = delegate;
      for (let i = 0; i < n; i++) {
        const bmp = await frame(i);
        const s = performance.now();
        const r = lm.detectForVideo(bmp, Math.round(i * (1000 / fps)) + 1);
        const inferMs = performance.now() - s;
        const p = r.landmarks[0];
        const w = r.worldLandmarks[0];
        out.frames.push({ inferMs, pts: p ? p.map((k) => [k.x * bmp.width, k.y * bmp.height, k.visibility ?? 0]) : null, ...(w ? { world: w.map((k) => [k.x, k.y, k.z, k.visibility ?? 0]) } : {}) });
        bmp.close();
      }
      lm.close();
    } else {
      // ?roi=primary: analyse a square region around MediaPipe Full's person box for this frame (roi-<set>.json).
      const rois: ({ x: number; y: number; width: number; height: number } | null)[] | null = q.get("roi") === "primary" ? await (await fetch(`/zz-devdata/roi-${set}.json`)).json() : null;
      const client = createSecondaryClient({ timeoutMs: 10000, hardTimeoutMs: 20000, ...(q.get("backend") ? { backend: q.get("backend") as "webgl" | "wasm" } : {}) });
      client.begin();
      const t0 = performance.now();
      const r = await client.load(model as "movenet-lightning");
      if (!r.ok) throw new Error(r.message);
      out.loadMs = performance.now() - t0; out.backend = client.backend ?? "?";
      for (let i = 0; i < n; i++) {
        const bmp = await frame(i);
        const W = bmp.width, H = bmp.height;
        const roi = rois?.[i] ?? undefined;
        const res = await client.infer(model as "movenet-lightning", i, bmp, roi)!;
        if (res.status !== "ok") { out.frames.push({ inferMs: NaN, pts: null }); continue; }
        // The app's own decoder (lib/motion-experimental decodeMoveNetRoi) -> source pixels, COCO order.
        const size = model === "movenet-thunder" ? 256 : 192;
        const mp = secondary.decodeMoveNetRoi(res.keypoints, size, W, H, res.roi);
        const pts: number[][] = secondary.COCO_TO_MEDIAPIPE.map((i) => { const p = mp[i]!; return p.visibility ? [p.x * W, p.y * H, p.visibility] : [NaN, NaN, 0]; });
        out.frames.push({ inferMs: res.inferMs, pts });
      }
      client.end();
    }
  } catch (e) { out.error = e instanceof Error ? e.message : String(e); }
  const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
  if (mem) out.heapMB = mem.usedJSHeapSize / 1048576;
  w.__bench = out;
  log(`done ${model} ${set}: ${out.frames.length} frames ${out.error ?? ""}`);
}
void main();
