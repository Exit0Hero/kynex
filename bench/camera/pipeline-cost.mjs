// DEVELOPMENT ONLY (29 Dec 2026, bench/results/2026-12-28-detector-hold/): laptop cost of the camera pipeline with and
// without the person detector, in headless Chrome. For each clip (15 fps frames from ffmpeg, deleted afterwards) it runs
// the app's pose model (Pose Landmarker Full, 1 person, VIDEO mode, GPU) on every frame, in three modes:
//   pose      pose model only (today's patient camera)
//   pose+det  pose model + EfficientDet-Lite0 (CPU) on every frame, one after the other on the main thread
//   pose+P6   pose model + EfficientDet-Lite0 every 6th frame
//   pose2     pose model with 2 people (29 Dec, multi-person candidate); choose with MODES=pose,pose2
// Reports per-frame pose time, detector time, total main-thread time per frame (the frame budget at 15/30 fps), the
// heaviest frame, JS heap, and whether the pose landmarks are identical across modes (the detector must not change them).
//   PLAYWRIGHT_DIR=... CHROME=... CHROME_ARGS="--enable-gpu --use-angle=d3d11" DET_TFLITE=... node bench/camera/pipeline-cost.mjs <list.tsv> [max frames]
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { FrameSource, LOAD_IN_PAGE, sha256 } from "./frame-source.ts";

const require = createRequire(join(process.env.PLAYWRIGHT_DIR ?? process.cwd(), "x.js"));
const { chromium } = require("playwright-core");
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const WEB = join(ROOT, "artifacts/web");
const MODEL = join(WEB, "public/models/pose_landmarker_full.task"), WASM = join(WEB, "public/mediapipe/wasm");
const pnpm = join(ROOT, "node_modules/.pnpm");
const VISION = readdirSync(pnpm).filter((d) => d.startsWith("@mediapipe+tasks-vision@")).map((d) => join(pnpm, d, "node_modules/@mediapipe/tasks-vision/vision_bundle.mjs")).find(existsSync);
const [listPath, maxArg] = process.argv.slice(2);
const MAX = Number(maxArg ?? 300);
const rows = readFileSync(listPath, "utf8").replace(/^\uFEFF/, "").split("\n").filter(Boolean).map((l) => l.trim().split("\t"));
const source = new FrameSource(); // unique address per video + hash of every picture the page got (1 Jan 2027)
let frames = null;
const b = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: [...(process.env.CHROME_ARGS ?? "").split(" ").filter(Boolean), "--enable-precise-memory-info"] });
const p = await (await b.newContext()).newPage();
await p.route("https://kx.local/**", (r) => {
  const u = new URL(r.request().url());
  const send = (path, type) => r.fulfill({ body: readFileSync(path), contentType: type });
  if (u.pathname === "/") return r.fulfill({ body: "<!doctype html><title>kx</title>", contentType: "text/html" });
  if (u.pathname === "/vision.mjs") return send(VISION, "text/javascript");
  if (u.pathname === "/model.task") return send(MODEL, "application/octet-stream");
  if (u.pathname === "/det.tflite") return send(process.env.DET_TFLITE, "application/octet-stream");
  if (u.pathname.startsWith("/wasm/")) return send(join(WASM, u.pathname.slice(6)), u.pathname.endsWith(".wasm") ? "application/wasm" : "text/javascript");
  const picture = source.serve(u.pathname);
  if (picture) return r.fulfill({ body: picture, contentType: "image/jpeg", headers: { "cache-control": "no-store" } });
  return r.fulfill({ status: 404, body: "" });
});
await p.goto("https://kx.local/");
await p.evaluate(LOAD_IN_PAGE);
console.log("clip\tmode\tframes\tpose p50/p95/p99 ms\tdet p50/p95/p99 ms\tmain-thread p50/p95/p99/max ms\tthroughput fps\theap MB\tlandmarks same as pose-only");
try {
  for (const [id, path] of rows) {
    if (!path || !existsSync(path)) continue;
    frames = mkdtempSync(join(tmpdir(), "kx-cost-"));
    try {
      execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", path, "-vf", "fps=15", "-frames:v", String(MAX), "-q:v", "3", join(frames, "f%05d.jpg")]);
      const names = readdirSync(frames).filter((f) => f.endsWith(".jpg")).sort(), n = names.length;
      source.open(frames, sha256(readFileSync(path)));
      const res = await p.evaluate(async ([urls, modes]) => {
        const n = urls.length, pics = [];
        const v = await import("/vision.mjs");
        const fs = await v.FilesetResolver.forVisionTasks("/wasm");
        const imgs = [];
        for (let i = 0; i < n; i++) { const { img: im, sha } = await window.__loadFrame(urls[i]); pics.push([sha, im.naturalWidth, im.naturalHeight]); imgs.push(await createImageBitmap(im)); }
        const od = await v.ObjectDetector.createFromOptions(fs, { baseOptions: { modelAssetPath: "/det.tflite", delegate: "CPU" }, runningMode: "IMAGE", scoreThreshold: 0.25, maxResults: 10, categoryAllowlist: ["person"] });
        const out = {};
        let ref = null;
        for (const mode of modes) {
          const pl = await v.PoseLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: "/model.task", delegate: "GPU" }, runningMode: "VIDEO", numPoses: mode === "pose2" ? 2 : 1, minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5 });
          const pose = [], det = [], main = [], lm = [];
          for (let i = 0; i < n; i++) {
            const a = performance.now();
            const r = pl.detectForVideo(imgs[i], Math.round(i * 1000 / 15) + 1);
            const bp = performance.now();
            if (mode === "pose+det" || (mode === "pose+P6" && i % 6 === 0)) { od.detect(imgs[i]); det.push(performance.now() - bp); }
            main.push(performance.now() - a); pose.push(bp - a);
            lm.push(r.landmarks[0] ? r.landmarks[0].map((q) => [Math.round(q.x * 1e4), Math.round(q.y * 1e4)]) : null);
          }
          pl.close();
          const q = (xs, f) => { const s = [...xs].sort((x, y) => x - y); return s.length ? Math.round(s[Math.min(s.length - 1, Math.floor(f * s.length))] * 10) / 10 : null; };
          const same = ref ? JSON.stringify(ref) === JSON.stringify(lm) : null;
          if (!ref) ref = lm;
          out[mode] = { n, pose: [q(pose, 0.5), q(pose, 0.95), q(pose, 0.99)], det: det.length ? [q(det, 0.5), q(det, 0.95), q(det, 0.99)] : null, main: [q(main, 0.5), q(main, 0.95), q(main, 0.99), q(main, 1)], fps: Math.round(10000 * main.length / main.reduce((x, y) => x + y, 0)) / 10, heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null, same };
        }
        od.close(); imgs.forEach((x) => x.close());
        return { out, pics };
      }, [names.map((f) => source.url(f)), (process.env.MODES ?? "pose,pose+det,pose+P6").split(",")]);
      names.forEach((f, i) => source.check(f, ...res.pics[i]));
      for (const [mode, r] of Object.entries(res.out)) console.log(`${id}\t${mode}\t${r.n}\t${r.pose.join("/")}\t${r.det ? r.det.join("/") : "-"}\t${r.main.join("/")}\t${r.fps}\t${r.heap}\t${r.same ?? "(reference)"}`);
    } finally { rmSync(frames, { recursive: true, force: true }); frames = null; }
  }
} finally { await b.close(); }
