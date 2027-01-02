// DEVELOPMENT ONLY: extracts MediaPipe Pose landmarks from many videos OFFLINE with the model and WASM runtime the app
// ships (artifacts/web/public/models/pose_landmarker_full.task, public/mediapipe/wasm, @mediapipe/tasks-vision), in
// VIDEO mode, frame by frame at a fixed rate, and times every detectForVideo call. Self-contained: no app server; the
// page and every file are served by Playwright from this repository. Nothing leaves the machine.
//
// CHROME_ARGS overrides the browser flags (default --disable-gpu; a Chrome without software GL needs
// "--use-angle=swiftshader --enable-unsafe-swiftshader").
//   LIST=list.tsv OUT=/dir FPS=15 NUM_POSES=1 MAX_S=60 PLAYWRIGHT_DIR=/dir/with/playwright-core CHROME=/path/chrome \
//     node bench/camera/extract-batch.mjs
// TASK=face (23 Dec 2026, neck investigation): runs MediaPipe Face Landmarker instead (MODEL = face_landmarker.task,
// one face, facial transformation matrix on) and writes <OUT>/<id>.face.json.gz: per frame [t, yaw, pitch, roll,
// eye distance in pixels] in degrees from the face's rotation matrix ([t] = no face), plus detectMs and meta.
// list.tsv: one "<id>\t<video path>" per line. Writes <OUT>/<id>.pf.json.gz (format kynex-diag-pf/1, as extract.mjs,
// plus `detectMs` per frame and `meta`) and prints one summary line per video.
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { FrameSource, LOAD_IN_PAGE, sha256 } from "./frame-source.ts";

const require = createRequire(join(process.env.PLAYWRIGHT_DIR ?? process.cwd(), "x.js"));
const { chromium } = require("playwright-core");
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const WEB = join(ROOT, "artifacts/web");
// DELEGATE=GPU uses the app's first-choice delegate (needs a Chrome with GPU access, e.g.
// CHROME_ARGS="--enable-gpu --use-angle=d3d11"). HEIGHT=480 resizes frames to that height (aspect kept) before inference.
const DELEGATE = process.env.DELEGATE === "GPU" ? "GPU" : "CPU", HEIGHT = process.env.HEIGHT ? Number(process.env.HEIGHT) : null;
const FPS = Number(process.env.FPS ?? 15), NUM_POSES = Number(process.env.NUM_POSES ?? 1), OUT = process.env.OUT ?? "bench/out/extract";
const FACE = process.env.TASK === "face";
// CONF=0.4 (24 Dec 2026, missed-reps candidate A): sets minPoseDetectionConfidence, minPosePresenceConfidence and
// minTrackingConfidence together. Unset = MediaPipe's defaults (0.5), as the app ships.
const CONF = process.env.CONF ? Number(process.env.CONF) : null;
// CONF_DET / CONF_PRES / CONF_TRACK (attempt 2): set each threshold on its own (unset ones fall back to CONF, then 0.5).
const CONFS = { det: Number(process.env.CONF_DET ?? CONF ?? 0.5), pres: Number(process.env.CONF_PRES ?? CONF ?? 0.5), track: Number(process.env.CONF_TRACK ?? CONF ?? 0.5) };
const MODEL = process.env.MODEL ?? join(WEB, "public/models/pose_landmarker_full.task");
const WASM = join(WEB, "public/mediapipe/wasm");
const VISION = findVision();
function findVision() {
  const pnpm = join(ROOT, "node_modules/.pnpm");
  for (const d of readdirSync(pnpm)) if (d.startsWith("@mediapipe+tasks-vision@")) {
    const f = join(pnpm, d, "node_modules/@mediapipe/tasks-vision/vision_bundle.mjs");
    if (existsSync(f)) return f;
  }
  throw new Error("@mediapipe/tasks-vision not found in node_modules/.pnpm");
}
mkdirSync(OUT, { recursive: true });
const list = readFileSync(process.env.LIST, "utf8").split("\n").map((l) => l.trim()).filter(Boolean).map((l) => l.split("\t"));

const b = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: (process.env.CHROME_ARGS ?? "--disable-gpu").split(" ").filter(Boolean) });
const p = await (await b.newContext()).newPage();
const source = new FrameSource(); // unique address per video + hash of every picture the page got (1 Jan 2027)
let frameDir = null;
await p.route("https://kx.local/**", (r) => {
  const u = new URL(r.request().url());
  const send = (path, type) => r.fulfill({ body: readFileSync(path), contentType: type, headers: { "access-control-allow-origin": "*" } });
  if (u.pathname === "/") return r.fulfill({ body: "<!doctype html><title>kx</title>", contentType: "text/html" });
  if (u.pathname === "/vision.mjs") return send(VISION, "text/javascript");
  if (u.pathname === "/model.task") return send(MODEL, "application/octet-stream");
  if (u.pathname.startsWith("/wasm/")) return send(join(WASM, u.pathname.slice(6)), u.pathname.endsWith(".wasm") ? "application/wasm" : "text/javascript");
  const picture = source.serve(u.pathname);
  if (picture) return r.fulfill({ body: picture, contentType: "image/jpeg", headers: { "cache-control": "no-store" } });
  return r.fulfill({ status: 404, body: "" });
});
await p.goto("https://kx.local/"); // https: the page needs crypto.subtle; still served only from this script
await p.evaluate(LOAD_IN_PAGE);
// A fresh landmarker per video: VIDEO mode tracks from the previous frame's region, so one landmarker shared across
// videos starts each new video from the last one's region and can stay locked on a wrong region for many seconds
// (Drive lunges (1): hips placed outside the picture for 11 s; extracted alone, the whole body from frame 1).
const newLandmarker = () => p.evaluate(async ([numPoses, delegate, face, conf]) => {
  window.__lm?.close();
  const v = await import("/vision.mjs");
  const fileset = await v.FilesetResolver.forVisionTasks("/wasm");
  window.__lm = face
    ? await v.FaceLandmarker.createFromOptions(fileset, { baseOptions: { modelAssetPath: "/model.task", delegate }, runningMode: "VIDEO", numFaces: 1, outputFacialTransformationMatrixes: true })
    : await v.PoseLandmarker.createFromOptions(fileset, { baseOptions: { modelAssetPath: "/model.task", delegate }, runningMode: "VIDEO", numPoses, minPoseDetectionConfidence: conf.det, minPosePresenceConfidence: conf.pres, minTrackingConfidence: conf.track });
}, [NUM_POSES, DELEGATE, FACE, CONFS]);
const ua = await p.evaluate(() => {
  // Record the WebGL renderer so a GPU run can be confirmed (and a software fallback seen), not assumed.
  const gl = document.createElement("canvas").getContext("webgl2"), ext = gl?.getExtension("WEBGL_debug_renderer_info");
  return `${navigator.userAgent} | renderer: ${gl ? gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) : "no webgl2"}`;
});
console.error("browser:", ua);
let tBase = 0;
for (const [id, video] of list) {
  const init = Date.now();
  await newLandmarker();
  const initMs = Date.now() - init;
  frameDir = mkdtempSync(join(tmpdir(), "kx-frames-"));
  try {
    const limit = process.env.MAX_S ? ["-t", process.env.MAX_S] : [];
    execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", video, ...limit, "-vf", HEIGHT ? `fps=${FPS},scale=-2:${HEIGHT}` : `fps=${FPS}`, "-q:v", "3", join(frameDir, "f%05d.jpg")]);
    source.open(frameDir, sha256(readFileSync(video)));
    const files = readdirSync(frameDir).filter((f) => f.endsWith(".jpg")).sort();
    const frames = [], detectMs = [], extra = {}; // extra: frame index -> further poses (NUM_POSES > 1), model order
    let people = 0, multi = 0;
    for (let i = 0; i < files.length; i++) {
      const t = Math.round((i * 1000) / FPS);
      const r = await p.evaluate(async ([url, ts]) => {
        const { img, sha } = await window.__loadFrame(url), pic = { sha, w: img.naturalWidth, h: img.naturalHeight };
        const bmp = await createImageBitmap(img);
        const a = performance.now();
        const r = window.__lm.detectForVideo(bmp, ts);
        const ms = performance.now() - a;
        bmp.close();
        const r4 = (x) => Math.round((x ?? 0) * 1e4) / 1e4;
        if (r.faceLandmarks) {
          // Face: Euler angles from the rotation part of the column-major 4x4 matrix (R[i][j] = m[j*4+i]).
          const m = r.facialTransformationMatrixes?.[0]?.data, lm = r.faceLandmarks[0];
          if (!m || !lm) return { pic, ms, n: 0, pf: null, extra: [] };
          const R = (i, j) => m[j * 4 + i], D = 180 / Math.PI, r1 = (x) => Math.round(x * 10) / 10;
          const yaw = Math.atan2(R(0, 2), R(2, 2)) * D, pitch = Math.atan2(-R(1, 2), Math.hypot(R(0, 2), R(2, 2))) * D, roll = Math.atan2(R(1, 0), R(1, 1)) * D;
          const eye = Math.hypot((lm[33].x - lm[263].x) * img.naturalWidth, (lm[33].y - lm[263].y) * img.naturalHeight);
          return { pic, ms, n: 1, pf: [ts, r1(yaw), r1(pitch), r1(roll), r1(eye)], extra: [] };
        }
        if (!r.landmarks?.[0]) return { pic, ms, n: 0, pf: null, extra: [] };
        const pack = (k) => {
          const out = [ts, r4(img.naturalWidth / img.naturalHeight)];
          for (const q of r.landmarks[k]) out.push(r4(q.x), r4(q.y), r4(q.z), r4(q.visibility), typeof q.presence === "number" ? r4(q.presence) : -1);
          for (const q of r.worldLandmarks[k]) out.push(r4(q.x), r4(q.y), r4(q.z), r4(q.visibility));
          return out;
        };
        return { pic, ms, n: r.landmarks.length, pf: pack(0), extra: r.landmarks.slice(1).map((_, k) => pack(k + 1)) };
      }, [source.url(files[i]), tBase + t]);
      source.check(files[i], r.pic.sha, r.pic.w, r.pic.h); // throws: the run stops and nothing is written for this video
      detectMs.push(Math.round(r.ms * 10) / 10);
      if (r.pf) { r.pf[0] = t; people++; }
      if (r.n > 1) { multi++; extra[frames.length] = r.extra.map((e) => ((e[0] = t), e)); }
      frames.push(r.pf ?? [t]);
    }
    tBase += Math.round((files.length * 1000) / FPS) + 1000;
    const sorted = [...detectMs].sort((x, y) => x - y), q = (f) => sorted[Math.min(sorted.length - 1, Math.floor(f * sorted.length))] ?? null;
    const meta = { video: video.split(/[\\/]/).pop(), fps: FPS, numPoses: NUM_POSES, model: MODEL.split(/[\\/]/).pop(), delegate: DELEGATE, height: HEIGHT, conf: CONFS, initMs, userAgent: ua, frames: frames.length, withPerson: people, multiPerson: multi, detectMsMedian: q(0.5), detectMsP95: q(0.95), ...source.proof(files) };
    writeFileSync(join(OUT, `${id}.${FACE ? "face" : "pf"}.json.gz`), gzipSync(JSON.stringify({ format: FACE ? "kynex-face/1" : "kynex-diag-pf/1", source: meta.video, fps: FPS, frames, ...(Object.keys(extra).length ? { extra } : {}), detectMs, meta })));
    console.log([id, meta.frames, meta.withPerson, meta.multiPerson, meta.detectMsMedian, meta.detectMsP95].join("\t"));
  } finally { rmSync(frameDir, { recursive: true, force: true }); }
}
await b.close();
