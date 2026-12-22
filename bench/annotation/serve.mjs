// Serves only the annotation tool (annotate.html, format.mjs) on http://127.0.0.1:8765 so its module script loads.
// Videos are opened from the annotator's own disk with the file picker and never pass through this server.
// usage: node bench/annotation/serve.mjs
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const here = fileURLToPath(new URL(".", import.meta.url));
const files = { "/": ["annotate.html", "text/html"], "/annotate.html": ["annotate.html", "text/html"], "/format.mjs": ["format.mjs", "text/javascript"] };
createServer((req, res) => {
  const f = files[new URL(req.url ?? "/", "http://x").pathname];
  if (!f) { res.writeHead(404).end(); return; }
  res.writeHead(200, { "content-type": `${f[1]}; charset=utf-8`, "cache-control": "no-store" }).end(readFileSync(here + f[0]));
}).listen(8765, "127.0.0.1", () => console.log("Annotation tool: http://127.0.0.1:8765/"));
