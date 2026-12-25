// DEVELOPMENT DIAGNOSTIC ONLY: LAN HTTPS server for bench.html (camera needs a secure context). Serves only the bench
// page, the MediaPipe runtime module, its wasm and the pose model; nothing is uploaded or logged, except that
// heavy-phone.html POSTs its timing summary (no images, no landmarks) to RESULT_DIR on this machine when that is set.
// node serve.mjs <repoRoot> <certDir>   ->  https://<lan-ip>:3444/bench.html
import https from "node:https"; import { stripTypeScriptTypes } from "node:module"; import { readFileSync, existsSync, writeFileSync } from "node:fs"; import { join, normalize, extname } from "node:path";
const [root, certDir] = process.argv.slice(2);
const pub = join(root, "artifacts/web/public");
const tv = join(root, "node_modules/.pnpm/@mediapipe+tasks-vision@1.2.3/node_modules/@mediapipe/tasks-vision");
const types = { ".gz": "application/octet-stream", ".mp4": "video/mp4", ".html": "text/html", ".mjs": "text/javascript", ".js": "text/javascript", ".wasm": "application/wasm", ".task": "application/octet-stream", ".tflite": "application/octet-stream", ".onnx": "application/octet-stream" };
const map = (u) => {
  if (u === "/bench.html") return join(root, "bench/camera/bottleneck/bench.html");
  // Full vs Heavy phone timing (22 Dec 2026). Heavy is not in the app's public folder: HEAVY_MODEL = path to the official file.
  if (u === "/heavy-phone.html") return join(root, "bench/camera/bottleneck/heavy-phone.html");
  if (u === "/models/pose_landmarker_heavy.task") return process.env.HEAVY_MODEL ?? null;
  // Lite vs Full phone test (25 Dec 2026). Lite is not in the app's public folder: LITE_MODEL = path to the official file.
  // Light person detector (25 Dec 2026): bench page, shared code, ONNX Runtime Web (MIT) and the Apache-2.0 detector files.
  if (u === "/appearance-bench.html") return join(root, "bench/camera/appearance/appearance-bench.html");
  if (u === "/detector-bench.html") return join(root, "bench/camera/detector/detector-bench.html");
  { const d = /^\/detector\/(det-core|det-worker)\.js$/.exec(u); if (d) return join(root, `bench/camera/detector/${d[1]}.js`); }
  { const o = /^\/ort\/(ort[\w.-]*\.(mjs|wasm))$/.exec(u); if (o && process.env.ORT_DIST) return join(process.env.ORT_DIST, o[1]); }
  { const m = /^\/detmodels\/((picodet_(xs|s)_320_coco_lcnet|nanodet-plus-m_320)\.onnx)$/.exec(u); if (m && process.env.DET_DIR) return join(process.env.DET_DIR, m[1]); }
  // Consolidated phone session (25 Dec 2026): page, detector worker, and three app modules served type-stripped from source.
  if (u === "/phone-session.html") return join(root, "bench/camera/bottleneck/phone-session.html");
  if (u === "/phone-det-worker.js") return join(root, "bench/camera/bottleneck/phone-det-worker.js");
  { const a = /^\/applib\/(subject-continuity|hybrid-gate|person-detector-core)\.js$/.exec(u); if (a) return { ts: join(root, `artifacts/web/src/lib/${a[1]}.ts`) }; }
  if (u === "/lite-phone.html") return join(root, "bench/camera/bottleneck/lite-phone.html");
  if (u === "/models/pose_landmarker_lite.task") return process.env.LITE_MODEL ?? null;
  if (u === "/vision_bundle.mjs") return join(tv, "vision_bundle.mjs");
  // Adaptive-person Stage 3A (development subjects only): harness, bundled SubjectContinuity, Multi-View videos + caches.
  if (u === "/adaptive/composite.html") return join(root, "bench/camera/adaptive/composite.html");
  if (u === "/adaptive/sc.mjs") return process.env.ADAPTIVE_SC ?? null;
  if (u === "/detmodels/ssd_mobilenet_v2.tflite") return process.env.DET_MODEL ?? null; // official Google file, verified MD5
  const dev = /^\/(videos|cache)\/(subject_00[12]_[a-z_]+\.(mp4|mpf\.json\.gz))$/.exec(u); // subjects 1-2 only (development split)
  if (dev && process.env.MULTIVIEW) return dev[1] === "videos" ? join(process.env.MULTIVIEW, "multiview/videos", dev[2]) : join(process.env.MULTIVIEW, "derived/multiview", dev[2]);
  if (u.startsWith("/mediapipe/wasm/") || u.startsWith("/models/")) { const p = normalize(join(pub, u)); return p.startsWith(normalize(pub)) ? p : null; }
  return null;
};
https.createServer({ key: readFileSync(join(certDir, "key.pem")), cert: readFileSync(join(certDir, "cert.pem")) }, (req, res) => {
  if (req.method === "POST" && req.url === "/progress") { // heavy-phone.html heartbeat: one short status line
    let body = ""; req.on("data", (d) => { body += d; if (body.length > 1000) req.destroy(); });
    req.on("end", () => { console.log(new Date().toISOString().slice(11, 19), req.socket.remoteAddress, "progress:", body.replace(/\s+/g, " ")); res.writeHead(204); res.end(); });
    return;
  }
  if (req.method === "POST" && req.url === "/result" && process.env.RESULT_DIR) { // timings only (heavy-phone.html), capped at 4 MB
    let body = ""; req.on("data", (d) => { body += d; if (body.length > 4e6) req.destroy(); });
    req.on("end", () => { try { JSON.parse(body); const f = join(process.env.RESULT_DIR, `${(req.headers.referer ?? '').includes('phone-session') ? 'session' : (req.headers.referer ?? '').includes('lite-phone') ? 'lite' : 'heavy'}-phone-${Date.now()}.json`); writeFileSync(f, body); console.log("saved", f); res.writeHead(200); } catch { res.writeHead(400); } res.end(); });
    return;
  }
  let p = map(new URL(req.url, "https://x").pathname);
  if (p && typeof p === "object") { // app TypeScript module: strip types, point its imports at the served .js names
    if (!existsSync(p.ts)) { res.writeHead(404); res.end(); return; }
    const js = stripTypeScriptTypes(readFileSync(p.ts, "utf8")).replace(/from "\.\/([\w-]+)\.ts"/g, 'from "/applib/$1.js"');
    res.writeHead(200, { "content-type": "text/javascript", "cache-control": "no-store", ...(process.env.ISOLATE === "1" ? { "cross-origin-resource-policy": "same-origin" } : {}) }); res.end(js); return;
  }
  if (process.env.LOG_REQUESTS) console.log(new Date().toISOString().slice(11, 19), req.socket.remoteAddress, req.method, req.url, p && existsSync(p) ? 200 : 404);
  if (!p || !existsSync(p)) { res.writeHead(404); res.end(); return; }
  const buf = readFileSync(p), type = types[extname(p)] ?? "application/octet-stream";
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? ""); // media seeking needs byte ranges
  if (m) { const a = m[1] ? +m[1] : 0, b = m[2] ? Math.min(+m[2], buf.length - 1) : buf.length - 1;
    res.writeHead(206, { "content-type": type, "accept-ranges": "bytes", "content-range": `bytes ${a}-${b}/${buf.length}`, "content-length": b - a + 1, "cache-control": "no-store" }); res.end(buf.subarray(a, b + 1)); return; }
  res.writeHead(200, { "content-type": type, "accept-ranges": "bytes", "content-length": buf.length, "cache-control": "no-store", ...(process.env.ISOLATE === "1" ? { "cross-origin-opener-policy": "same-origin", "cross-origin-embedder-policy": "require-corp", "cross-origin-resource-policy": "same-origin" } : {}) }); res.end(buf);
}).listen(3444, "0.0.0.0", () => console.log("bench on :3444"));
