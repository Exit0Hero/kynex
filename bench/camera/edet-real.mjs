// DEVELOPMENT ONLY (28 Dec 2026, bench/results/2026-12-28-detector-hold/CRITERIA-efficientdet.md): MediaPipe Object
// Detector (EfficientDet-Lite0) person boxes for every 15 fps frame of each recording, in headless Chrome on the laptop.
// Same output format as hybrid-real.ts detect (kynex-hybrid-det/1), so eval-videos.ts DH=<dir> reads it unchanged.
// Frames are extracted with ffmpeg to a temporary folder and deleted; only boxes are kept. Nothing leaves the machine.
//   PLAYWRIGHT_DIR=... CHROME=... DET_TFLITE=<tflite> [DET_DELEGATE=CPU|GPU] node bench/camera/edet-real.mjs <list.tsv> <out dir>
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { FrameSource, LOAD_IN_PAGE, sha256 } from "./frame-source.ts";

const require = createRequire(join(process.env.PLAYWRIGHT_DIR ?? process.cwd(), "x.js"));
const { chromium } = require("playwright-core");
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const WASM = join(ROOT, "artifacts/web/public/mediapipe/wasm");
const pnpm = join(ROOT, "node_modules/.pnpm");
const VISION = readdirSync(pnpm).filter((d) => d.startsWith("@mediapipe+tasks-vision@")).map((d) => join(pnpm, d, "node_modules/@mediapipe/tasks-vision/vision_bundle.mjs")).find(existsSync);
const [listPath, out] = process.argv.slice(2);
if (!listPath || !out || !process.env.DET_TFLITE) throw new Error("usage: DET_TFLITE=... edet-real.mjs <list.tsv> <out dir>");
const FPS = 15, delegate = process.env.DET_DELEGATE === "GPU" ? "GPU" : "CPU";
mkdirSync(out, { recursive: true });
const rows = readFileSync(listPath, "utf8").replace(/^\uFEFF/, "").split("\n").filter(Boolean).map((l) => l.trim().split("\t"));
const source = new FrameSource(); // unique address per video + hash of every picture the page got (1 Jan 2027)
let frames = null;
const b = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: (process.env.CHROME_ARGS ?? "").split(" ").filter(Boolean) });
const p = await (await b.newContext()).newPage();
await p.route("https://kx.local/**", (r) => {
  const u = new URL(r.request().url());
  const send = (path, type) => r.fulfill({ body: readFileSync(path), contentType: type });
  if (u.pathname === "/") return r.fulfill({ body: "<!doctype html><title>kx</title>", contentType: "text/html" });
  if (u.pathname === "/vision.mjs") return send(VISION, "text/javascript");
  if (u.pathname === "/det.tflite") return send(process.env.DET_TFLITE, "application/octet-stream");
  if (u.pathname.startsWith("/wasm/")) return send(join(WASM, u.pathname.slice(6)), u.pathname.endsWith(".wasm") ? "application/wasm" : "text/javascript");
  const picture = source.serve(u.pathname);
  if (picture) return r.fulfill({ body: picture, contentType: "image/jpeg", headers: { "cache-control": "no-store" } });
  return r.fulfill({ status: 404, body: "" });
});
await p.goto("https://kx.local/");
await p.evaluate(LOAD_IN_PAGE);
await p.evaluate(async (delegate) => {
  const v = await import("/vision.mjs");
  const fileset = await v.FilesetResolver.forVisionTasks("/wasm");
  window.od = await v.ObjectDetector.createFromOptions(fileset, { baseOptions: { modelAssetPath: "/det.tflite", delegate }, runningMode: "IMAGE", scoreThreshold: 0.25, maxResults: 10, categoryAllowlist: ["person"] });
}, delegate);
try {
  for (const [id, path] of rows) {
    const dst = join(out, `${id}.det.json.gz`);
    if (existsSync(dst) || !path || !existsSync(path)) continue;
    const t0 = Date.now();
    frames = mkdtempSync(join(tmpdir(), "kx-edet-"));
    try {
      execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", path, "-vf", `fps=${FPS}`, "-q:v", "3", join(frames, "f%05d.jpg")]);
      const names = readdirSync(frames).filter((f) => f.endsWith(".jpg")).sort(), n = names.length;
      source.open(frames, sha256(readFileSync(path)));
      const res = await p.evaluate(async (urls) => {
        const boxes = [], ms = [], pics = [];
        for (const url of urls) {
          const { img: im, sha } = await window.__loadFrame(url);
          const W = im.naturalWidth, H = im.naturalHeight; pics.push([sha, W, H]);
          const a = performance.now(); const r = window.od.detect(im); ms.push(performance.now() - a);
          boxes.push(r.detections.map((d) => { const bb = d.boundingBox; return [bb.originX / W, bb.originY / H, (bb.originX + bb.width) / W, (bb.originY + bb.height) / H, d.categories[0].score].map((x) => Math.round(x * 1e4) / 1e4); }));
        }
        return { boxes, ms, pics };
      }, names.map((f) => source.url(f)));
      names.forEach((f, i) => source.check(f, ...res.pics[i])); // throws: nothing is written for this video
      const ms = [...res.ms].sort((x, y) => x - y);
      writeFileSync(dst, gzipSync(JSON.stringify({ format: "kynex-hybrid-det/1", id, fps: FPS, detector: "efficientdet_lite0_int8", delegate, msMedian: Math.round(ms[ms.length >> 1] * 10) / 10, boxes: res.boxes, proof: source.proof(names) })));
      console.log(`${id}\t${n} frames\t${((Date.now() - t0) / 1000).toFixed(0)} s\tmedian ${ms[ms.length >> 1].toFixed(1)} ms`);
    } finally { rmSync(frames, { recursive: true, force: true }); frames = null; }
  }
} finally { await b.close(); }
