// DEVELOPMENT-ONLY Phase 7 driver: runs the Movement Lab's OWN benchmark runner (Diagnostics & benchmark panel) on the
// real /lab route with a development video as the fake camera, once per input, and saves the results + a diagnostics
// export. Desktop integration results on the machine that runs it; NOT smartphone results.
//   BASE=http://localhost:8080 STATE=<signed-in storageState.json> INPUTS="name=/path.y4m,..." TESTS=primary-only,extended SECS=20
//   OUT=bench/out/profile7 PLAYWRIGHT_DIR=... node bench/lab/profile7.mjs
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
const require = createRequire(join(process.env.PLAYWRIGHT_DIR ?? process.cwd(), "x.js"));
const { chromium } = require("playwright-core");
const BASE = process.env.BASE ?? "http://localhost:8080", OUT = process.env.OUT ?? "bench/out/profile7";
mkdirSync(OUT, { recursive: true });
const inputs = (process.env.INPUTS ?? "").split(",").filter(Boolean).map((x) => x.split("="));
for (const [name, y4m] of inputs) {
  const b = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", headless: true, args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-video-capture=${y4m}`, "--enable-precise-memory-info", ...(process.env.GPU === "1" ? [] : ["--disable-gpu"])] });
  const ctx = await b.newContext({ permissions: ["camera"], viewport: { width: 1440, height: 960 }, acceptDownloads: true, storageState: JSON.parse(readFileSync(process.env.STATE, "utf8")) });
  // Sandbox without a GPU: the existing development-build-only CPU delegate override (ignored in production builds).
  if (process.env.GPU !== "1") await ctx.addInitScript(() => localStorage.setItem("kynex-pose-delegate", "CPU"));
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e).slice(0, 300)));
  await p.goto(`${BASE}/lab`); await p.waitForTimeout(3000);
  await p.getByTestId("lab-mode-core").click();
  await p.locator('[data-testid="lab-diagnostics"] summary').click();
  const want = (process.env.TESTS ?? "").split(",").filter(Boolean);
  if (want.length) for (const box of await p.locator('[data-testid="lab-diagnostics"] label:has(input[type=checkbox])').all()) { const t = (await box.innerText()).trim(); const on = await box.locator("input").isChecked(); const id = { "Primary only (core)": "primary-only", "Full body (pose + derived / estimated)": "full-body", "Extended tracking": "extended", "Hand tracking": "hands", "Face / head tracking": "face", "MoveNet verification (core)": "verification", "Recording overhead (core, landmarks only, discarded)": "recording", "Sustained session (extended)": "sustained" }[t]; if (id && on !== want.includes(id)) await box.locator("input").click(); }
  await p.locator('[data-testid="lab-diagnostics"] input[type=number]').first().fill(String(process.env.SECS ?? 20));
  if (process.env.SUSTAIN_MIN) await p.locator('[data-testid="lab-diagnostics"] input[type=number]').nth(1).fill(process.env.SUSTAIN_MIN);
  const t0 = Date.now();
  await p.getByTestId("lab-bench-run").click();
  await p.waitForFunction(() => window.__labBenchmark, null, { timeout: 7200000, polling: 2000 });
  const res = await p.evaluate(() => window.__labBenchmark);
  await p.screenshot({ path: join(OUT, `${name}-benchmark-panel.png`), fullPage: true });
  const [d] = await Promise.all([p.waitForEvent("download", { timeout: 20000 }).catch(() => null), p.getByTestId("lab-export-diagnostics").click()]);
  if (d) await d.saveAs(join(OUT, `${name}-diagnostics.json`));
  writeFileSync(join(OUT, `${name}-benchmark.json`), JSON.stringify({ input: name, wallS: (Date.now() - t0) / 1000, errors, ...res }, null, 1));
  console.log(name, "tests", res.tests.length, "errors", errors.length, res.tests.map((t) => `${t.id}: ${t.fps} fps, infer p95 ${t.primaryInferMs?.p95}, c2r p95 ${t.captureToRenderMs?.p95}, hand ${t.availability.handObserved ?? "-"}`).join(" | "));
  await b.close();
}
