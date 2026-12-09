// DEVELOPMENT-ONLY long-session test (P4.9): the app's real camera pipeline (dev/live-harness.html, ms=0) on headless
// Chrome's fake camera for MINUTES (default 30), with scripted restarts, background/foreground transitions, a camera
// interruption and injected secondary-worker faults; samples memory and frame rate every 30 s.
// Desktop sandbox only: NOT a phone result. Writes bench/out/live/long-session.json.
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(join(process.env.PLAYWRIGHT_DIR ?? process.cwd(), "x.js"));
const { chromium } = require("playwright-core");
const base = process.argv[2] ?? "http://localhost:5199";
const MIN = Number(process.env.MINUTES ?? 30);
const out = join(dirname(fileURLToPath(import.meta.url)), "..", "out", "live");
mkdirSync(out, { recursive: true });
const sw = JSON.parse(process.env.SW ?? '{"jointJumpAdaptive":true,"secondaryVerification":true,"secondaryLightning":true,"secondaryAudit":true,"secondaryRelativeBudgets":true}');
const rss = () => {
  try {
    const rows = execSync("ps -eo pid=,ppid=,rss=").toString().trim().split("\n").map((l) => l.trim().split(/\s+/).map(Number));
    const tree = new Set([process.pid]); let grew = true;
    while (grew) { grew = false; for (const [p, pp] of rows) if (tree.has(pp) && !tree.has(p)) { tree.add(p); grew = true; } }
    return rows.filter(([p]) => tree.has(p) && p !== process.pid).reduce((a, [, , r]) => a + r, 0) / 1024;
  } catch { return NaN; }
};
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", headless: true,
  args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-video-capture=${process.env.Y4M}`, "--disable-gpu", "--enable-precise-memory-info"] });
const page = await (await browser.newContext({ permissions: ["camera"] })).newPage();
const errors = [];
page.on("pageerror", (e) => errors.push({ t: Date.now(), e: String(e).slice(0, 200) }));
await page.goto(`${base}/dev/live-harness.html?cpu=1&ms=0&sw=${encodeURIComponent(JSON.stringify(sw))}`);
await page.waitForFunction(() => window.__harnessCtl, null, { timeout: 60000 });
const t0 = Date.now();
const log = []; const samples = []; const runs = [];
const note = (what) => { log.push({ s: Math.round((Date.now() - t0) / 1000), what }); console.log(Math.round((Date.now() - t0) / 1000), what); };
const restart = async (fault) => {
  await page.evaluate((f) => { if (f) localStorage.setItem("kynex-secondary-fault", f); else localStorage.removeItem("kynex-secondary-fault"); window.__harnessCtl.stop(); }, fault ?? null);
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.__harnessCtl.start());
  note(`restart${fault ? ` with fault ${fault}` : ""}`);
};
// Collect and drop finished diagnostic runs (keeps the harness's own diagnostics from growing over 30 min).
const harvest = async () => runs.push(...(await page.evaluate(() => {
  const d = window.__kynexDiag; if (!d) return [];
  const done = d.runs.slice(0, -1);
  d.runs = d.runs.slice(-1);
  return done.map((r) => { const ev = r.events ?? []; const k = (e) => e.kind ?? e[1];
    return { frames: r.frames.length, span: r.frames.length > 1 ? (r.frames.at(-1).drawn - r.frames[0].drawn) / 1000 : 0,
      inferP95: (() => { const v = r.frames.map((f) => f.inferMs).sort((a, b) => a - b); return v[Math.floor(v.length * 0.95)] ?? null; })(),
      c2rP95: (() => { const v = r.frames.filter((f) => f.capture).map((f) => f.drawn - f.capture).sort((a, b) => a - b); return v[Math.floor(v.length * 0.95)] ?? null; })(),
      summary: ev.filter((e) => k(e) === "secondary-summary").map((e) => e.value ?? e[2]).at(-1) ?? null,
      kinds: ev.reduce((a, e) => { const x = k(e); if (String(x).startsWith("secondary") || x === "joint-jump" || x === "worker-failed") a[x] = (a[x] ?? 0) + 1; return a; }, {}) }; });
})));
const plan = [];
for (let m = 3; m < MIN; m += 3) plan.push([m * 60, "restart"]);
plan.push([5 * 60 + 30, "background"], [14 * 60 + 30, "background"], [23 * 60 + 30, "background"]);
plan.push([8 * 60 + 20, "interrupt"]);
plan.push([12 * 60, "fault:crash-after:5"], [18 * 60, "fault:delay:600"], [24 * 60, "fault:fail-load"], [27 * 60, "fault:"]);
plan.sort((a, b) => a[0] - b[0]);
let next = 0, lastSample = 0;
while (Date.now() - t0 < MIN * 60000) {
  const s = (Date.now() - t0) / 1000;
  while (next < plan.length && plan[next][0] <= s) {
    const [, what] = plan[next++];
    if (what === "restart") { await restart(await page.evaluate(() => localStorage.getItem("kynex-secondary-fault"))); }
    else if (what.startsWith("fault:")) { await restart(what.slice(6) || null); }
    else if (what === "background") {
      await page.evaluate(() => { Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
      note("background (visibilitychange hidden) 5 s"); await page.waitForTimeout(5000);
      await page.evaluate(() => { Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
      note("foreground");
    } else if (what === "interrupt") {
      await page.evaluate(() => { const v = document.querySelector("video"); v?.srcObject?.getVideoTracks().forEach((tr) => { tr.stop(); tr.dispatchEvent(new Event("ended")); }); });
      note("camera interrupted (track ended)"); await page.waitForTimeout(3000);
      note(`status after interruption: ${await page.evaluate(() => `${window.__harnessCtl.status} / ${window.__harnessCtl.error}`)}`);
      await page.evaluate(() => window.__harnessCtl.start()); note("camera restarted by user action");
    }
    await harvest();
  }
  if (s - lastSample >= 30) {
    lastSample = s;
    const m = await page.evaluate(() => { const r = window.__kynexDiag?.runs?.at(-1); const f = r?.frames ?? []; const now = performance.now();
      const recent = f.filter((x) => x.drawn > now - 10000);
      return { heapMB: performance.memory ? performance.memory.usedJSHeapSize / 1048576 : null, fps10s: recent.length / 10, status: window.__harnessCtl.status }; });
    samples.push({ s: Math.round(s), rssMB: Math.round(rss()), ...m, heapMB: m.heapMB && Math.round(m.heapMB) });
    console.log("sample", JSON.stringify(samples.at(-1)));
  }
  await page.waitForTimeout(1000);
}
await page.evaluate(() => window.__harnessCtl.stop()); await page.waitForTimeout(1000);
await page.evaluate(() => window.__harnessCtl.start()); await page.waitForTimeout(500); await harvest(); // flush last run
writeFileSync(join(out, "long-session.json"), JSON.stringify({ minutes: MIN, switches: sw, chrome: browser.version(), log, samples, runs, errors }, null, 1));
await browser.close();
console.log("DONE", runs.length, "runs", errors.length, "page errors");
