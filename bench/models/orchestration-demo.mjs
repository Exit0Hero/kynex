// DEVELOPMENT-ONLY driver for artifacts/web/dev/orchestration.html: runs the day-3 orchestrator (real inference) on one
// recording for one exercise, saves a compact summary (no landmark data) and a screenshot.
//   PLAYWRIGHT_DIR=... CHROME=... node bench/models/orchestration-demo.mjs <base-url> <exercise> <video> <out-prefix> [frames] [seconds] [budgetMs]
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
import { join } from "node:path";

const require = createRequire(join(process.env.PLAYWRIGHT_DIR ?? process.cwd(), "x.js"));
const { chromium } = require("playwright-core");
const [base, exercise, video, out, frames = "30", seconds = "6", budget = "150", view = "unknown"] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ["--enable-precise-memory-info"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 1600 } });
page.on("pageerror", (e) => console.error("pageerror", e.message));
await page.goto(`${base}/dev/orchestration.html`);
await page.selectOption("[data-testid=orch-exercise]", exercise);
const nums = page.locator("input[type=number]");
await nums.nth(0).fill(frames); await nums.nth(1).fill(seconds); await nums.nth(2).fill(budget);
await page.selectOption("[data-testid=orch-view]", view);
await page.setInputFiles("[data-testid=orch-video]", video);
await page.click("[data-testid=orch-run]");
await page.waitForFunction(() => window.__orchestration, null, { timeout: 900000, polling: 1000 });
const r = await page.evaluate(() => {
  const r = window.__orchestration;
  return { exerciseId: r.exerciseId, setupMs: r.setupMs, warmupMs: r.warmupMs, stats: r.stats, latencyP50: r.latencyP50, plan: r.plan, skips: r.skips,
    frames: r.frames.map((f) => ({ frameId: f.frameId, t: f.t, executions: f.executions.map(({ modelId, role, target, latencyMs, outcome, detail }) => ({ modelId, role, target, latencyMs, outcome, detail })),
      observations: f.observations.map((o) => ({ role: o.role, target: o.target, modelId: o.observation.modelId, sets: o.observation.sets.map((s) => `${s.label}:${s.landmarks.length}`) })),
      verification: f.verification,
      measurements: f.measurements,
      association: f.association && { decision: f.association.decision, reason: f.association.reason },
      arbitration: f.arbitration && { toleranceDiag: f.arbitration.toleranceDiag, rejected: f.arbitration.rejected, associations: f.arbitration.associations, outcomes: f.arbitration.points.filter((p) => p.space === "image-normalized").map((p) => p.agreement) } })) };
});
writeFileSync(`${out}.json`, JSON.stringify(r, null, 1));
await page.screenshot({ path: `${out}.png`, fullPage: true });
const per = {};
for (const f of r.frames) for (const e of f.executions) { const k = `${e.modelId}/${e.role}`; per[k] ??= {}; per[k][e.outcome] = (per[k][e.outcome] ?? 0) + 1; }
console.log(exercise, "setup", Math.round(r.setupMs), "ms", JSON.stringify(r.stats));
console.log(" warmup", JSON.stringify(Object.fromEntries(Object.entries(r.warmupMs).map(([k, v]) => [k, Math.round(v)]))));
console.log(" p50", JSON.stringify(Object.fromEntries(Object.entries(r.latencyP50).map(([k, v]) => [k, Math.round(v)]))));
console.log(" calls", JSON.stringify(per));
console.log(" plan", r.plan.map((e) => `${e.modelId}:${e.role}:${e.run}`).join(" "));
const v = {}; for (const f of r.frames) for (const x of f.verification) { v[x.secondary] = (v[x.secondary] ?? 0) + 1; if (x.primary !== "observed") v.primaryDoubt = (v.primaryDoubt ?? 0) + 1; }
const ar = {}; for (const f of r.frames) { if (f.association) ar[`association ${f.association.decision}`] = (ar[`association ${f.association.decision}`] ?? 0) + 1; for (const o of f.arbitration?.outcomes ?? []) ar[o] = (ar[o] ?? 0) + 1; for (const x of f.arbitration?.rejected ?? []) ar[`rejected ${x.modelId} ${x.reason}`] = (ar[`rejected ${x.modelId} ${x.reason}`] ?? 0) + 1; }
console.log(" arbitration", JSON.stringify(ar));
const mc = {}; for (const f of r.frames) for (const m of f.measurements ?? []) { const k = `${m.measure}/${m.side}`; mc[k] ??= { compared: 0, skipped: {}, diffs: [] }; if (m.status === "compared") { mc[k].compared++; mc[k].diffs.push(Math.abs(m.differenceDeg)); } else mc[k].skipped[m.reason] = (mc[k].skipped[m.reason] ?? 0) + 1; }
for (const [k, v] of Object.entries(mc)) { const d = v.diffs.sort((a, b) => a - b); console.log(" measure", k, "compared", v.compared, d.length ? `median|diff| ${d[Math.floor(d.length / 2)].toFixed(1)} max ${d.at(-1).toFixed(1)} deg` : "", JSON.stringify(v.skipped)); }
console.log(" verification", JSON.stringify(v));
await browser.close();
