// Reads body points from a list of videos with the app's own pose model, no outline. LIST=list.tsv OUT=dir FPS=20 PLAYWRIGHT_DIR=.. CHROME=.. node bench/camera/reference/read-pose.mjs      list: id <tab> video
// Writes <id>.json: [{ t, H, ms, pf }]. Shares its frame checks with bench/camera/frame-source.ts.
import { createRequire } from "node:module"; import { execFileSync } from "node:child_process"; import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os"; import { dirname, join, resolve } from "node:path"; import { fileURLToPath } from "node:url"; import { FrameSource, LOAD_IN_PAGE, sha256 } from "../frame-source.ts";
const require = createRequire(join(process.env.PLAYWRIGHT_DIR ?? process.cwd(), "x.js")), { chromium } = require("playwright-core");
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../.."), WEB = join(ROOT, "artifacts/web/public"), pn = join(ROOT, "node_modules/.pnpm"), FPS = +(process.env.FPS ?? 5), OUT = process.env.OUT;
const VISION = join(pn, readdirSync(pn).find((d) => d.startsWith("@mediapipe+tasks-vision@")), "node_modules/@mediapipe/tasks-vision/vision_bundle.mjs");
mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: (process.env.CHROME_ARGS ?? "--enable-gpu --use-angle=d3d11").split(" ") }), p = await (await b.newContext()).newPage(), source = new FrameSource();
await p.route("https://kx.local/**", (r) => {
  const u = new URL(r.request().url()).pathname, send = (f, t) => r.fulfill({ body: readFileSync(f), contentType: t });
  if (u === "/") return r.fulfill({ body: "<!doctype html>", contentType: "text/html" });
  if (u === "/vision.mjs") return send(VISION, "text/javascript"); if (u === "/model.task") return send(process.env.MODEL ?? join(WEB, "models/pose_landmarker_full.task"), "application/octet-stream");
  if (u.startsWith("/wasm/")) return send(join(WEB, "mediapipe/wasm", u.slice(6)), u.endsWith(".wasm") ? "application/wasm" : "text/javascript");
  const pic = source.serve(u); return pic ? r.fulfill({ body: pic, contentType: "image/jpeg", headers: { "cache-control": "no-store" } }) : r.fulfill({ status: 404, body: "" });
});
await p.goto("https://kx.local/"); await p.evaluate(LOAD_IN_PAGE);
for (const [id, video, crop] of readFileSync(process.env.LIST, "utf8").split(/\r?\n/).filter(Boolean).map((l) => l.split("\t"))) {
  if (existsSync(join(OUT, `${id}.json`))) continue;
  await p.evaluate(async (process_delegate) => { window.lm?.close(); const v = await import("/vision.mjs"), fs = await v.FilesetResolver.forVisionTasks("/wasm"); window.lm = await v.PoseLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: "/model.task", delegate: process_delegate }, runningMode: "VIDEO", numPoses: 1, outputSegmentationMasks: false }); }, process.env.DELEGATE ?? "CPU"); // on the laptop the GPU outline reads back as zeros
  const dir = mkdtempSync(join(tmpdir(), "kx-read-"));
  try {
    execFileSync("ffmpeg", ["-v", "error", "-y", "-i", video, "-vf", `fps=${FPS}${crop ? "," + crop : ""}`, "-q:v", "2", join(dir, "f%05d.jpg")]); source.open(dir, sha256(readFileSync(video)));
    const files = readdirSync(dir).sort(), rows = [];
    for (let i = 0; i < files.length; i++) {
      const t = Math.round((i * 1000) / FPS);
      const r = await p.evaluate(async ([url, ts]) => {
        const { img, sha } = await window.__loadFrame(url), bmp = await createImageBitmap(img), W = img.naturalWidth, H = img.naturalHeight, a = performance.now(); let o = null;
        window.lm.detectForVideo(bmp, ts, (r) => {
          const L = r.landmarks[0]; if (!L) return; const q = (x) => Math.round((x ?? -1) * 1e4) / 1e4;
          o = { pf: [ts, q(W / H), ...L.flatMap((x) => [q(x.x), q(x.y), q(x.z), q(x.visibility), q(x.presence)]), ...r.worldLandmarks[0].flatMap((x) => [q(x.x), q(x.y), q(x.z), q(x.visibility)])] };
        });
        bmp.close(); return { sha, W, H, ms: performance.now() - a, o };
      }, [source.url(files[i]), t]);
      source.check(files[i], r.sha, r.W, r.H); rows.push({ t, H: r.H, ms: +r.ms.toFixed(1), ...(r.o ?? { pf: null }) });
    }
    writeFileSync(join(OUT, `${id}.json`), JSON.stringify(rows)); console.log(id, rows.length, "ms", rows.map((x) => x.ms).sort((x, y) => x - y)[rows.length >> 1]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
await b.close();
