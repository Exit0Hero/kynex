// DEVELOPMENT-ONLY driver for artifacts/web/dev/model-bench.html. Needs a running dev server (pnpm --filter web dev)
// and playwright-core resolvable from PLAYWRIGHT_DIR (not a repo dependency). Writes bench/out/models/<model>-<set>[-<backend>].json
//   PLAYWRIGHT_DIR=/path/with/node_modules CHROME=/usr/bin/google-chrome node bench/models/run.mjs http://localhost:5199
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(join(process.env.PLAYWRIGHT_DIR ?? process.cwd(), "x.js"));
const { chromium } = require("playwright-core");
const base = process.argv[2] ?? "http://localhost:5199";
const out = join(dirname(fileURLToPath(import.meta.url)), "..", "out", "models");
mkdirSync(out, { recursive: true });
const runs = (process.env.RUNS ?? "mp-lite:CPU,mp-full:CPU,movenet-lightning:wasm,movenet-thunder:wasm,movenet-lightning:webgl,movenet-lightning:wasm:roi,movenet-thunder:wasm:roi").split(",");
const sets = (process.env.SETS ?? "squats:65,pose1:120").split(",");

// Chrome's total resident memory (MB) for this browser's processes.
const rss = (pid) => {
  try {
    const rows = execSync("ps -eo pid=,ppid=,rss=").toString().trim().split("\n").map((l) => l.trim().split(/\s+/).map(Number));
    const tree = new Set([pid]); let grew = true;
    while (grew) { grew = false; for (const [p, pp] of rows) if (tree.has(pp) && !tree.has(p)) { tree.add(p); grew = true; } }
    return rows.filter(([p]) => tree.has(p)).reduce((a, [, , r]) => a + r, 0) / 1024;
  } catch { return NaN; }
};

for (const r of runs) {
  const [model, opt, roi] = r.split(":");
  for (const s of sets) {
    const [set, n] = s.split(":");
    const browser = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", headless: true, args: ["--enable-unsafe-swiftshader", "--enable-precise-memory-info"] });
    const pid = process.pid; // Chrome runs as a child of this Node process
    const page = await browser.newPage();
    const rssBefore = pid ? rss(pid) : NaN;
    const q = (model.startsWith("mp-") ? `delegate=${opt}` : model.startsWith("bp-") ? "b=tfjs" : `backend=${opt}`) + (roi ? "&roi=primary" : "");
    await page.goto(`${base}/dev/model-bench.html?model=${model}&set=${set}&n=${n}&${q}`);
    await page.waitForFunction(() => window.__bench, null, { timeout: 600000, polling: 500 });
    const res = await page.evaluate(() => window.__bench);
    res.rssMB = pid ? rss(pid) : NaN; res.rssBeforeMB = rssBefore;
    res.chrome = browser.version();
    writeFileSync(join(out, `${model}-${set}-${opt}${roi ? "-roi" : ""}.json`), JSON.stringify(res));
    const t = res.frames.map((f) => f.inferMs).filter(Number.isFinite).sort((a, b) => a - b);
    console.log(model, opt, roi ?? "", set, res.error ?? "", `load ${res.loadMs.toFixed(0)} ms`, `backend ${res.backend}`, `infer med ${t[Math.floor(t.length / 2)]?.toFixed(1)} p95 ${t[Math.floor(t.length * 0.95)]?.toFixed(1)} ms`, `rss ${res.rssMB.toFixed(0)} MB`);
    await browser.close();
  }
}
