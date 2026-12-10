// DEVELOPMENT ONLY: runs one exercise of the signed-in test patient's plan in the real app (/session), with a development
// video as the fake camera, and records screenshots, spoken lines and the on-screen count. Desktop headless Chrome:
// NOT a smartphone test. Nothing is uploaded; the app keeps recordings on the device.
//   BASE=http://localhost:8090 STATE=state.json Y4M=/path.y4m SKIP=0 SECS=40 ENGINE=experimental VIEWPORT=390x844
//   OUT=bench/out/camera/x PLAYWRIGHT_DIR=... node bench/camera/run-exercise.mjs
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const require = createRequire(join(process.env.PLAYWRIGHT_DIR ?? process.cwd(), "x.js"));
const { chromium } = require("playwright-core");
const BASE = process.env.BASE ?? "http://localhost:8090", OUT = process.env.OUT ?? "bench/out/camera/run";
mkdirSync(OUT, { recursive: true });
const [vw, vh] = (process.env.VIEWPORT ?? "390x844").split("x").map(Number);
const SECS = Number(process.env.SECS ?? 40), SKIP = Number(process.env.SKIP ?? 0);
const b = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", headless: true, args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-video-capture=${process.env.Y4M}`, "--autoplay-policy=no-user-gesture-required", ...(process.env.GPU === "1" ? [] : ["--disable-gpu"])] });
const ctx = await b.newContext({ permissions: ["camera"], viewport: { width: vw, height: vh }, deviceScaleFactor: vw < 500 ? 2 : 1, isMobile: vw < 500, hasTouch: vw < 500, storageState: JSON.parse(readFileSync(process.env.STATE, "utf8")) });
const engine = process.env.ENGINE ?? "experimental";
await ctx.addInitScript((e) => {
  localStorage.setItem("kynex-motion-engine", e);
  localStorage.setItem("kynex-pose-delegate", "CPU");
  localStorage.setItem("kynex-camera-diag", "1");
  // Record what would be spoken (the headless browser has no voices).
  window.__spoken = [];
  const orig = window.speechSynthesis?.speak?.bind(window.speechSynthesis);
  if (window.speechSynthesis) window.speechSynthesis.speak = (u) => { window.__spoken.push({ t: Math.round(performance.now()), text: u.text }); try { orig?.(u); } catch { /* no voices */ } };
  for (const [k, v] of Object.entries(window.__extraStorage ?? {})) localStorage.setItem(k, v);
}, engine);
if (process.env.STORAGE) await ctx.addInitScript((kv) => { for (const [k, v] of Object.entries(kv)) localStorage.setItem(k, v); }, JSON.parse(process.env.STORAGE));
const p = await ctx.newPage();
// Capture mode: the 3D guide (three.js) is not loaded, so the sandbox CPU runs the pose model at its normal rate.
if (process.env.NO_RECORDER === "1") await ctx.addInitScript(() => { try { delete window.MediaRecorder; window.MediaRecorder = undefined; } catch { /* */ } });
if (process.env.NO_GUIDE === "1") await ctx.route(/avatar|\.glb(\?|$)/, (r) => r.abort());
const errors = [];
p.on("pageerror", (e) => { if (!/WebSocket/.test(String(e))) errors.push(String(e).slice(0, 300)); });
await p.goto(`${BASE}/session`); await p.waitForTimeout(2500);
// A session already under way resumes at its exercise list (no pain question).
if (await p.locator("button").filter({ hasText: /^0$/ }).count()) {
  await p.locator("button").filter({ hasText: /^0$/ }).first().click();
  await p.getByRole("button", { name: "Continue" }).click(); await p.waitForTimeout(800);
}
if (await p.getByRole("button", { name: "Yes, that's right" }).count()) await p.getByRole("button", { name: "Yes, that's right" }).click();
await p.waitForTimeout(800);
if (await p.getByRole("button", { name: "No, all as before" }).count()) await p.getByRole("button", { name: "No, all as before" }).first().click();
await p.waitForTimeout(1500);
for (let i = 0; i < SKIP; i++) { await p.getByRole("button", { name: "Skip this one" }).click(); await p.waitForTimeout(1200); }
await p.screenshot({ path: join(OUT, "00-exercise-intro.png") });
if (process.env.STOP_AT_INTRO) { await b.close(); process.exit(0); }
await p.getByRole("button", { name: "Start", exact: true }).click();
const t0 = Date.now();
// Redesigned camera (remediation branch): the lens / light card appears once per session; press Ready when it shows.
const readyOnce = (async () => { try { await p.getByTestId("prep-ready").click({ timeout: 90000 }); } catch { /* baseline build: no card */ } })();
const samples = [];
let shot = 1;
const shotEvery = Number(process.env.SHOT_EVERY ?? 8);
while (Date.now() - t0 < SECS * 1000) {
  await p.waitForTimeout(1000);
  const s = await p.evaluate(() => ({ text: document.querySelector("main")?.innerText?.replace(/\s+/g, " ").slice(0, 400) ?? "", spoken: window.__spoken.length }));
  samples.push({ s: Math.round((Date.now() - t0) / 1000), ...s });
  if (samples.length % shotEvery === 0 || samples.length === 3) await p.screenshot({ path: join(OUT, `${String(shot++).padStart(2, "0")}-t${samples.at(-1).s}s.png`) });
  if (await p.getByText("How did it feel?").count()) { await p.screenshot({ path: join(OUT, `${String(shot++).padStart(2, "0")}-finished.png`) }); break; }
}
await readyOnce;
const spoken = await p.evaluate(() => window.__spoken);
const diag = await p.evaluate(() => window.__kynexDiag?.runs?.at(-1)?.events?.slice(-400) ?? null).catch(() => null);
// Raw model frames (camera diagnostics "pf" format, lib/motion-experimental/src/replay.ts unpackDiagFrame) for offline replay.
if (process.env.SAVE_FRAMES) {
  const stats = await p.evaluate(() => (window.__kynexDiag?.runs ?? []).map((r) => ({ n: r.frames.length, pose: r.frames.filter((f) => f.pose).length, pf: r.frames.filter((f) => f.pf).length, inferMed: (() => { const a = r.frames.map((f) => f.inferMs).sort((x, y) => x - y); return Math.round(a[Math.floor(a.length / 2)] ?? -1); })(), gapMed: (() => { const a = r.frames.slice(1).map((f, i) => f.start - r.frames[i].start).sort((x, y) => x - y); return Math.round(a[Math.floor(a.length / 2)] ?? -1); })(), dur: r.frames.length ? Math.round(r.frames.at(-1).drawn - r.frames[0].start) : 0 })));
  console.log("diag runs", JSON.stringify(stats));
  const frames = await p.evaluate(() => (window.__kynexDiag?.runs ?? []).flatMap((r) => r.frames.map((f) => f.pf).filter(Boolean)));
  const { gzipSync } = await import("node:zlib");
  writeFileSync(process.env.SAVE_FRAMES, gzipSync(JSON.stringify({ source: process.env.Y4M?.split("/").pop(), format: "kynex-diag-pf/1", frames })));
  console.log("saved frames", frames.length);
}
writeFileSync(join(OUT, "run.json"), JSON.stringify({ engine, video: process.env.Y4M, viewport: `${vw}x${vh}`, secs: SECS, errors, spoken, samples, diag }, null, 1));
console.log(JSON.stringify({ out: OUT, errors: errors.length, spoken: spoken.length, lastText: samples.at(-1)?.text.slice(0, 160) }));
await b.close();
