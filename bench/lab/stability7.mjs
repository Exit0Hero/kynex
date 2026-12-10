// DEVELOPMENT-ONLY Phase 7 long-session stability run (P7.15) on the real /lab route, desktop headless Chrome with a
// development video as the fake camera. DESKTOP INTEGRATION RESULTS ONLY: not smartphone results.
// Repeats, for MINUTES (default 32): camera start/stop, front/back camera toggle (one fake device: exercises the restart
// path only), every tracking mode, MoveNet verification on/off, recording start -> save and recording interrupted by
// stopping the camera, page freeze/resume (CDP lifecycle "frozen" -> "active", the closest headless equivalent of
// background/foreground), viewport portrait <-> landscape (a viewport change, NOT a device rotation), and a regional
// worker interruption (an uncaught error injected inside the running regional worker, then a camera restart).
// After the loop: a permission-denial check in a fresh browser that does not grant the camera.
// Heap is sampled after a forced GC (CDP) once per cycle; page errors and console errors are counted.
//   BASE=http://localhost:8080 STATE=state.json Y4M=/path.y4m MINUTES=32 OUT=bench/out/stability7 PLAYWRIGHT_DIR=... node bench/lab/stability7.mjs
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
const require = createRequire(join(process.env.PLAYWRIGHT_DIR ?? process.cwd(), "x.js"));
const { chromium } = require("playwright-core");
const BASE = process.env.BASE ?? "http://localhost:8080", OUT = process.env.OUT ?? "bench/out/stability7";
const MINUTES = Number(process.env.MINUTES ?? 32);
mkdirSync(OUT, { recursive: true });
const CHROME = process.env.CHROME ?? "/usr/bin/google-chrome";
const state = JSON.parse(readFileSync(process.env.STATE, "utf8"));
const log = [];
const note = (event, extra = {}) => { const r = { tMin: +((Date.now() - T0) / 60000).toFixed(2), event, ...extra }; log.push(r); console.log(JSON.stringify(r)); };
const T0 = Date.now();

const b = await chromium.launch({ executablePath: CHROME, headless: true, args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-video-capture=${process.env.Y4M}`, "--js-flags=--expose-gc"] });
const ctx = await b.newContext({ permissions: ["camera"], viewport: { width: 1280, height: 900 }, storageState: state });
await ctx.addInitScript(() => localStorage.setItem("kynex-pose-delegate", "CPU"));
const p = await ctx.newPage();
const cdp = await ctx.newCDPSession(p);
const errors = [], consoleErrors = [];
p.on("pageerror", (e) => { if (BENIGN[1].test(String(e))) { benign.hmr = (benign.hmr ?? 0) + 1; return; } errors.push({ tMin: +((Date.now() - T0) / 60000).toFixed(2), e: String(e).slice(0, 300) }); });
// Known development-environment noise, counted separately: MediaPipe prints its XNNPACK INFO line via console.error,
// the Vite HMR websocket (a second dev server holds its port), and MediaPipe's telemetry request to Google, which the
// app's CSP blocks (no network inference or upload happens).
const BENIGN = [/XNNPACK delegate/, /localhost:24678|\[vite\] failed to connect|WebSocket closed without opened/, /odml\.pa\.googleapis\.com/, /^Failed to load resource: net::ERR_FAILED$/];
const benign = {};
p.on("console", (m) => { if (m.type() !== "error") return; const t = m.text(); const k = BENIGN.findIndex((r) => r.test(t)); if (k >= 0) { benign[k] = (benign[k] ?? 0) + 1; return; } if (m.type() === "error") consoleErrors.push({ tMin: +((Date.now() - T0) / 60000).toFixed(2), e: m.text().slice(0, 200) }); });
await p.goto(`${BASE}/lab`); await p.waitForTimeout(3000);
const modes = await p.locator('[data-testid^="lab-mode-"]').evaluateAll((els) => els.map((e) => e.dataset.testid.slice(9)));

const startBtn = () => p.getByTestId("lab-start");
const stopBtn = () => p.getByRole("button", { name: "Stop camera" });
async function start() { await startBtn().click(); await p.waitForFunction(() => (window.__labStats?.fps ?? 0) > 0, null, { timeout: 60000 }).catch(() => note("start-timeout")); }
async function stop() { if (await stopBtn().count()) await stopBtn().click(); await p.waitForTimeout(500); }
async function stats() { return p.evaluate(() => { const s = window.__labStats; return s ? { fps: s.fps, mode: s.mode, models: (s.models ?? []).map((m) => `${m.kind}:${m.state}:${m.failures}`) } : null; }); }
async function heapMB() { await cdp.send("HeapProfiler.collectGarbage"); const h = await cdp.send("Runtime.getHeapUsage"); return +(h.usedSize / 1048576).toFixed(2); }
const heap = [];
const fpsSamples = [];

let cycle = 0;
while (Date.now() - T0 < MINUTES * 60000) {
  cycle++;
  try {
  // 1. every mode, a few seconds each, with the camera running
  await start();
  for (const m of modes) { await p.getByTestId(`lab-mode-${m}`).click(); await p.waitForTimeout(4000); const s = await stats(); fpsSamples.push({ cycle, mode: m, fps: s?.fps ?? 0 }); }
  // 2. verification on -> off
  const vbtn = p.getByRole("button", { name: /MoveNet verification/ });
  await vbtn.click(); await p.waitForTimeout(5000); await vbtn.click(); await p.waitForTimeout(1000);
  // 3. a short recording, saved
  await p.getByTestId("lab-mode-extended").click();
  await p.getByTestId("lab-record").click(); await p.waitForTimeout(6000); await p.getByTestId("lab-stop-rec").click();
  const tSave = Date.now();
  // A successful save opens the recording in the Recordings tab; a failure shows lab-save-error.
  await p.getByRole("button", { name: "All recordings" }).or(p.getByTestId("lab-save-error")).first().waitFor({ timeout: 60000 }).catch(async () => { note("save-timeout"); await p.screenshot({ path: join(OUT, `save-timeout-${cycle}.png`) }); });
  if (await p.getByTestId("lab-save-error").count()) note("save-error", { text: await p.getByTestId("lab-save-error").innerText() });
  else note("saved", { cycle, saveMs: Date.now() - tSave });
  await p.getByRole("tab", { name: "Live analysis" }).click(); await p.waitForTimeout(1000);
  if (await startBtn().count()) await start();
  // 4. recording interrupted by stopping the camera
  await p.getByTestId("lab-record").click(); await p.waitForTimeout(3000); await stop(); await p.waitForTimeout(2000);
  // Stopping the camera saves the partial recording (and opens it): back to live analysis.
  const partial = await p.getByRole("button", { name: "All recordings" }).count(); note("interrupted-recording", { cycle, savedAndOpened: partial > 0, saveError: await p.getByTestId("lab-save-error").count() > 0 });
  await p.getByRole("tab", { name: "Live analysis" }).click(); await p.waitForTimeout(1000);
  // 5. freeze/resume while running
  await start();
  await cdp.send("Page.setWebLifecycleState", { state: "frozen" }); await new Promise((r) => setTimeout(r, 5000));
  await cdp.send("Page.setWebLifecycleState", { state: "active" }); await p.waitForTimeout(4000);
  const afterFreeze = await stats(); note("after-freeze", { cycle, fps: afterFreeze?.fps });
  // 6. viewport orientation change while running
  await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(3000);
  await p.setViewportSize({ width: 844, height: 390 }); await p.waitForTimeout(3000);
  await p.setViewportSize({ width: 1280, height: 900 }); await p.waitForTimeout(1000);
  await stop();
  // 7. camera toggle (front/back) and restart
  await p.getByRole("button", { name: /Front camera|Back camera/ }).click(); await start(); await p.waitForTimeout(3000); await stop();
  await p.getByRole("button", { name: /Front camera|Back camera/ }).click();
  // 8. regional worker interruption: an uncaught error is thrown inside the running regional worker (the same signal a
  //    worker crash gives the page), then the camera is restarted.
  if (cycle % 2 === 1) {
    await p.getByTestId("lab-mode-hands").click(); await start(); await p.waitForTimeout(4000);
    const w = p.workers().find((x) => x.url().includes("regional.worker"));
    if (w) await w.evaluate(() => { setTimeout(() => { throw new Error("stability test: injected worker failure"); }, 0); }).catch(() => {});
    await p.waitForTimeout(4000);
    const s = await stats(); note("worker-failed", { cycle, found: !!w, fps: s?.fps, models: s?.models });
    await stop(); await start(); await p.waitForTimeout(8000);
    const s2 = await stats(); note("worker-restarted", { cycle, fps: s2?.fps, models: s2?.models });
    await stop();
  }
  } catch (e) {
    note("step-failed", { cycle, error: String(e).split("\n")[0].slice(0, 200) });
    await p.screenshot({ path: join(OUT, `step-failed-${cycle}.png`) }).catch(() => {});
    await p.goto(`${BASE}/lab`); await p.waitForTimeout(3000); note("recovered-by-reload", { cycle });
  }
  const h = await heapMB(); heap.push({ cycle, tMin: +((Date.now() - T0) / 60000).toFixed(2), heapMB: h });
  note("cycle", { cycle, heapMB: h, pageErrors: errors.length, consoleErrors: consoleErrors.length });
}
await p.getByTestId("lab-mode-core").click();
const recCount = await p.getByTestId("lab-recordings").locator("li").count().catch(() => -1);
await b.close();

// Permission denial: a fresh browser that does not grant the camera (no auto-accept flag, no permission).
const b2 = await chromium.launch({ executablePath: CHROME, headless: true, args: ["--use-fake-device-for-media-stream"] });
const c2 = await b2.newContext({ storageState: state });
const p2 = await c2.newPage(); const errs2 = [];
p2.on("pageerror", (e) => errs2.push(String(e).slice(0, 200)));
await p2.goto(`${BASE}/lab`); await p2.waitForTimeout(3000);
await p2.getByTestId("lab-start").click(); await p2.waitForTimeout(5000);
const denialText = (await p2.locator("p.text-red-300").allInnerTexts().catch(() => [])).join(" | ");
await p2.screenshot({ path: join(OUT, "permission-denied.png") });
const startStillOffered = await p2.getByTestId("lab-start").count();
await b2.close();

// Heap trend: least-squares slope over the second half (after warm-up), MB per 10 minutes.
const half = heap.filter((h) => h.tMin >= MINUTES / 2 - 1);
const slope = (() => { const n = half.length; if (n < 3) return null; const mx = half.reduce((a, h) => a + h.tMin, 0) / n, my = half.reduce((a, h) => a + h.heapMB, 0) / n; const num = half.reduce((a, h) => a + (h.tMin - mx) * (h.heapMB - my), 0), den = half.reduce((a, h) => a + (h.tMin - mx) ** 2, 0); return +((num / den) * 10).toFixed(3); })();
const result = { format: "kynex-lab-stability/1", desktop: true, smartphone: false, minutes: +((Date.now() - T0) / 60000).toFixed(1), cycles: cycle, modes, heap, heapSlopeMBper10minSecondHalf: slope, fpsSamples, events: log, pageErrors: errors, consoleErrors: consoleErrors.slice(0, 50), consoleErrorCount: consoleErrors.length, benignConsole: { xnnpackInfo: benign[0] ?? 0, viteHmr: (benign[1] ?? 0) + (benign.hmr ?? 0), mediapipeTelemetryBlockedByCsp: benign[2] ?? 0, blockedFetch: benign[3] ?? 0 }, recordingsListed: recCount, permissionDenial: { message: denialText, startStillOffered: startStillOffered > 0, pageErrors: errs2 } };
writeFileSync(join(OUT, "stability.json"), JSON.stringify(result, null, 1));
console.log("DONE", JSON.stringify({ minutes: result.minutes, cycles: cycle, slope, heapFirst: heap[0], heapLast: heap.at(-1), pageErrors: errors.length, consoleErrors: consoleErrors.length, denial: result.permissionDenial }));
