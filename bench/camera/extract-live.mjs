// DEVELOPMENT ONLY (benchmark tooling, 13 Dec): like extract.mjs, but keeps EVERY detected pose per frame with the live
// experimental numPoses (2), so the live person-selection layer (SubjectContinuity) can be replayed offline.
// Output format kynex-multi-pf/1: frames[i] = [pf, pf?] (each pf in the camera-diag packFrame layout); [] = no person.
// Original note: extracts MediaPipe Pose landmarks from a development video OFFLINE, frame by frame at a fixed rate,
// with the same model files and runtime the app ships (/mediapipe/wasm, /models/pose_landmarker_full.task, VIDEO mode),
// inside the app's own origin. Real-time speed does not matter, so the result is the same on a fast or slow machine.
// Output: gzip JSON { format, numPoses, source, fps, frames: [pf...] } (pf = camera-diag packFrame layout,
// lib/motion-experimental/src/replay.ts unpackDiagFrame). Nothing leaves the machine.
//   BASE=http://localhost:8090 VIDEO=/path.y4m FPS=15 OUT=bench/camera/inputs/x.pf.json.gz PLAYWRIGHT_DIR=... node bench/camera/extract.mjs
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
const require = createRequire(join(process.env.PLAYWRIGHT_DIR ?? process.cwd(), "x.js"));
const { chromium } = require("playwright-core");
const BASE = process.env.BASE ?? "http://localhost:8090", FPS = Number(process.env.FPS ?? 15);
const dir = mkdtempSync(join(tmpdir(), "kynex-frames-"));
try {
  const extra = process.env.MAX_S ? ["-t", process.env.MAX_S] : [];
  execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", process.env.VIDEO, ...extra, "-vf", `fps=${FPS}`, "-q:v", "3", join(dir, "f%05d.jpg")]);
  const files = readdirSync(dir).filter((f) => f.endsWith(".jpg")).sort();
  const b = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", headless: true });
  const p = await (await b.newContext()).newPage();
  await p.route("**/__frame/*", (r) => r.fulfill({ body: readFileSync(join(dir, r.request().url().split("/").pop())), contentType: "image/jpeg" }));
  await p.goto(`${BASE}/`); await p.waitForTimeout(1500);
  await p.evaluate(async (numPoses) => {
    const v = await import("/node_modules/.vite/deps/@mediapipe_tasks-vision.js");
    const fileset = await v.FilesetResolver.forVisionTasks("/mediapipe/wasm");
    const make = (delegate) => v.PoseLandmarker.createFromOptions(fileset, { baseOptions: { modelAssetPath: "/models/pose_landmarker_full.task", delegate }, runningMode: "VIDEO", numPoses });
    window.__lm = await make("CPU");
  }, Number(process.env.NUM_POSES ?? 2));
  const frames = [];
  for (let i = 0; i < files.length; i++) {
    const t = Math.round((i * 1000) / FPS);
    const pf = await p.evaluate(async ([name, t]) => {
      const img = new Image(); img.src = `/__frame/${name}`; await img.decode();
      const bmp = await createImageBitmap(img);
      const r = window.__lm.detectForVideo(bmp, t); bmp.close();
      const r4 = (x) => Math.round((x ?? 0) * 1e4) / 1e4;
      const poses = [];
      for (let k = 0; k < (r.landmarks?.length ?? 0); k++) {
        const out = [t, r4(img.naturalWidth / img.naturalHeight)];
        for (const q of r.landmarks[k]) out.push(r4(q.x), r4(q.y), r4(q.z), r4(q.visibility), typeof q.presence === "number" ? r4(q.presence) : -1);
        for (const q of r.worldLandmarks[k]) out.push(r4(q.x), r4(q.y), r4(q.z), r4(q.visibility));
        poses.push(out);
      }
      return poses;
    }, [files[i], t]);
    frames.push(pf);
  }
  await b.close();
  writeFileSync(process.env.OUT, gzipSync(JSON.stringify({ format: "kynex-multi-pf/1", numPoses: Number(process.env.NUM_POSES ?? 2), source: process.env.VIDEO.split(/[\\/]/).pop(), fps: FPS, frames })));
  console.log(`${process.env.OUT}: ${frames.length} frames, ${frames.filter((f) => f.length > 0).length} with a person`);
} finally { rmSync(dir, { recursive: true, force: true }); }
