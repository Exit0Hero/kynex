// DEVELOPMENT-ONLY live integration driver: headless Chrome's fake camera plays a development video (y4m, looped)
// into artifacts/web/dev/live-harness.html (the app's real useCamera pipeline). Needs the Vite dev server running and
// playwright-core in PLAYWRIGHT_DIR. Writes bench/out/live/<name>.json and prints a summary per condition.
//   Y4M=/path/video.y4m PLAYWRIGHT_DIR=... node bench/live/run.mjs http://localhost:5199
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(join(process.env.PLAYWRIGHT_DIR ?? process.cwd(), "x.js"));
const { chromium } = require("playwright-core");
const base = process.argv[2] ?? "http://localhost:5199";
const out = join(dirname(fileURLToPath(import.meta.url)), "..", "out", "live");
mkdirSync(out, { recursive: true });
const MS = Number(process.env.MS ?? 30000);
const all = {
  base: {},
  jumpAdaptive: { jointJumpAdaptive: true },
  verifyFixedP4: { jointJumpAdaptive: true, secondaryVerification: true, secondaryLightning: true, secondaryRobustIdentity: true },
  verifyRelativeP4: { jointJumpAdaptive: true, secondaryVerification: true, secondaryLightning: true, secondaryRobustIdentity: true, secondaryRelativeBudgets: true },
  verifyRelativeAuditP4: { jointJumpAdaptive: true, secondaryVerification: true, secondaryLightning: true, secondaryRobustIdentity: true, secondaryRelativeBudgets: true, secondaryAudit: true },
  crashP4: { jointJumpAdaptive: true, secondaryVerification: true, secondaryLightning: true, secondaryRelativeBudgets: true, secondaryAudit: true, _fault: "crash-after:5" },
  jumpV1: { jointJumpGuard: true },
  verifyV1: { jointJumpGuard: true, secondaryVerification: true, secondaryLightning: true },
  verify: { jointJumpAdaptive: true, secondaryVerification: true, secondaryLightning: true },
  verifyAudit: { jointJumpAdaptive: true, secondaryVerification: true, secondaryLightning: true, secondaryAudit: true },
  verifyStress: { jointJumpAdaptive: true, secondaryVerification: true, secondaryLightning: true, secondaryAudit: true, _auditMs: 800 },
  thunderStress: { jointJumpAdaptive: true, secondaryVerification: true, secondaryThunder: true, secondaryAudit: true, _auditMs: 800 },
};
const pick = (process.env.CONDS ?? Object.keys(all).join(",")).split(",");
const q = (v, p) => { const s = v.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))] : NaN; };
const rss = () => {
  try {
    const rows = execSync("ps -eo pid=,ppid=,rss=").toString().trim().split("\n").map((l) => l.trim().split(/\s+/).map(Number));
    const tree = new Set([process.pid]); let grew = true;
    while (grew) { grew = false; for (const [p, pp] of rows) if (tree.has(pp) && !tree.has(p)) { tree.add(p); grew = true; } }
    return rows.filter(([p]) => tree.has(p) && p !== process.pid).reduce((a, [, , r]) => a + r, 0) / 1024;
  } catch { return NaN; }
};
for (const name of pick) {
  const { _auditMs, _fault, ...sw } = all[name];
  const browser = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", headless: true,
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-video-capture=${process.env.Y4M}`, ...(process.env.GPU === "1" ? ["--enable-unsafe-swiftshader"] : ["--disable-gpu"]), "--enable-precise-memory-info"] });
  const ctx = await browser.newContext({ permissions: ["camera"] });
  const page = await ctx.newPage();
  const consoleErrors = [];
  page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text().slice(0, 200)); });
  page.on("pageerror", (e) => consoleErrors.push(String(e).slice(0, 200)));
  page.on("response", (r) => { if (r.status() >= 400) consoleErrors.push(`HTTP ${r.status()} ${r.url().slice(0, 120)}`); });
  let peak = 0;
  const timer = setInterval(() => { peak = Math.max(peak, rss()); }, 2000);
  await page.goto(`${base}/dev/live-harness.html?cpu=${process.env.GPU === "1" ? 0 : 1}&ms=${MS}&sw=${encodeURIComponent(JSON.stringify(sw))}${_auditMs ? `&auditMs=${_auditMs}` : ""}${process.env.BUDGET_MS ? `&budgetMs=${process.env.BUDGET_MS}` : ""}${_fault ? `&fault=${encodeURIComponent(_fault)}` : ""}`);
  await page.waitForFunction(() => window.__harness?.done, null, { timeout: MS + 120000, polling: 1000 });
  clearInterval(timer);
  const h = await page.evaluate(() => window.__harness);
  await browser.close();
  const run = h.diag?.runs?.at(-1) ?? { frames: [], events: [] };
  const fr = run.frames ?? [];
  const span = fr.length > 1 ? (fr.at(-1).drawn - fr[0].drawn) / 1000 : NaN;
  const ev = (k) => (run.events ?? []).filter((e) => e.kind === k || e[1] === k || e.type === k);
  const events = run.events ?? [];
  const kindOf = (e) => e.kind ?? e[1] ?? e.type;
  const valOf = (e) => e.value ?? e[2];
  const results = events.filter((e) => kindOf(e) === "secondary-result").map(valOf);
  const summary = events.filter((e) => kindOf(e) === "secondary-summary").map(valOf).at(-1) ?? null;
  const gaps = fr.slice(1).map((f, i) => f.drawn - fr[i].drawn);
  const res = {
    name, switches: sw, auditMs: _auditMs ?? null, primaryBudgetMs: process.env.BUDGET_MS ? Number(process.env.BUDGET_MS) : 45, chrome: browser.version?.() ?? null, error: h.error, consoleErrors,
    frames: fr.length, fps: fr.length / span, withPose: h.withPose, onFrame: h.frames,
    primaryInferMs: [q(fr.map((f) => f.inferMs), 0.5), q(fr.map((f) => f.inferMs), 0.95)],
    captureToRenderMs: [q(fr.map((f) => (f.capture ? f.drawn - f.capture : NaN)), 0.5), q(fr.map((f) => (f.capture ? f.drawn - f.capture : NaN)), 0.95)],
    frameGapMs: [q(gaps, 0.5), q(gaps, 0.95)],
    longTasks: (run.longTasks ?? []).length,
    secondaryResults: results.length, secondaryInferMs: [q(results.map((r) => r.inferMs), 0.5), q(results.map((r) => r.inferMs), 0.95)],
    secondaryStatuses: results.reduce((a, r) => ((a[r.status] = (a[r.status] ?? 0) + 1), a), {}),
    secondaryEventKinds: events.reduce((a, e) => { const k = kindOf(e); if (String(k).startsWith("secondary") || k === "joint-jump") a[k] = (a[k] ?? 0) + 1; return a; }, {}),
    summary, peakRssMB: peak,
  };
  writeFileSync(join(out, `${process.env.TAG ?? "run"}-${name}.json`), JSON.stringify({ ...res, events: events.filter((e) => String(kindOf(e)).startsWith("secondary")) }, null, 1));
  console.log(JSON.stringify({ ...res, consoleErrors: consoleErrors.slice(0, 3) }));
}
