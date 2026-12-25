// DEVELOPMENT DIAGNOSTIC ONLY. Runs one person detector in a Web Worker (WASM, processor) so it can work at the same
// time as MediaPipe on the main thread (GPU). Receives a transferred ImageBitmap; returns person boxes and timings only.
import * as ort from "/ort/ort.min.mjs";
import { SIZE, preprocess, decode } from "/detector/det-core.js";
let session = null, kind = "picodet", names = [], ctx = null;
onmessage = async (e) => {
  const m = e.data;
  if (m.type === "init") {
    ort.env.wasm.wasmPaths = "/ort/"; ort.env.wasm.numThreads = m.threads ?? 1;
    kind = m.kind; const t = performance.now();
    session = await ort.InferenceSession.create(m.url, { executionProviders: [m.ep ?? "wasm"] });
    names = session.outputNames; ctx = new OffscreenCanvas(SIZE, SIZE).getContext("2d", { willReadFrequently: true });
    postMessage({ type: "ready", loadMs: performance.now() - t }); return;
  }
  if (m.type === "frame") {
    const t0 = performance.now();
    ctx.drawImage(m.bitmap, 0, 0, SIZE, SIZE); m.bitmap.close();
    const px = ctx.getImageData(0, 0, SIZE, SIZE).data;
    const t1 = performance.now();
    const out = await session.run({ [session.inputNames[0]]: new ort.Tensor("float32", preprocess(px, kind), [1, 3, SIZE, SIZE]) });
    const t2 = performance.now();
    const boxes = decode(out, kind, names);
    postMessage({ type: "result", id: m.id, capture: m.capture, boxes, prepMs: t1 - t0, runMs: t2 - t1, postMs: performance.now() - t2 });
  }
};
