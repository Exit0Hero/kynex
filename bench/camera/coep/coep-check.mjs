// DEVELOPMENT ONLY (25 Dec 2026, docs/camera-evidence/2026-12-25_coop-coep-compatibility.md). Tests the app with the
// Cross-Origin-Embedder-Policy header WITHOUT changing the server: a local proxy in front of the running app adds it.
//   COEP=require-corp|credentialless|none STATE=<signed-in test-account state.json> [Y4M=<fake camera>] \
//   PLAYWRIGHT_FROM=<dir>/x.js node bench/camera/coep/coep-check.mjs
// Reports, per page: crossOriginIsolated, requests that failed or were blocked, console errors, and whether media,
// fonts, workers and the camera session worked. Nothing leaves the machine.
import http from "node:http";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { finishSession } from "../eager-frames/lib.mjs";
const require = createRequire(process.env.PLAYWRIGHT_FROM ?? import.meta.url);
const { chromium } = require("playwright-core");
const UP = Number(process.env.UPSTREAM ?? 8095), PORT = 8097, MODE = process.env.COEP ?? "require-corp";
const server = http.createServer((req, res) => {
  const up = http.request({ host: "localhost", port: UP, path: req.url, method: req.method, headers: { ...req.headers, host: `localhost:${UP}` } }, (r) => {
    const h = { ...r.headers };
    if (MODE !== "none") h["cross-origin-embedder-policy"] = MODE;
    res.writeHead(r.statusCode ?? 502, h); r.pipe(res);
  });
  up.on("error", () => { res.writeHead(502); res.end(); });
  req.pipe(up);
}).listen(PORT);
const BASE = `http://localhost:${PORT}`;
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true,
  args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", ...(process.env.Y4M ? [`--use-file-for-fake-video-capture=${process.env.Y4M}`] : []), "--autoplay-policy=no-user-gesture-required", "--enable-gpu", "--use-angle=d3d11"] });
const report = [];
async function visit(ctx, path, extra) {
  const p = await ctx.newPage(); const errors = [], failed = [], media = [];
  p.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 160)); });
  p.on("pageerror", (e) => errors.push("pageerror " + String(e).slice(0, 160)));
  p.on("requestfailed", (r) => failed.push(`${r.failure()?.errorText} ${r.url().replace(BASE, "").slice(0, 90)}`));
  p.on("response", (r) => { const t = r.headers()["content-type"] ?? ""; if (/audio|video|font|wasm|onnx|octet/.test(t)) media.push(`${r.status()} ${r.url().replace(BASE, "").slice(0, 60)}`); });
  await p.goto(BASE + path, { waitUntil: "domcontentloaded" }); await p.waitForTimeout(3500);
  const extraOut = extra ? await extra(p).catch((e) => "extra failed: " + e.message) : null;
  const iso = await p.evaluate(() => self.crossOriginIsolated);
  report.push({ path, crossOriginIsolated: iso, failed, errors: [...new Set(errors)].slice(0, 6), mediaOk: media.filter((m) => m.startsWith("2")).length, mediaBad: media.filter((m) => !/^(2|3)/.test(m)), extra: extraOut });
  await p.close();
}
const anon = await b.newContext({ viewport: { width: 400, height: 800 } });
await visit(anon, "/");
const ctx = await b.newContext({ permissions: ["camera", "microphone"], viewport: { width: 1280, height: 720 }, storageState: JSON.parse(readFileSync(process.env.STATE, "utf8")) });
await ctx.addInitScript(() => { localStorage.setItem("kynex-camera-diag", "1"); localStorage.setItem("kynex-camera-switches", JSON.stringify({ hybridDetector: true })); localStorage.removeItem("kynex-pose-delegate"); });
for (const path of ["/", "/progress", "/care", "/kin", "/library", "/learn", "/reports", "/account", "/talk"]) await visit(ctx, path);
// An exercise video: the first library item, then play the first <video> on the page.
await visit(ctx, "/library", async (p) => {
  const link = p.locator('a[href^="/library/"]').first(); if (!(await link.count())) return "no library item";
  await link.click(); await p.waitForTimeout(2500);
  return await p.evaluate(async () => { const v = document.querySelector("video"); if (!v) return "no video on " + location.pathname; v.muted = true; try { await v.play(); await new Promise((r) => setTimeout(r, 1500)); return `video ${location.pathname} t=${v.currentTime.toFixed(1)} ready=${v.readyState}`; } catch (e) { return "play failed " + e; } });
});
// An exercise video, played directly (same-origin video).
await visit(ctx, "/", async (p) => p.evaluate(async () => { const v = document.createElement("video"); v.muted = true; v.src = "/exercise-videos/ball-squats.mp4"; document.body.append(v); try { await v.play(); await new Promise((r) => setTimeout(r, 1500)); return `video t=${v.currentTime.toFixed(1)} ready=${v.readyState}`; } catch (e) { return "video: " + e.message; } }));
// A Fola clip, played directly (same-origin audio).
await visit(ctx, "/", async (p) => p.evaluate(async () => { const a = new Audio("/voice/en/box.cant_see.mp3"); a.muted = true; try { await a.play(); return "audio ok"; } catch (e) { return "audio: " + e.message; } }));
// The camera session with the hybrid switch: does the detector worker start, and with how many threads?
await visit(ctx, "/session", async (p) => {
  const slider = p.locator('input[type="range"]'); if (await slider.count()) await slider.first().fill("2");
  const no = p.getByRole("button", { name: /^(No, all as before)$/ }); if (await no.count()) await no.first().click();
  await p.getByRole("button", { name: /^(Start|Continue)$/ }).click(); await p.getByTestId("prep-ready").click({ timeout: 60000 }).catch(() => {});
  await p.waitForTimeout(12000);
  const ev = await p.evaluate(() => (window.__kynexDiag?.runs?.at(-1)?.events ?? []).filter((e) => /hybrid|delegate|running/.test(e.kind)).map((e) => `${e.kind} ${JSON.stringify(e.value).slice(-160)}`));
  const fin = await finishSession(p).catch((e) => "finish failed " + e.message);
  return [...ev.slice(-4), "finish: " + String(fin).slice(0, 60)];
});
await b.close(); server.close();
console.log(JSON.stringify({ mode: MODE, report }, null, 1));
