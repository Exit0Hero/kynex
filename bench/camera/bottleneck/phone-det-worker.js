// DEVELOPMENT DIAGNOSTIC ONLY (25 Dec 2026). NanoDet-Plus in a worker for phone-session.html, using the app's own decoder
// (artifacts/web/src/lib/person-detector-core.ts, served type-stripped). Returns person boxes and timings only.
import * as ort from "/ort/ort.wasm.min.mjs";
import { DET_SIZE, decodeNanodet, preprocessNanodet } from "/applib/person-detector-core.js";
let session = null, ctx = null;
onmessage = async (e) => {
  const m = e.data;
  try {
    if (m.type === "init") {
      ort.env.wasm.wasmPaths = "/ort/"; ort.env.wasm.numThreads = m.threads;
      const t = performance.now();
      session = await ort.InferenceSession.create("/detmodels/nanodet-plus-m_320.onnx", { executionProviders: ["wasm"] });
      ctx = new OffscreenCanvas(DET_SIZE, DET_SIZE).getContext("2d", { willReadFrequently: true });
      postMessage({ type: "ready", loadMs: Math.round(performance.now() - t), threads: m.threads, isolated: self.crossOriginIsolated });
    } else if (m.type === "frame") {
      const t0 = performance.now();
      ctx.drawImage(m.bitmap, 0, 0, DET_SIZE, DET_SIZE); m.bitmap.close();
      const out = await session.run({ [session.inputNames[0]]: new ort.Tensor("float32", preprocessNanodet(ctx.getImageData(0, 0, DET_SIZE, DET_SIZE).data), [1, 3, DET_SIZE, DET_SIZE]) });
      postMessage({ type: "result", t: m.t, boxes: decodeNanodet(out[session.outputNames[0]].data), ms: performance.now() - t0 });
    }
  } catch (err) { postMessage({ type: "error", message: String(err?.message ?? err) }); }
};
