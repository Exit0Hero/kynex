/**
 * Secondary pose model (experimental, switch secondaryVerification): MoveNet SinglePose Lightning / Thunder
 * (Google, Apache-2.0) with TensorFlow.js, in its own Web Worker, independent of the MediaPipe primary.
 * Loaded once per worker and reused; every frame received is closed after use. Returns the raw 17x(y, x, score)
 * output plus the letterbox geometry needed to map it back (decodeMoveNet in lib/motion-experimental).
 * Files: public/models/secondary/movenet-*.json/.bin and public/tfjs/wasm (scripts/secondary-assets.mjs).
 */
import * as tf from "@tensorflow/tfjs-core";
import { loadGraphModel, type GraphModel } from "@tensorflow/tfjs-converter";
import "@tensorflow/tfjs-backend-webgl";
import { setWasmPaths } from "@tensorflow/tfjs-backend-wasm";
import type { secondary } from "@kynex/motion-experimental";
import { loadWithDiagnosis } from "../models/model-assets.ts";
type FromSecondary = secondary.FromSecondary;
type ToSecondary = secondary.ToSecondary;

type Kind = "movenet-lightning" | "movenet-thunder";
const SIZE: Record<Kind, number> = { "movenet-lightning": 192, "movenet-thunder": 256 };
const ctx = self as unknown as { onmessage: ((e: MessageEvent<ToSecondary>) => void) | null; postMessage(m: FromSecondary, transfer?: Transferable[]): void };
const models = new Map<Kind, GraphModel>();
let backendReady: Promise<string> | null = null;
let canvas: OffscreenCanvas | null = null;
/** TEST ONLY: injected fault from the load message (development builds pass it; see secondary-worker.ts). */
let fault: { crashAfter?: number; delayMs?: number; failLoad?: boolean } = {};
let served = 0;
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

async function initBackend(base: string, prefer?: string): Promise<string> {
  setWasmPaths(`${base}/tfjs/wasm/`);
  // Registered by side-effect import; wasm registered by its package import above.
  for (const b of prefer ? [prefer, "webgl", "wasm", "cpu"] : ["webgl", "wasm", "cpu"]) {
    try { if (await tf.setBackend(b)) { await tf.ready(); return b; } } catch { /* try the next */ }
  }
  throw new Error("no TensorFlow.js backend available");
}

/** Letterboxes the frame into a size x size RGB int32 tensor (same geometry as letterbox() in adapters.ts). */
function toInput(image: VideoFrame | ImageBitmap, size: number, roi?: { x: number; y: number; width: number; height: number }) {
  const W = "displayWidth" in image ? image.displayWidth : image.width;
  const H = "displayHeight" in image ? image.displayHeight : image.height;
  const r = roi ?? { x: 0, y: 0, width: 1, height: 1 };
  const sx = r.x * W, sy = r.y * H, w = r.width * W, h = r.height * H;
  const scale = Math.min(size / w, size / h);
  const dw = Math.max(1, Math.round(w * scale)), dh = Math.max(1, Math.round(h * scale));
  const ox = Math.floor((size - dw) / 2), oy = Math.floor((size - dh) / 2);
  if (!canvas || canvas.width !== size) canvas = new OffscreenCanvas(size, size);
  const c = canvas.getContext("2d", { willReadFrequently: true })!;
  c.fillStyle = "#000"; c.fillRect(0, 0, size, size);
  // Region partly outside the image: draw only the inside part, at the matching place in the letterbox.
  const x0 = Math.max(0, sx), y0 = Math.max(0, sy), x1 = Math.min(W, sx + w), y1 = Math.min(H, sy + h);
  if (x1 > x0 && y1 > y0) c.drawImage(image, x0, y0, x1 - x0, y1 - y0, ox + (x0 - sx) * (dw / w), oy + (y0 - sy) * (dh / h), (x1 - x0) * (dw / w), (y1 - y0) * (dh / h));
  const rgba = c.getImageData(0, 0, size, size).data;
  const rgb = new Int32Array(size * size * 3);
  for (let i = 0, j = 0; i < rgba.length; i += 4) { rgb[j++] = rgba[i]!; rgb[j++] = rgba[i + 1]!; rgb[j++] = rgba[i + 2]!; }
  return { input: tf.tensor4d(rgb, [1, size, size, 3], "int32"), width: W, height: H };
}

function run(model: GraphModel, image: VideoFrame | ImageBitmap, size: number, roi?: { x: number; y: number; width: number; height: number }) {
  const { input, width, height } = toInput(image, size, roi);
  try {
    const out = model.execute(input) as tf.Tensor;
    const keypoints = new Float32Array(out.dataSync());
    out.dispose();
    return { keypoints, width, height };
  } finally { input.dispose(); }
}

ctx.onmessage = async (e) => {
  const m = e.data;
  if (m.type === "unload") { models.get(m.kind as Kind)?.dispose(); models.delete(m.kind as Kind); return; }
  if (m.type === "load") {
    const kind = m.kind as Kind;
    if (m.fault) fault = m.fault.startsWith("crash-after:") ? { crashAfter: Number(m.fault.slice(12)) } : m.fault.startsWith("delay:") ? { delayMs: Number(m.fault.slice(6)) } : m.fault === "fail-load" ? { failLoad: true } : {};
    try {
      if (fault.failLoad) throw new Error("injected load failure (test)");
      if (!(kind in SIZE)) throw new Error(`unsupported secondary model ${m.kind}`);
      const t0 = performance.now();
      backendReady ??= initBackend(m.base, m.backend);
      const backend = await backendReady;
      if (!models.has(kind)) {
        // P0: a missing file (or the app page served in its place) is reported as such, not as a JSON parse error.
        const url = `${m.base}/models/secondary/${kind}.json`;
        const model = await loadWithDiagnosis(url, "tfjs-graph", () => loadGraphModel(url));
        // Warm-up: compile shaders / allocate once, so the first real request is not an outlier.
        const warm = new OffscreenCanvas(SIZE[kind], SIZE[kind]);
        warm.getContext("2d")!.fillRect(0, 0, 1, 1);
        const bmp = warm.transferToImageBitmap();
        run(model, bmp, SIZE[kind]);
        bmp.close();
        models.set(kind, model);
      }
      ctx.postMessage({ type: "loaded", kind: m.kind, session: m.session, loadMs: performance.now() - t0, backend });
    } catch (err) {
      backendReady = null;
      ctx.postMessage({ type: "load-error", kind: m.kind, session: m.session, message: message(err) });
    }
    return;
  }
  const image = m.image as unknown as VideoFrame | ImageBitmap;
  try {
    const model = models.get(m.kind as Kind);
    if (!model) throw new Error("secondary model not loaded");
    const t0 = performance.now();
    const r = run(model, image, SIZE[m.kind as Kind], m.roi);
    served++;
    // Killed worker (e.g. out of memory): it stops answering; the client's hard limit must recover (terminate + reload).
    if (fault.crashAfter !== undefined && served > fault.crashAfter) { self.close(); return; }
    if (fault.delayMs) await new Promise((res) => setTimeout(res, fault.delayMs));
    ctx.postMessage({ type: "result", kind: m.kind, id: m.id, session: m.session, t: m.t, inferMs: performance.now() - t0, ...r, ...(m.roi ? { roi: m.roi } : {}) }, [r.keypoints.buffer]);
  } catch (err) {
    ctx.postMessage({ type: "infer-error", kind: m.kind, id: m.id, session: m.session, message: message(err) });
  } finally {
    image.close();
  }
};
