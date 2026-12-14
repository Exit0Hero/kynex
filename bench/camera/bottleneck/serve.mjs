// DEVELOPMENT DIAGNOSTIC ONLY: LAN HTTPS server for bench.html (camera needs a secure context). Serves only the bench
// page, the MediaPipe runtime module, its wasm and the pose model; nothing is uploaded or logged.
// node serve.mjs <repoRoot> <certDir>   ->  https://<lan-ip>:3444/bench.html
import https from "node:https"; import { readFileSync, existsSync } from "node:fs"; import { join, normalize, extname } from "node:path";
const [root, certDir] = process.argv.slice(2);
const pub = join(root, "artifacts/web/public");
const tv = join(root, "node_modules/.pnpm/@mediapipe+tasks-vision@1.2.3/node_modules/@mediapipe/tasks-vision");
const types = { ".html": "text/html", ".mjs": "text/javascript", ".js": "text/javascript", ".wasm": "application/wasm", ".task": "application/octet-stream" };
const map = (u) => {
  if (u === "/bench.html") return join(root, "bench/camera/bottleneck/bench.html");
  if (u === "/vision_bundle.mjs") return join(tv, "vision_bundle.mjs");
  if (u.startsWith("/mediapipe/wasm/") || u.startsWith("/models/")) { const p = normalize(join(pub, u)); return p.startsWith(normalize(pub)) ? p : null; }
  return null;
};
https.createServer({ key: readFileSync(join(certDir, "key.pem")), cert: readFileSync(join(certDir, "cert.pem")) }, (req, res) => {
  const p = map(new URL(req.url, "https://x").pathname);
  if (!p || !existsSync(p)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "content-type": types[extname(p)] ?? "application/octet-stream", "cache-control": "no-store" }); res.end(readFileSync(p));
}).listen(3444, "0.0.0.0", () => console.log("bench on :3444"));
