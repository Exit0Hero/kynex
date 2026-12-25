/// <reference lib="webworker" />
/**
 * EXPERIMENTAL (switch hybridDetector): runs NanoDet-Plus on the processor (ONNX Runtime Web, WebAssembly) in this
 * worker, beside MediaPipe on the graphics card. Receives a 320 x 320 picture as a transferred ImageBitmap and returns
 * person boxes only; pictures never leave this worker and nothing is stored. Files come from `pnpm detector-assets`
 * (public/ort/, public/models/detector/); without them init fails and the camera keeps today's path.
 */
import { DET_SIZE, NANODET_ROWS, decodeNanodet, preprocessNanodet } from "./person-detector-core.ts";

type Ort = {
  env: { wasm: { wasmPaths: string; numThreads: number } };
  InferenceSession: { create(url: string, o: unknown): Promise<{ inputNames: string[]; outputNames: string[]; run(f: Record<string, unknown>): Promise<Record<string, { data: Float32Array; dims: readonly number[] }>> }> };
  Tensor: new (type: "float32", data: Float32Array, dims: number[]) => unknown;
};
let ort: Ort | null = null;
let session: Awaited<ReturnType<Ort["InferenceSession"]["create"]>> | null = null;
let ctx: OffscreenCanvasRenderingContext2D | null = null;

self.onmessage = async (e: MessageEvent) => {
  const m = e.data as { type: "init"; base: string } | { type: "frame"; bitmap: ImageBitmap; t: number };
  if (m.type === "init") {
    try {
      const url = new URL("/ort/ort.wasm.min.mjs", m.base).href;
      ort = (await import(/* @vite-ignore */ url)) as Ort;
      ort.env.wasm.wasmPaths = new URL("/ort/", m.base).href;
      // Four threads need a cross-origin isolated page (COOP/COEP); production headers are not changed for this.
      const threads = self.crossOriginIsolated ? Math.min(4, Math.max(1, (navigator.hardwareConcurrency ?? 2) - 2)) : 1;
      ort.env.wasm.numThreads = threads;
      const t0 = performance.now();
      session = await ort.InferenceSession.create(new URL("/models/detector/nanodet-plus-m_320.onnx", m.base).href, { executionProviders: ["wasm"] });
      ctx = new OffscreenCanvas(DET_SIZE, DET_SIZE).getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error("no 2D context in worker");
      self.postMessage({ type: "ready", threads, loadMs: Math.round(performance.now() - t0) });
    } catch (err) {
      self.postMessage({ type: "error", message: err instanceof Error ? err.message : String(err) });
    }
    return;
  }
  if (m.type === "frame") {
    try {
      if (!ort || !session || !ctx) throw new Error("not ready");
      const t0 = performance.now();
      ctx.drawImage(m.bitmap, 0, 0, DET_SIZE, DET_SIZE);
      m.bitmap.close();
      const px = ctx.getImageData(0, 0, DET_SIZE, DET_SIZE).data;
      const out = await session.run({ [session.inputNames[0]!]: new ort.Tensor("float32", preprocessNanodet(px), [1, 3, DET_SIZE, DET_SIZE]) });
      const o = out[session.outputNames[0]!]!;
      if (o.dims[1] !== NANODET_ROWS) throw new Error(`unexpected output ${o.dims.join("x")}`);
      self.postMessage({ type: "result", t: m.t, boxes: decodeNanodet(o.data), ms: Math.round((performance.now() - t0) * 10) / 10 });
    } catch (err) {
      try { m.bitmap.close(); } catch { /* already closed */ }
      self.postMessage({ type: "error", message: err instanceof Error ? err.message : String(err) });
    }
  }
};
