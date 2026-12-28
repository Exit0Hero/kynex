// DEVELOPMENT ONLY (24 Dec 2026): adaptive single-person inference, composited two-person scenarios with REAL MediaPipe
// inference. Rebuild of the 14 Dec Stage 3A bench (feat/adaptive-person-inference, composite.html) for this laptop: the
// patient and newcomer come from local recordings with cached landmarks (torso locations are estimates), and BOTH the two-person
// and the one-person model analyse EVERY composed frame. Person selection is then replayed offline for any schedule
// (bench/camera/adaptive-replay.ts), so selection logic can be changed and re-measured without re-running inference.
// Approximation: the one-person model sees every frame here; in the live schedule it skips the two-person frames.
// DELEGATE=CPU runs without a GPU. TWO_ONLY=1 skips the unused one-person model for V=0 audits.
// Nothing leaves the machine.
// 25 Dec 2026 (hybrid detector, docs/camera-evidence/2026-12-25_hybrid-detector-criteria.md): DETECTOR=<nanodet onnx>
// ORT_DIST=<onnxruntime-web dist> also runs NanoDet-Plus on every composed frame and stores its person boxes (`det`).
// 28 Dec 2026 (bench/results/2026-12-28-detector-hold/CRITERIA-efficientdet.md): DET_TFLITE=<efficientdet_lite0.tflite>
// DET_ONLY=1 composes the same frames but runs only MediaPipe's Object Detector (persons, score >= 0.25) and writes
// <scenario>.edet.json.gz with the composed truth, the boxes and the per-frame detector time (DET_DELEGATE=CPU|GPU).
//
//   PATIENT=dr-squat-1 NEWCOMER=dr-shoulder-abduction-1 SCENARIOS=alone,background,... KE=60 OUT=dir \
//   LIST=list-all.tsv POSES=poses-gpu-full PLAYWRIGHT_DIR=... CHROME=... CHROME_ARGS="--enable-gpu --use-angle=d3d11" \
//     node bench/camera/adaptive-composite.mjs
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
const require = createRequire(join(process.env.PLAYWRIGHT_DIR ?? process.cwd(), "x.js"));
const { chromium } = require("playwright-core");
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const WEB = join(ROOT, "artifacts/web");
const MODEL = join(WEB, "public/models/pose_landmarker_full.task"), WASM = join(WEB, "public/mediapipe/wasm");
const pnpm = join(ROOT, "node_modules/.pnpm");
const VISION = readdirSync(pnpm).filter((d) => d.startsWith("@mediapipe+tasks-vision@")).map((d) => join(pnpm, d, "node_modules/@mediapipe/tasks-vision/vision_bundle.mjs")).find(existsSync);
const FPS = 15, K = Number(process.env.K ?? 180), P0 = Number(process.env.P0 ?? 2), KE = Number(process.env.KE ?? 60);
const delegate = process.env.DELEGATE === "CPU" ? "CPU" : "GPU", twoOnly = process.env.TWO_ONLY === "1";
const OUT = process.env.OUT; mkdirSync(OUT, { recursive: true });
const list = Object.fromEntries(readFileSync(process.env.LIST, "utf8").replace(/^\uFEFF/, "").split("\n").filter(Boolean).map((l) => l.trim().split("\t")));
const cache = (id) => JSON.parse(gunzipSync(readFileSync(join(process.env.POSES, `${id}.pf.json.gz`))).toString());
const dirs = {};
for (const [tag, id] of [["p", process.env.PATIENT], ["n", process.env.NEWCOMER]]) {
  dirs[tag] = mkdtempSync(join(tmpdir(), `kx-ad-${tag}-`));
  execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", list[id], "-vf", `fps=${FPS}`, "-q:v", "3", join(dirs[tag], "f%05d.jpg")]);
}
const pc = cache(process.env.PATIENT), nc = cache(process.env.NEWCOMER);
const b = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: (process.env.CHROME_ARGS ?? "").split(" ").filter(Boolean) });
const p = await (await b.newContext()).newPage();
await p.route("http://kx.local/**", (r) => {
  const u = new URL(r.request().url());
  const send = (path, type) => r.fulfill({ body: readFileSync(path), contentType: type });
  if (u.pathname === "/") return r.fulfill({ body: "<!doctype html><title>kx</title><canvas id=c></canvas>", contentType: "text/html" });
  if (u.pathname === "/vision.mjs") return send(VISION, "text/javascript");
  if (u.pathname === "/model.task") return send(MODEL, "application/octet-stream");
  if (u.pathname === "/det.tflite" && process.env.DET_TFLITE) return send(process.env.DET_TFLITE, "application/octet-stream");
  if (u.pathname === "/det.onnx" && process.env.DETECTOR) return send(process.env.DETECTOR, "application/octet-stream");
  if (u.pathname === "/det-core.js") return send(join(ROOT, "bench/camera/detector/det-core.js"), "text/javascript");
  if (u.pathname.startsWith("/ort/") && process.env.ORT_DIST) return send(join(process.env.ORT_DIST, u.pathname.slice(5)), u.pathname.endsWith(".wasm") ? "application/wasm" : "text/javascript");
  if (u.pathname.startsWith("/wasm/")) return send(join(WASM, u.pathname.slice(6)), u.pathname.endsWith(".wasm") ? "application/wasm" : "text/javascript");
  const m = u.pathname.match(/^\/([pn])\/(f\d+\.jpg)$/);
  if (m) return send(join(dirs[m[1]], m[2]), "image/jpeg");
  return r.fulfill({ status: 404, body: "" });
});
await p.goto("http://kx.local/");
try {
  for (const sc of (process.env.SCENARIOS ?? "alone,background,crossing,substitution,larger,overlap,disappear,reflection").split(",")) {
    const t0 = Date.now();
    const res = await p.evaluate(async ([SC, KE, K, FPS, P0, pFrames, nFrames, delegate, twoOnly, withDet, edet]) => {
      const W = 810, H = 720, DT = 1000 / FPS;
      const c = document.getElementById("c"); c.width = W; c.height = H; const g = c.getContext("2d");
      const img = async (tag, i) => { const im = new Image(); im.src = `/${tag}/f${String(i + 1).padStart(5, "0")}.jpg`; await im.decode(); return im; };
      const pts = (pf) => { if (!pf || pf.length < 10) return null; const a = []; for (let i = 0; i < 33; i++) a.push([pf[2 + i * 5], pf[3 + i * 5], pf[5 + i * 5]]); return a; };
      const torso = (q) => [(q[11][0] + q[12][0] + q[23][0] + q[24][0]) / 4, (q[11][1] + q[12][1] + q[23][1] + q[24][1]) / 4];
      const bbox = (q) => { const v = q.filter((x) => x[2] > .3); const xs = v.map((x) => x[0]), ys = v.map((x) => x[1]); const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); const px = (x1 - x0) * .08, py = (y1 - y0) * .06; return [Math.max(0, x0 - px), Math.max(0, y0 - py), Math.min(1, x1 + px), Math.min(1, y1 + py)]; };
      const geo = {
        alone: null,
        background: { s: .55, x: () => .82, on: (k) => k >= KE },
        crossing: { s: 1.25, x: (k) => 1.1 - (k - KE) / 45, on: (k) => k >= KE && k < KE + 60 },
        substitution: { s: 1.0, x: null, on: (k) => k >= KE + 2, cover: (k) => k >= KE },
        larger: { s: 1.5, x: () => .72, on: (k) => k >= KE },
        overlap: { s: 1.0, x: () => .58, on: (k) => k >= KE },
        disappear: { cover: (k) => k >= KE && k < KE + 22 },
        reflection: { mirror: true, on: (k) => k >= KE },
        // P0 identity investigation (25 Dec 2026): the phone-test helper walked SLOWLY in front of a still patient, taking
        // about 8-10 s to cross. Newcomer frames loop so a short clip can cover the whole walk.
        "crossing-slow": { s: 1.25, x: (k) => 1.1 - (k - KE) / 130, on: (k) => k >= KE && k < KE + 140, loop: true },
        "crossing-slow-same": { s: 1.0, x: (k) => 1.1 - (k - KE) / 130, on: (k) => k >= KE && k < KE + 140, loop: true },
      }[SC];
      if (geo === undefined) throw new Error("unknown scenario " + SC);
      const v = await import("/vision.mjs");
      const fileset = await v.FilesetResolver.forVisionTasks("/wasm");
      const mk = (n) => v.PoseLandmarker.createFromOptions(fileset, { baseOptions: { modelAssetPath: "/model.task", delegate }, runningMode: "VIDEO", numPoses: n, minPoseDetectionConfidence: .5, minPosePresenceConfidence: .5, minTrackingConfidence: .5 });
      const m2 = edet ? null : await mk(2), m1 = twoOnly || edet ? null : await mk(1);
      const od = edet ? await v.ObjectDetector.createFromOptions(fileset, { baseOptions: { modelAssetPath: "/det.tflite", delegate: edet }, runningMode: "IMAGE", scoreThreshold: 0.25, maxResults: 10, categoryAllowlist: ["person"] }) : null;
      const edetBoxes = [], edetMs = [];
      let det = null, detSession = null, ort = null, core = null, dctx = null;
      if (withDet) {
        ort = await import("/ort/ort.wasm.min.mjs"); ort.env.wasm.wasmPaths = "/ort/"; ort.env.wasm.numThreads = 1;
        core = await import("/det-core.js");
        detSession = await ort.InferenceSession.create("/det.onnx", { executionProviders: ["wasm"] });
        dctx = new OffscreenCanvas(core.SIZE, core.SIZE).getContext("2d", { willReadFrequently: true });
        det = [];
      }
      const r4 = (x) => Math.round((x ?? 0) * 1e4) / 1e4;
      const packAll = (r, t) => r.landmarks.map((lm, k) => {
        const out = [t, W / H];
        for (const q of lm) out.push(r4(q.x), r4(q.y), r4(q.z), r4(q.visibility), typeof q.presence === "number" ? r4(q.presence) : -1);
        for (const q of r.worldLandmarks[k]) out.push(r4(q.x), r4(q.y), r4(q.z), r4(q.visibility));
        return out;
      });
      const truth = [], two = [], one = [], ms2 = [], ms1 = [], luma = [];
      // 24 Dec 2026 scene sentinel: a 72 x 64 greyscale copy of every composed frame (base64), for offline replay.
      const sc72 = document.createElement("canvas"); sc72.width = 72; sc72.height = 64; const g72 = sc72.getContext("2d", { willReadFrequently: true });
      let lastPT = null;
      // Place the patient's median torso at 40 % of the width (wide clips would otherwise push them off the canvas).
      const pv0 = await img("p", 0), pH = H, pW = pH * pv0.naturalWidth / pv0.naturalHeight;
      const txs = pFrames.slice(Math.round(P0 * FPS), Math.round(P0 * FPS) + K).map(pts).filter(Boolean).map((q) => torso(q)[0]).sort((x, y) => x - y);
      const pX = 0.4 * W - (txs.length ? txs[txs.length >> 1] : 0.5) * pW;
      const toC = (x, y) => [(pX + x * pW) / W, y];
      for (let k = 0; k < K; k++) {
        const pi = Math.round(P0 * FPS) + k;
        const pv = await img("p", pi);
        g.fillStyle = "#555"; g.fillRect(0, 0, W, H); g.drawImage(pv, pX, 0, pW, pH);
        const pp = pts(pFrames[pi]); const tr = { patient: null, others: [] };
        if (pp) { const tc = torso(pp); tr.patient = toC(tc[0], tc[1]); lastPT = tr.patient; }
        const ppBox = pp ? bbox(pp) : null;
        // A below-threshold or missing source pose is not evidence of absence.
        // Mask the whole source, including its limbs, even when bbox() is unavailable.
        if (geo?.cover?.(k)) {
          g.fillStyle = "#777"; g.fillRect(0, 0, W, H);
          tr.patient = null; tr.absent = true;
        }
        if (geo?.mirror && geo.on(k) && pp && ppBox) {
          const [x0, y0, x1, y1] = ppBox, sx = x0 * pv.naturalWidth, sy = y0 * pv.naturalHeight, sw = (x1 - x0) * pv.naturalWidth, sh = (y1 - y0) * pv.naturalHeight;
          const dw = (x1 - x0) * pW, dh = (y1 - y0) * pH, dx = pX + x1 * pW + dw * .15, dy = y0 * pH;
          g.save(); g.globalAlpha = .55; g.translate(dx + dw, dy); g.scale(-1, 1); g.drawImage(pv, sx, sy, sw, sh, 0, 0, dw, dh); g.restore();
          const tc = torso(pp); tr.others.push([(dx + dw - (tc[0] - x0) / (x1 - x0) * dw) / W, (dy + (tc[1] - y0) / (y1 - y0) * dh) / H]);
        }
        if (geo?.on && !geo.mirror && geo.on(k)) {
          const base = Math.round(P0 * FPS), ni = geo.loop ? base + ((k - KE) % Math.max(1, nFrames.length - base)) : base + (k - KE); const np = pts(nFrames[ni]);
          if (np && ni >= 0) {
            const nv = await img("n", ni);
            const [x0, y0, x1, y1] = bbox(np), nW = nv.naturalWidth, nH = nv.naturalHeight, s = geo.s * pH / nH;
            const sx = x0 * nW, sy = y0 * nH, sw = (x1 - x0) * nW, sh = (y1 - y0) * nH, dw = sw * s, dh = sh * s;
            const ntc = torso(np), cx = geo.x ? geo.x(k) * W : (lastPT ? lastPT[0] * W : W / 2);
            const anchorY = lastPT ? lastPT[1] * H : H / 2;
            const dx = cx - (ntc[0] * nW - sx) * s, dy = anchorY + (geo.s - 1) * .12 * H - (ntc[1] * nH - sy) * s;
            g.drawImage(nv, sx, sy, sw, sh, dx, dy, dw, dh);
            if (tr.patient) {
              const [x, y] = tr.patient;
              tr.covered = x * W >= dx && x * W < dx + dw && y * H >= dy && y * H < dy + dh;
            }
            tr.others.push([cx / W, (anchorY + (geo.s - 1) * .12 * H) / H]);
          }
        }
        truth.push(tr);
        const t = Math.round(k * DT);
        g72.drawImage(c, 0, 0, 72, 64);
        { const px = g72.getImageData(0, 0, 72, 64).data, y = new Uint8Array(72 * 64); for (let i = 0; i < y.length; i++) y[i] = Math.round(0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]); let bin = ""; for (const v of y) bin += String.fromCharCode(v); luma.push(btoa(bin)); }
        if (od) {
          const a0 = performance.now(); const r = od.detect(c); edetMs.push(Math.round((performance.now() - a0) * 10) / 10);
          edetBoxes.push(r.detections.map((d) => { const bb = d.boundingBox; return [bb.originX / W, bb.originY / H, (bb.originX + bb.width) / W, (bb.originY + bb.height) / H, d.categories[0].score].map((x) => Math.round(x * 1e4) / 1e4); }));
          continue;
        }
        const bmp = await createImageBitmap(c);
        let a = performance.now(); const r2 = m2.detectForVideo(bmp, t + 1); ms2.push(Math.round((performance.now() - a) * 10) / 10);
        if (m1) {
          a = performance.now(); const r1 = m1.detectForVideo(bmp, t + 1); ms1.push(Math.round((performance.now() - a) * 10) / 10);
          one.push(packAll(r1, t));
        }
        bmp.close();
        two.push(packAll(r2, t));
        if (det) {
          dctx.drawImage(c, 0, 0, core.SIZE, core.SIZE);
          const out = await detSession.run({ [detSession.inputNames[0]]: new ort.Tensor("float32", core.preprocess(dctx.getImageData(0, 0, core.SIZE, core.SIZE).data, "nanodet"), [1, 3, core.SIZE, core.SIZE]) });
          // Threshold 0.25 here (below the gate's 0.30) so the replay can apply the gate's own threshold.
          det.push(core.decode(out, "nanodet", detSession.outputNames, 0.25).map((b) => b.map((v) => Math.round(v * 1e4) / 1e4)));
        }
      }
      m2?.close(); m1?.close();
      if (od) { od.close(); return { truth, W, H, det: edetBoxes, detMs: edetMs, detector: "efficientdet_lite0_int8", detDelegate: edet }; }
      return { truth, two, one, ms2, ms1, W, H, luma, delegate, twoOnly, ...(det ? { det, detector: "nanodet-plus-m_320" } : {}) };
    }, [sc, KE, K, FPS, P0, pc.frames, nc.frames, delegate, twoOnly, !!process.env.DETECTOR, process.env.DET_ONLY === "1" ? (process.env.DET_DELEGATE ?? "CPU") : null]);
    if (process.env.DET_ONLY === "1") {
      writeFileSync(join(OUT, `${sc}.edet.json.gz`), gzipSync(JSON.stringify({ format: "kynex-edet-composite/1", scenario: sc, patient: process.env.PATIENT, newcomer: process.env.NEWCOMER, ke: KE, fps: FPS, k: K, ...res })));
      const ms = [...res.detMs].sort((x, y) => x - y);
      console.log(`${sc}\t${((Date.now() - t0) / 1000).toFixed(0)} s\tdetector median ${ms[ms.length >> 1]} ms`);
      continue;
    }
    writeFileSync(join(OUT, `${sc}.adaptive.json.gz`), gzipSync(JSON.stringify({ format: "kynex-adaptive-composite/1", scenario: sc, patient: process.env.PATIENT, newcomer: process.env.NEWCOMER, ke: KE, fps: FPS, k: K, ...res })));
    const two2 = res.two.filter((c) => c.length >= 2).length;
    console.log(`${sc}\t${((Date.now() - t0) / 1000).toFixed(0)} s\tframes with 2 people (2-person model): ${two2}`);
  }
} finally {
  await b.close();
  for (const d of Object.values(dirs)) rmSync(d, { recursive: true, force: true });
}
