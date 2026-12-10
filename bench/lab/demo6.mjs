// DEVELOPMENT-ONLY Phase 6 Movement Lab V2 demonstration. Drives the REAL app (sign-in, onboarding, Account -> /lab)
// in headless Chrome with a development video as the fake camera, one browser per input:
//   pose1 (dance)  : core vs extended frame rate on the same input (criterion X4), extended live, recording, playback, exports
//   squats         : extended (hands + face attached on a full body), head mode, hands tab, recording + exports, page video
//   asl (hand)     : hands mode close-up, page video
//   phone viewport : extended mode at 390 x 844
//   compatibility  : a Phase 5 (v1) recording imported into local storage, opened, played and exported
// Needs: the app running locally in development with TEST_SIGN_IN_CODE, `secondary-assets.mjs --regional` done, the
// .y4m videos, playwright-core in PLAYWRIGHT_DIR.
//   BASE=http://localhost:8080 CODE=<code> POSE1=… SQUATS=… ASL=… V1=<phase5 export json> OUT=… PLAYWRIGHT_DIR=… node bench/lab/demo6.mjs
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync, renameSync, readdirSync } from "node:fs";
import { join } from "node:path";

const require = createRequire(join(process.env.PLAYWRIGHT_DIR ?? process.cwd(), "x.js"));
const { chromium } = require("playwright-core");
const BASE = process.env.BASE ?? "http://localhost:8080";
const OUT = process.env.OUT ?? "bench/out/lab-demo6";
for (const d of ["", "downloads", "video"]) mkdirSync(join(OUT, d), { recursive: true });
const report = { steps: [], errors: [], downloads: [], stats: {} };
const step = (s) => { report.steps.push(s); console.log("step:", s); };
let storage = null;
const on = (k) => !process.env.SECTIONS || process.env.SECTIONS.includes(k);

async function browserFor(y4m) {
  return chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", headless: true,
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-video-capture=${y4m}`, "--enable-precise-memory-info", ...(process.env.GPU === "1" ? [] : ["--disable-gpu"])] });
}
async function page(browser, { w = 1440, h = 960, phone = false, video = null } = {}) {
  const ctx = await browser.newContext({ permissions: ["camera"], viewport: { width: w, height: h }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone, acceptDownloads: true, ...(storage ? { storageState: storage } : {}), ...(video ? { recordVideo: { dir: join(OUT, "video", video), size: { width: Math.min(w, 1280), height: Math.min(h, 800) } } } : {}) });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => report.errors.push(String(e).slice(0, 300)));
  return { ctx, p };
}
async function signIn(browser) {
  const { ctx, p } = await page(browser);
  await p.goto(BASE); await p.waitForTimeout(2500);
  await p.getByRole("button", { name: "Sign in" }).first().click();
  await p.getByRole("button", { name: process.env.NUMBER ?? "99999 00002" }).click();
  await p.getByRole("button", { name: "Send code" }).click(); await p.waitForTimeout(2000);
  await p.locator("input").first().fill(process.env.CODE ?? "246810");
  await p.getByRole("button", { name: /verify/i }).click(); await p.waitForTimeout(3000);
  if (await p.getByText("Before we begin").count()) {
    for (const t of ["I agree to the Terms", "My health details are accurate", "Allow QI Spine to use my exercise"]) await p.getByText(t).click();
    await p.getByRole("button", { name: "Continue" }).click(); await p.waitForTimeout(2500);
  }
  if (await p.getByText("Tell us about you").count()) {
    await p.locator("input").first().fill("Lab Demo Patient");
    await p.getByRole("button", { name: /Date of birth/ }).click(); await p.getByRole("button", { name: "Set 1 January 1990" }).click();
    await p.getByRole("button", { name: "Male", exact: true }).click();
    await p.getByPlaceholder("Area, city or PIN code").fill("Mumbai"); await p.waitForTimeout(1500);
    for (const b of await p.$$("button")) if (((await b.textContent()) ?? "").startsWith("MumbaiMumbai")) { await b.click(); break; }
    await p.$eval("form", (f) => f.requestSubmit()); await p.waitForTimeout(3000);
  }
  // Sandbox without a GPU: the existing development-build-only CPU delegate override (ignored in production builds).
  if (process.env.GPU !== "1") await p.evaluate(() => localStorage.setItem("kynex-pose-delegate", "CPU"));
  step("signed in as a test patient (sign-in + onboarding screens)");
  storage = await ctx.storageState();
  return { ctx, p };
}
const stats = (p) => p.evaluate(() => window.__labStats ?? null);
/** Share of 1/3-second samples over `ms` on which a hand was observed, and wait (up to 10 s) for one to screenshot. */
async function handMoment(p, ms = 6000) {
  let seen = 0, n = 0;
  for (let t = 0; t < ms; t += 333) { const s = await stats(p); n++; if (s?.hands && (s.hands.left === "observed" || s.hands.right === "observed")) seen++; await p.waitForTimeout(333); }
  for (let t = 0; t < 10000; t += 100) { const s = await stats(p); if (s?.hands && (s.hands.left === "observed" || s.hands.right === "observed")) break; await p.waitForTimeout(100); }
  return seen / Math.max(1, n);
}
async function ensureSignedIn(b) { if (!storage) { const { ctx } = await signIn(b); await ctx.close(); } }
/** Average the Lab's own fps over `ms`, sampling once a second (after a settle period). */
async function measure(p, ms) {
  const xs = [];
  for (let t = 0; t < ms; t += 1000) { await p.waitForTimeout(1000); const s = await stats(p); if (s) xs.push(s); }
  const fps = xs.map((s) => s.fps), lat = xs.map((s) => s.latencyMs).filter(Number.isFinite), lab = xs.map((s) => s.labMs);
  const mean = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
  const last = xs.at(-1) ?? {};
  return { fpsMean: mean(fps), fpsMin: Math.min(...fps), latencyMean: mean(lat), labMsMean: mean(lab), counts: last.counts, models: last.models, samples: xs.length };
}
async function mode(p, m) { await p.getByTestId(`lab-mode-${m}`).click(); await p.waitForTimeout(500); }
async function exportsOf(p, tag) {
  for (const name of ["JSON (all data)", "CSV (measurements)", "Video", "Snapshot PNG"]) {
    if (!(await p.getByRole("button", { name }).count())) { report.steps.push(`${tag}: no "${name}" export (not applicable)`); continue; }
    const [d] = await Promise.all([p.waitForEvent("download", { timeout: 20000 }).catch(() => null), p.getByRole("button", { name }).click()]);
    if (d) { const f = join(OUT, "downloads", `${tag}-${d.suggestedFilename()}`); await d.saveAs(f); report.downloads.push(f); }
  }
}
async function record(p, ms) {
  await p.getByTestId("lab-record").click(); await p.waitForTimeout(ms);
  await p.getByTestId("lab-stop-rec").click(); await p.waitForTimeout(5000);
}
async function seekHalf(p) {
  const range = p.locator('input[type=range][aria-label="Playback position"]');
  const max = Number(await range.getAttribute("max"));
  await range.evaluate((el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, String(v)); el.dispatchEvent(new Event("input", { bubbles: true })); }, Math.round(max * 0.5));
  await p.waitForTimeout(1500);
}

// ---- A. pose1: core vs extended (X4), extended live, record, playback, exports ---------------------------------------
if (on("A")) {
  const b = await browserFor(process.env.POSE1);
  const { p } = await signIn(b);
  await p.goto(`${BASE}/account`); await p.waitForTimeout(2500);
  await p.getByTestId("open-movement-lab").scrollIntoViewIfNeeded();
  await p.screenshot({ path: join(OUT, "01-account-entry.png") });
  await p.getByTestId("open-movement-lab").click(); await p.waitForTimeout(2500);
  step(`opened ${p.url()}`);
  await mode(p, "core");
  await p.getByTestId("lab-start").click(); await p.waitForTimeout(12000);
  report.stats.pose1Core = await measure(p, 20000);
  await p.screenshot({ path: join(OUT, "02-core-mode.png") });
  await mode(p, "extended"); await p.waitForTimeout(8000);
  report.stats.pose1Extended = await measure(p, 20000);
  await p.screenshot({ path: join(OUT, "03-extended-mode-dance.png"), fullPage: true });
  step(`pose1 core ${report.stats.pose1Core.fpsMean.toFixed(1)} fps vs extended ${report.stats.pose1Extended.fpsMean.toFixed(1)} fps`);
  await record(p, 10000); step("recorded 10 s (extended, dance)");
  await seekHalf(p);
  await p.screenshot({ path: join(OUT, "04-playback-extended-dance.png"), fullPage: true });
  await exportsOf(p, "pose1-extended");
  await b.close();
}
// ---- B. squats: extended with hands + face attached; head mode; hands tab; recording; page video ---------------------
if (on("B")) {
  const b = await browserFor(process.env.SQUATS);
  await ensureSignedIn(b);
  const { ctx, p } = await page(b, { video: "squats-extended" });
  await p.goto(`${BASE}/lab`); await p.waitForTimeout(2500);
  await mode(p, "core");
  await p.getByTestId("lab-start").click(); await p.waitForTimeout(10000);
  report.stats.squatsCore = await measure(p, 15000);
  await mode(p, "extended"); await p.waitForTimeout(8000);
  report.stats.squatsExtended = await measure(p, 15000);
  report.stats.squatsHandObservedShare = await handMoment(p);
  await p.screenshot({ path: join(OUT, "05-extended-mode-squats.png"), fullPage: true });
  await p.getByTestId("lab-region-tab-hand").click(); await handMoment(p, 0);
  await p.locator('[data-testid="lab-proxies"]').first().scrollIntoViewIfNeeded();
  await p.screenshot({ path: join(OUT, "06-hands-measurements-tab.png") });
  await mode(p, "head"); await p.waitForTimeout(6000);
  report.stats.squatsHead = await measure(p, 8000);
  await p.getByTestId("lab-region-tab-head").click(); await p.waitForTimeout(800);
  await p.screenshot({ path: join(OUT, "07-head-mode.png"), fullPage: true });
  await mode(p, "extended"); await p.waitForTimeout(5000);
  // Region selection: hide everything but hands and face.
  for (const r of ["body", "foot", "derived", "estimated"]) await p.getByTestId(`lab-region-${r}`).locator("input").uncheck();
  await p.waitForTimeout(1500);
  await p.locator('[data-testid="lab-video"]').scrollIntoViewIfNeeded();
  await p.screenshot({ path: join(OUT, "08-region-selection-hands-face-only.png") });
  for (const r of ["body", "foot", "derived", "estimated"]) await p.getByTestId(`lab-region-${r}`).locator("input").check();
  await record(p, 10000); step("recorded 10 s (extended, squats)");
  await seekHalf(p);
  await p.screenshot({ path: join(OUT, "09-playback-extended-squats.png"), fullPage: true });
  await exportsOf(p, "squats-extended");
  await ctx.close();
  await b.close();
}
// ---- C. asl: hands mode close-up ---------------------------------------------------------------------------------------
if (on("C")) {
  const b = await browserFor(process.env.ASL);
  await ensureSignedIn(b);
  const { ctx, p } = await page(b, { video: "asl-hands" });
  await p.goto(`${BASE}/lab`); await p.waitForTimeout(2500);
  await mode(p, "hands");
  await p.getByTestId("lab-start").click(); await p.waitForTimeout(12000);
  report.stats.aslHands = await measure(p, 12000);
  await p.getByTestId("lab-region-tab-hand").click();
  report.stats.aslHandObservedShare = await handMoment(p);
  await p.screenshot({ path: join(OUT, "10-hands-mode-closeup.png"), fullPage: true });
  await record(p, 8000); step("recorded 8 s (hands, close-up)");
  await exportsOf(p, "asl-hands");
  await ctx.close();
  await b.close();
}
// ---- D. phone viewport, extended on squats ------------------------------------------------------------------------------
if (on("D")) {
  const b = await browserFor(process.env.SQUATS);
  await ensureSignedIn(b);
  const { p } = await page(b, { w: 390, h: 844, phone: true });
  await p.goto(`${BASE}/lab`); await p.waitForTimeout(2500);
  await mode(p, "extended");
  await p.getByTestId("lab-start").click(); await p.waitForTimeout(15000);
  report.stats.phoneExtended = await measure(p, 10000);
  report.stats.phoneOverflowPx = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  await p.screenshot({ path: join(OUT, "11-phone-viewport-extended.png") });
  await b.close();
}
// ---- E. Phase 5 (v1) recording compatibility ---------------------------------------------------------------------------
if (on("E")) {
  const b = await browserFor(process.env.POSE1);
  await ensureSignedIn(b);
  const { p } = await page(b);
  await p.goto(`${BASE}/lab`); await p.waitForTimeout(2500);
  const v1 = JSON.parse(readFileSync(process.env.V1, "utf8"));
  const { summaries, frames, ...meta } = v1;
  await p.evaluate(({ meta, frames }) => new Promise((res, rej) => {
    const r = indexedDB.open("kynex-lab", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("recordings", { keyPath: "meta.id" }); // same store as lib/lab/store.ts
    r.onsuccess = () => { const db = r.result; const tx = db.transaction("recordings", "readwrite"); tx.objectStore("recordings").put({ meta: { ...meta, id: "phase5-v1-import" }, frames, video: null, videoStartOffsetMs: 0 }); tx.oncomplete = () => res(true); tx.onerror = () => rej(tx.error); };
    r.onerror = () => rej(r.error);
  }), { meta, frames });
  await p.getByRole("tab", { name: "Recordings" }).click(); await p.waitForTimeout(1000);
  const rows = p.locator('[data-testid="lab-recordings"] li');
  const n = await rows.count();
  for (let i = 0; i < n; i++) if ((await rows.nth(i).innerText()).includes("142 frames")) { await rows.nth(i).getByRole("button", { name: "Open" }).click(); break; }
  await p.waitForTimeout(1500);
  await seekHalf(p);
  report.stats.v1 = { analyticsRows: await p.locator('[data-testid="lab-analytics"] tbody tr').count(), summary: (await p.getByTestId("lab-summary").innerText()).replace(/\n/g, " | ").slice(0, 400) };
  await p.screenshot({ path: join(OUT, "12-phase5-recording-compatibility.png"), fullPage: true });
  await exportsOf(p, "phase5-v1");
  step(`Phase 5 recording opened: ${report.stats.v1.analyticsRows} analytics rows`);
  await b.close();
}
// Page videos: give them stable names.
for (const d of ["squats-extended", "asl-hands"].filter((d) => { try { return readdirSync(join(OUT, "video", d)).length > 0; } catch { return false; } })) { const dir = join(OUT, "video", d); for (const f of readdirSync(dir)) renameSync(join(dir, f), join(OUT, "video", `${d}.webm`)); }
writeFileSync(join(OUT, `demo6-report${process.env.SECTIONS ? `-${process.env.SECTIONS}` : ""}.json`), JSON.stringify(report, null, 1));
console.log(JSON.stringify(report.stats, (k, v) => (typeof v === "number" ? Math.round(v * 10) / 10 : v)), "errors:", report.errors.length, report.errors.slice(0, 3));
