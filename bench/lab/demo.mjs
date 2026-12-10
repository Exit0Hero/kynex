// DEVELOPMENT-ONLY Movement Lab demonstration (Phase 5). Drives the REAL app in headless Chrome: signs in as a test
// patient through the normal sign-in and onboarding screens, opens Account -> Movement Lab (/lab), runs live analysis
// on Chrome's fake camera (a development video), records, plays back, exports, and saves screenshots.
// Needs: the app running locally in development (see HANDOVER-phase5.md, "Local launch") with TEST_SIGN_IN_CODE set,
// a y4m development video, and playwright-core in PLAYWRIGHT_DIR (not a repo dependency).
//   BASE=http://localhost:8080 CODE=<TEST_SIGN_IN_CODE> Y4M=/path/video.y4m OUT=./shots PLAYWRIGHT_DIR=... node bench/lab/demo.mjs
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const require = createRequire(join(process.env.PLAYWRIGHT_DIR ?? process.cwd(), "x.js"));
const { chromium } = require("playwright-core");
const BASE = process.env.BASE ?? "http://localhost:8080";
const OUT = process.env.OUT ?? "bench/out/lab-demo";
mkdirSync(join(OUT, "downloads"), { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", headless: true,
  args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-video-capture=${process.env.Y4M}`, ...(process.env.GPU === "1" ? [] : ["--disable-gpu"])] });
const report = { steps: [], errors: [], downloads: [], stats: {} };
const step = (s) => { report.steps.push(s); console.log("step:", s); };

async function signIn(ctx) {
  const p = await ctx.newPage();
  p.on("pageerror", (e) => report.errors.push(String(e).slice(0, 200)));
  await p.goto(BASE); await p.waitForTimeout(2500);
  await p.getByRole("button", { name: "Sign in" }).first().click();
  await p.getByRole("button", { name: process.env.NUMBER ?? "99999 00002" }).click();
  await p.getByRole("button", { name: "Send code" }).click(); await p.waitForTimeout(2000);
  await p.locator("input").first().fill(process.env.CODE ?? "246810");
  await p.getByRole("button", { name: /verify/i }).click(); await p.waitForTimeout(3000);
  step("signed in as a test patient");
  if (await p.getByText("Before we begin").count()) {
    for (const t of ["I agree to the Terms", "My health details are accurate", "Allow QI Spine to use my exercise"]) await p.getByText(t).click();
    await p.getByRole("button", { name: "Continue" }).click(); await p.waitForTimeout(2500); step("consent");
  }
  if (await p.getByText("Tell us about you").count()) {
    await p.locator("input").first().fill("Lab Demo Patient");
    await p.getByRole("button", { name: /Date of birth/ }).click(); await p.getByRole("button", { name: "Set 1 January 1990" }).click();
    await p.getByRole("button", { name: "Male", exact: true }).click();
    await p.getByPlaceholder("Area, city or PIN code").fill("Mumbai"); await p.waitForTimeout(1500);
    for (const b of await p.$$("button")) if (((await b.textContent()) ?? "").startsWith("MumbaiMumbai")) { await b.click(); break; }
    await p.$eval("form", (f) => f.requestSubmit()); await p.waitForTimeout(3000); step("profile");
  }
  // Sandbox without a GPU: the existing development-build-only CPU delegate override (ignored in production builds).
  if (process.env.GPU !== "1") await p.evaluate(() => localStorage.setItem("kynex-pose-delegate", "CPU"));
  return p;
}

// Desktop
const desk = await browser.newContext({ permissions: ["camera"], viewport: { width: 1280, height: 900 }, acceptDownloads: true });
const p = await signIn(desk);
await p.goto(`${BASE}/account`); await p.waitForTimeout(2500);
await p.getByTestId("open-movement-lab").scrollIntoViewIfNeeded();
await p.screenshot({ path: join(OUT, "01-account-entry.png") });
await p.getByTestId("open-movement-lab").click(); await p.waitForTimeout(2500);
step(`opened ${p.url()}`);
await p.getByTestId("lab-start").click(); await p.waitForTimeout(15000);
report.stats.liveDesktop = await p.evaluate(() => window.__labStats);
await p.screenshot({ path: join(OUT, "02-live-analysis.png"), fullPage: true }); step("live analysis");
await p.getByTestId("lab-record").click(); await p.waitForTimeout(10000);
await p.getByTestId("lab-stop-rec").click(); await p.waitForTimeout(4000); step("recorded 10 s and saved locally");
const range = p.locator('input[type=range][aria-label="Playback position"]');
const max = Number(await range.getAttribute("max"));
await range.evaluate((el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, String(v)); el.dispatchEvent(new Event("input", { bubbles: true })); }, Math.round(max * 0.5));
await p.waitForTimeout(1500);
await p.screenshot({ path: join(OUT, "03-playback-analytics.png"), fullPage: true }); step("playback at 50%");
for (const name of ["JSON (all data)", "CSV (proxies)", "Video", "Snapshot PNG"]) {
  const [d] = await Promise.all([p.waitForEvent("download", { timeout: 15000 }).catch(() => null), p.getByRole("button", { name }).click()]);
  if (d) { const f = join(OUT, "downloads", d.suggestedFilename()); await d.saveAs(f); report.downloads.push(f); }
}
step(`exports: ${report.downloads.length} files`);
await p.getByRole("button", { name: "← All recordings" }).click(); await p.waitForTimeout(800);
await p.screenshot({ path: join(OUT, "05-recordings-list.png") });
// Phone-sized viewport with MoveNet verification on.
const phone = await browser.newContext({ permissions: ["camera"], viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, storageState: await desk.storageState() });
const q = await phone.newPage();
q.on("pageerror", (e) => report.errors.push(String(e).slice(0, 200)));
await q.goto(`${BASE}/lab`); await q.waitForTimeout(2500);
if (!(await q.getByRole("button", { name: "MoveNet verification: on" }).count())) await q.getByRole("button", { name: /MoveNet verification/ }).click();
await q.getByTestId("lab-start").click(); await q.waitForTimeout(30000);
report.stats.livePhoneViewport = await q.evaluate(() => window.__labStats);
report.stats.verification = (await q.getByTestId("lab-verification").innerText()).replace(/\n/g, " | ");
report.stats.horizontalOverflowPx = await q.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
await q.screenshot({ path: join(OUT, "04-phone-viewport-verification.png") }); step("phone viewport with MoveNet verification");
writeFileSync(join(OUT, "demo-report.json"), JSON.stringify(report, null, 1));
console.log(JSON.stringify(report.stats), "errors:", report.errors.length);
await browser.close();
