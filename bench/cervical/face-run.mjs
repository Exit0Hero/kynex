// DEVELOPMENT ONLY. Runs the pose and face models over pictures of recordings kept outside the repository.
//   node bench/cervical/face-run.mjs <frames dir> <pose.task> <face.task> <out dir> <clips|rolled|cost> <playwright-core dir> id[:n] ...
import { createReadStream, existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join, normalize } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const [frames, pose, face, out, mode, pw, ...ids] = process.argv.slice(2);
const here = dirname(fileURLToPath(import.meta.url)), web = join(here, "../../artifacts/web");
const TYPES = { html: "text/html", mjs: "text/javascript", js: "text/javascript", wasm: "application/wasm", jpg: "image/jpeg" };
const server = createServer((q, r) => {
  const u = decodeURIComponent(new URL(q.url, "http://x").pathname);
  const f = u === "/" ? join(here, "face-page.html") : u === "/pose.task" ? pose : u === "/face.task" ? face : u.startsWith("/lib/") ? join(web, "node_modules/@mediapipe/tasks-vision", u.slice(5)) : u.startsWith("/wasm/") ? join(web, "public/mediapipe/wasm", u.slice(6)) : u.startsWith("/frames/") ? join(frames, u.slice(8)) : "";
  if (!f || normalize(u).includes("..") || !existsSync(f)) return void r.writeHead(404).end();
  r.writeHead(200, { "content-type": TYPES[f.split(".").pop()] ?? "application/octet-stream" });
  createReadStream(f).pipe(r);
}).listen(0, "127.0.0.1");
await new Promise((d) => server.once("listening", d));
const { chromium } = await import(pathToFileURL(join(pw, "index.mjs")).href);
const b = await chromium.launch({ channel: "chrome", headless: false });
const p = await b.newPage();
p.on("pageerror", (e) => console.log("PAGE ERROR", e.message.slice(0, 200)));
await p.goto(`http://127.0.0.1:${server.address().port}/`);
await p.waitForFunction(() => window.ready, null, { timeout: 30000 });
await p.evaluate(() => models());
mkdirSync(out, { recursive: true });
for (const spec of ids) {
  const [id, k] = spec.split(":"), n = readdirSync(join(frames, id)).length;
  const r = mode === "clips" ? await p.evaluate(([i, c]) => clip(i, c, 1000 / 12), [id, n]) : mode === "cost" ? await p.evaluate(([i, c]) => cost(i, c), [id, Math.min(n, 60)]) : await p.evaluate(([i, c]) => rolled(i, c, [0, -30, -20, -10, 10, 20, 30]), [id, Number(k ?? 1)]);
  writeFileSync(join(out, `${mode}-${id}${k ? "-" + k : ""}.json`), JSON.stringify(r));
  console.log(mode, id, k ?? "", mode === "cost" ? JSON.stringify(r) : mode === "clips" ? `${r.length} pictures, face on ${r.filter((x) => x.m).length}` : `${r.filter((x) => x.m).length} of ${r.length}`);
}
await b.close();
server.close();
