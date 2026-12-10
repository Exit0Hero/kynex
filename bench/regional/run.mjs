// DEVELOPMENT-ONLY driver for artifacts/web/dev/regional-bench.html (Phase 6). Needs the Vite dev server and
// playwright-core in PLAYWRIGHT_DIR (not a repo dependency). Writes bench/out/regional/<name>.json.
//   PLAYWRIGHT_DIR=... node bench/regional/run.mjs http://localhost:5199 "name:query" ...
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(join(process.env.PLAYWRIGHT_DIR ?? process.cwd(), "x.js"));
const { chromium } = require("playwright-core");
const [base, ...runs] = process.argv.slice(2);
const out = join(dirname(fileURLToPath(import.meta.url)), "..", "out", "regional");
mkdirSync(out, { recursive: true });
const rss = () => { try { const rows = execSync("ps -eo pid=,ppid=,rss=").toString().trim().split("\n").map((l) => l.trim().split(/\s+/).map(Number)); const tree = new Set([process.pid]); let g = true; while (g) { g = false; for (const [p, pp] of rows) if (tree.has(pp) && !tree.has(p)) { tree.add(p); g = true; } } return rows.filter(([p]) => tree.has(p) && p !== process.pid).reduce((a, [, , r]) => a + r, 0) / 1024; } catch { return NaN; } };
for (const r of runs) {
  const [name, query] = r.split(/:(.*)/s);
  const browser = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", headless: true, args: ["--enable-precise-memory-info", ...(process.env.GPU === "1" ? ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] : ["--disable-gpu"])] });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  let peak = 0; const iv = setInterval(() => { peak = Math.max(peak, rss()); }, 1000);
  const t0 = Date.now();
  await page.goto(`${base}/dev/regional-bench.html?${query}`);
  await page.waitForFunction(() => window.__bench, null, { timeout: 1200000, polling: 500 });
  clearInterval(iv);
  const res = await page.evaluate(() => window.__bench);
  res.peakRssMB = peak; res.wallS = (Date.now() - t0) / 1000; res.pageErrors = errors; res.chrome = browser.version(); res.query = query;
  writeFileSync(join(out, `${name}.json`), JSON.stringify(res));
  const reg = res.frames.flatMap((f) => f.regional).map((x) => x.inferMs).filter(Number.isFinite).sort((a, b) => a - b);
  const pm = res.frames.map((f) => f.primaryMs).filter(Number.isFinite).sort((a, b) => a - b);
  console.log(name, res.error ?? "", `frames ${res.frames.length}`, `load ${JSON.stringify(res.loadMs)}`, `regional med ${reg[reg.length >> 1]?.toFixed(1)} p95 ${reg[Math.floor(reg.length * 0.95)]?.toFixed(1)}`, `primary med ${pm[pm.length >> 1]?.toFixed(1)} p95 ${pm[Math.floor(pm.length * 0.95)]?.toFixed(1)}`, `peak rss ${peak.toFixed(0)} MB`, errors.length ? `ERR ${errors[0]}` : "");
  await browser.close();
}
