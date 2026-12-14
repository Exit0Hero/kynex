// DEVELOPMENT DIAGNOSTIC ONLY: LAN HTTPS server for bench.html (camera needs a secure context). Serves only the bench
// page, the MediaPipe runtime module, its wasm and the pose model; nothing is uploaded or logged.
// node serve.mjs <repoRoot> <certDir>   ->  https://<lan-ip>:3444/bench.html
import https from "node:https"; import { readFileSync, existsSync } from "node:fs"; import { join, normalize, extname } from "node:path";
const [root, certDir] = process.argv.slice(2);
const pub = join(root, "artifacts/web/public");
const tv = join(root, "node_modules/.pnpm/@mediapipe+tasks-vision@1.2.3/node_modules/@mediapipe/tasks-vision");
const types = { ".gz": "application/octet-stream", ".mp4": "video/mp4", ".html": "text/html", ".mjs": "text/javascript", ".js": "text/javascript", ".wasm": "application/wasm", ".task": "application/octet-stream", ".tflite": "application/octet-stream" };
const map = (u) => {
  if (u === "/bench.html") return join(root, "bench/camera/bottleneck/bench.html");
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
  const p = map(new URL(req.url, "https://x").pathname);
  if (!p || !existsSync(p)) { res.writeHead(404); res.end(); return; }
  const buf = readFileSync(p), type = types[extname(p)] ?? "application/octet-stream";
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? ""); // media seeking needs byte ranges
  if (m) { const a = m[1] ? +m[1] : 0, b = m[2] ? Math.min(+m[2], buf.length - 1) : buf.length - 1;
    res.writeHead(206, { "content-type": type, "accept-ranges": "bytes", "content-range": `bytes ${a}-${b}/${buf.length}`, "content-length": b - a + 1, "cache-control": "no-store" }); res.end(buf.subarray(a, b + 1)); return; }
  res.writeHead(200, { "content-type": type, "accept-ranges": "bytes", "content-length": buf.length, "cache-control": "no-store" }); res.end(buf);
}).listen(3444, "0.0.0.0", () => console.log("bench on :3444"));
