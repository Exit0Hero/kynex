// Serves the angle-marking page and its pictures on this computer only (127.0.0.1), and saves the marks to
// <frames dir>/../kynex-angle-marks.json after every click, so the person marking never handles a file. Nothing leaves
// the laptop. Development only.   node bench/camera/angle-reference/serve.mjs <frames dir> [port]
import { createServer } from "node:http";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname, basename, extname } from "node:path";
import { fileURLToPath } from "node:url";

const frames = process.argv[2], port = Number(process.argv[3] ?? 8765);
if (!frames || !existsSync(join(frames, "tasks.json"))) { console.error("usage: serve.mjs <frames dir with tasks.json> [port]"); process.exit(1); }
const page = join(dirname(fileURLToPath(import.meta.url)), "annotate.html");
const out = join(dirname(frames), "kynex-angle-marks.json");
const type = { ".html": "text/html; charset=utf-8", ".json": "application/json", ".jpg": "image/jpeg", ".png": "image/png" };
createServer((req, res) => {
  const url = decodeURIComponent((req.url ?? "/").split("?")[0]);
  if (url === "/marks" && req.method === "POST") {
    let body = ""; req.on("data", (d) => { body += d; if (body.length > 5e6) req.destroy(); });
    req.on("end", () => { try { JSON.parse(body); writeFileSync(out, body); res.writeHead(204).end(); } catch { res.writeHead(400).end(); } });
    return;
  }
  if (url === "/marks") { if (!existsSync(out)) return res.writeHead(404).end(); return res.writeHead(200, { "content-type": type[".json"] }).end(readFileSync(out)); }
  const file = url === "/" ? page : url.startsWith("/frames/") ? join(frames, basename(url)) : null;
  if (!file || !existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, { "content-type": type[extname(file)] ?? "application/octet-stream", "cache-control": "no-store" }).end(readFileSync(file));
}).listen(port, "127.0.0.1", () => console.log(`marking page: http://127.0.0.1:${port}/  (marks saved to ${out})`));
