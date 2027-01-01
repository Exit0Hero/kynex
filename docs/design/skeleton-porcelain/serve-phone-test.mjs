// Serves the skeleton phone test on the home Wi-Fi only, for as long as it runs. Serves exactly the files listed here: no saved movement, no video.
// node serve-phone-test.mjs <certDir> <mockups folder> <result folder> [port]
import https from "node:https"; import { existsSync, readFileSync, writeFileSync } from "node:fs"; import { dirname, join, normalize } from "node:path"; import { fileURLToPath } from "node:url";
const [certs, mock, results, port = "3446"] = process.argv.slice(2), here = dirname(fileURLToPath(import.meta.url)), root = join(here, "../../.."), pub = join(root, "artifacts/web/public");
const fixed = { "/": join(here, "phone-test.html"), "/bones.js": join(here, "bones.js"), "/skeleton.js": join(mock, "skeleton-v1/skeleton.js"), "/models/pose_landmarker_full.task": join(pub, "models/pose_landmarker_full.task"),
  "/vision_bundle.mjs": join(root, "node_modules/.pnpm/@mediapipe+tasks-vision@1.2.3/node_modules/@mediapipe/tasks-vision/vision_bundle.mjs") };
const type = (p) => (/\.m?js$/.test(p) ? "text/javascript" : p.endsWith(".wasm") ? "application/wasm" : p.endsWith(".html") ? "text/html" : "application/octet-stream");
const find = (u) => { if (fixed[u]) return fixed[u]; for (const [pre, dir] of [["/vendor/", join(mock, "skeleton-v2/vendor")], ["/mediapipe/wasm/", join(pub, "mediapipe/wasm")]]) if (u.startsWith(pre)) { const p = normalize(join(dir, u.slice(pre.length))); return p.startsWith(normalize(dir)) ? p : null; } return null; };
https.createServer({ key: readFileSync(join(certs, "key.pem")), cert: readFileSync(join(certs, "cert.pem")) }, (req, res) => {
  if (req.method === "POST" && req.url === "/result") { let b = ""; req.on("data", (d) => { b += d; if (b.length > 2e5) req.destroy(); }); req.on("end", () => { try { const r = JSON.parse(b); writeFileSync(join(results, `skeleton-phone-${String(r.at).replace(/\W/g, "-").slice(0, 24)}.json`), JSON.stringify(r, null, 1)); res.writeHead(200); } catch { res.writeHead(400); } res.end(); }); return; }
  const p = find(new URL(req.url, "https://x").pathname); if (!p || !existsSync(p)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "content-type": type(p), "cache-control": "no-store" }); res.end(readFileSync(p));
}).listen(+port, "0.0.0.0", () => console.log(`skeleton phone test on :${port}`));
