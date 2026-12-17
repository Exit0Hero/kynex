// DEVELOPMENT-ONLY driver for artifacts/web/dev/model-registry.html: loads one recorded video into the page and saves
// the registry's per-model diagnostics. Needs a running dev server and playwright-core resolvable from PLAYWRIGHT_DIR.
//   PLAYWRIGHT_DIR=... CHROME=... node bench/models/registry-demo.mjs <base-url> <video> <out.json> [n]
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
import { join } from "node:path";

const require = createRequire(join(process.env.PLAYWRIGHT_DIR ?? process.cwd(), "x.js"));
const { chromium } = require("playwright-core");
const [base, video, out, n = "12", models = ""] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ["--enable-precise-memory-info", "--use-angle=d3d11"] });
const page = await browser.newPage();
page.on("pageerror", (e) => console.error("pageerror", e.message));
page.on("console", (m) => { if (m.type() === "error") console.error("console", m.text().slice(0, 300)); });
const progress = setInterval(async () => { try { console.log((await page.textContent("#log")).split("\n").slice(-1)[0]); } catch {} }, 30000);
await page.goto(`${base}/dev/model-registry.html?n=${n}${models ? `&models=${models}` : ""}`);
await page.setInputFiles("#video", video);
await page.waitForFunction(() => window.__registry, null, { timeout: 900000, polling: 1000 });
const res = await page.evaluate(() => window.__registry);
writeFileSync(out, JSON.stringify(res, null, 1));
for (const d of res.diagnostics) console.log(d.modelId, d.skipped ? `SKIPPED ${JSON.stringify(d.skipped)}` : `init ${Math.round(d.initMs)}ms calls ${d.calls} fail ${d.failures} p50 ${d.latencyP50?.toFixed(1)} p95 ${d.latencyP95?.toFixed(1)} det ${d.detectionRate} lm ${d.meanLandmarks?.toFixed(1)} cov ${d.primaryCoverage?.toFixed(2)} heap ${d.heapBeforeMB?.toFixed(0)}/${d.heapPeakMB?.toFixed(0)} ${d.lastError ?? ""}`);
console.log(JSON.stringify(res.anatomy, null, 1));
console.log("active during frames:", res.activeDuringFrames, "active after:", res.activeAfter);
clearInterval(progress);
await browser.close();
