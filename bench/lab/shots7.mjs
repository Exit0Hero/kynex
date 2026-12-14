// DEVELOPMENT-ONLY: Phase 7 Movement Lab screenshots (desktop headless Chrome, development videos as the fake camera).
// A 390x844 viewport is a phone-SIZED viewport, not a smartphone test.
//   BASE=http://localhost:8080 STATE=state.json SQUAT=/path.y4m ASL=/path.y4m OUT=... PLAYWRIGHT_DIR=... node bench/lab/shots7.mjs
import { createRequire } from "node:module";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
const require = createRequire(join(process.env.PLAYWRIGHT_DIR ?? process.cwd(), "x.js"));
const { chromium } = require("playwright-core");
const BASE = process.env.BASE ?? "http://localhost:8080", OUT = process.env.OUT ?? "bench/out/shots7";
mkdirSync(OUT, { recursive: true });
const state = JSON.parse(readFileSync(process.env.STATE, "utf8"));
async function session(y4m, viewport, fn) {
  const b = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", headless: true, args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-video-capture=${y4m}`] });
  const ctx = await b.newContext({ permissions: ["camera"], viewport, deviceScaleFactor: viewport.width < 500 ? 2 : 1, storageState: state });
  // Default switches (the stored sign-in state may carry verification switches from earlier phases).
  await ctx.addInitScript(() => { localStorage.setItem("kynex-pose-delegate", "CPU"); localStorage.removeItem("kynex-camera-switches"); });
  const p = await ctx.newPage();
  await p.goto(`${BASE}/lab`); await p.waitForTimeout(3000);
  try { await fn(p); } finally { await b.close(); }
}
const shot = (p, name, opts = {}) => p.screenshot({ path: join(OUT, name), ...opts });

// 1-4: squat clip, extended mode: view chips + decluttered overlay, panels, 3D presets, tier selector.
await session(process.env.SQUAT, { width: 1440, height: 1000 }, async (p) => {
  await p.getByTestId("lab-mode-extended").click();
  await p.getByTestId("lab-start").click(); await p.waitForTimeout(12000);
  await shot(p, "01-extended-squat-live.png");
  await p.getByTestId("lab-extended").scrollIntoViewIfNeeded().catch(() => {});
  await shot(p, "02-extended-panel.png", { fullPage: true });
  await p.getByTestId("lab-3d-presets").getByRole("button", { name: "Oblique" }).click().catch(() => {}); await p.waitForTimeout(1500);
  await p.getByTestId("lab-3d").screenshot({ path: join(OUT, "03-3d-oblique-preset.png") }).catch(() => {});
  await p.getByTestId("lab-tier").scrollIntoViewIfNeeded(); await p.getByTestId("lab-tier").screenshot({ path: join(OUT, "04-tier-selector.png") }).catch(() => {});
  // Estimated points switched on explicitly, for comparison with the default (hidden).
  const est = p.getByTestId("lab-region-estimated").locator("input");
  if (await est.count()) { await est.check(); await p.waitForTimeout(1500); await p.getByTestId("lab-video").scrollIntoViewIfNeeded().catch(() => {}); await shot(p, "05-estimated-points-on.png"); }
});
// 6: close-up hand clip, hands mode.
await session(process.env.ASL, { width: 1440, height: 1000 }, async (p) => {
  await p.getByTestId("lab-mode-hands").click();
  await p.getByTestId("lab-start").click(); await p.waitForTimeout(12000);
  await shot(p, "06-hands-mode-closeup.png");
  await p.locator('[data-testid="lab-diagnostics"] summary').click(); await p.waitForTimeout(500);
  await p.getByTestId("lab-diagnostics").scrollIntoViewIfNeeded();
  await p.getByTestId("lab-diagnostics").screenshot({ path: join(OUT, "07-diagnostics-and-benchmark-panel.png") });
});
// 8: phone-sized viewport (NOT a smartphone test).
await session(process.env.SQUAT, { width: 390, height: 844 }, async (p) => {
  await p.getByTestId("lab-mode-core").click();
  await p.getByTestId("lab-start").click(); await p.waitForTimeout(10000);
  await shot(p, "08-phone-sized-viewport.png");
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  console.log("horizontal overflow px at 390:", overflow);
});
console.log("done");
