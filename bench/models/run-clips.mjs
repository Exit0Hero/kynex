// Runs MoveNet (app worker + decoder, MediaPipe person crop) on every extracted clip. Needs `vite --port 5199` in
// artifacts/web. Writes bench/out/models/clips/<model>-<id>.json. PLAYWRIGHT_DIR / CHROME as in run.mjs.
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
const require = createRequire(join(process.env.PLAYWRIGHT_DIR ?? process.cwd(), "x.js"));
const { chromium } = require("playwright-core");
const base = process.argv[2] ?? "http://localhost:5199";
const list = readFileSync(process.argv[3], "utf8").trim().split("\n").map((l) => l.split("\t")[0]);
const models = (process.env.MODELS ?? "movenet-lightning,movenet-thunder").split(",");
const out = join("bench", "out", "models", "clips"); mkdirSync(out, { recursive: true });
for (const id of list) for (const model of models) {
  const file = join(out, `${model}-${id}.json`);
  if (existsSync(file)) continue;
  const n = readdirSync(join("artifacts/web/public/zz-devdata", id)).filter((f) => f.endsWith(".png")).length;
  const browser = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", headless: true, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--no-sandbox"] });
  try {
    const page = await browser.newPage();
    await page.goto(`${base}/dev/model-bench.html?model=${model}&set=${id}&n=${n}&fps=15&backend=wasm&roi=primary`);
    await page.waitForFunction(() => window.__bench, null, { timeout: 1800000, polling: 1000 });
    const res = await page.evaluate(() => window.__bench);
    writeFileSync(file, JSON.stringify(res));
    const t = res.frames.map((f) => f.inferMs).filter(Number.isFinite).sort((a, b) => a - b);
    console.log(id, model, res.error ?? "", `n=${n}`, `med ${t[Math.floor(t.length / 2)]?.toFixed(0)} ms`, `ok ${t.length}`);
  } catch (e) { console.log(id, model, "FAILED", String(e).slice(0, 100)); }
  await browser.close();
}
