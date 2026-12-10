// DEVELOPMENT ONLY: sign a local test patient in and save the browser state (no data leaves the machine).
//   BASE=http://localhost:8090 CODE=<TEST_SIGN_IN_CODE> NUMBER="99999 00001" OUT=state.json PLAYWRIGHT_DIR=... node bench/camera/signin.mjs
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
const require = createRequire(join(process.env.PLAYWRIGHT_DIR ?? process.cwd(), "x.js"));
const { chromium } = require("playwright-core");
if (!process.env.CODE) throw new Error("set CODE");
const b = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", headless: true });
const ctx = await b.newContext(); const p = await ctx.newPage();
await p.goto(process.env.BASE); await p.waitForTimeout(2500);
await p.getByRole("button", { name: "Sign in" }).first().click();
await p.getByRole("button", { name: process.env.NUMBER ?? "99999 00001" }).click();
await p.getByRole("button", { name: "Send code" }).click(); await p.waitForTimeout(2000);
await p.locator("input").first().fill(process.env.CODE);
await p.getByRole("button", { name: /verify/i }).click(); await p.waitForTimeout(3000);
if (await p.getByText("Before we begin").count()) { for (const x of ["I agree to the Terms", "My health details are accurate", "Allow QI Spine to use my exercise"]) await p.getByText(x).click(); await p.getByRole("button", { name: "Continue" }).click(); await p.waitForTimeout(2500); }
if (await p.getByText("Tell us about you").count()) {
  await p.locator("input").first().fill("Camera Test");
  await p.getByRole("button", { name: /Date of birth/ }).click(); await p.getByRole("button", { name: "Set 1 January 1990" }).click();
  await p.getByRole("button", { name: "Male", exact: true }).click();
  await p.getByPlaceholder("Area, city or PIN code").fill("Mumbai"); await p.waitForTimeout(1500);
  for (const bt of await p.$$("button")) if (((await bt.textContent()) ?? "").startsWith("MumbaiMumbai")) { await bt.click(); break; }
  await p.$eval("form", (f) => f.requestSubmit()); await p.waitForTimeout(3000);
}
await p.goto(process.env.BASE + "/session"); await p.waitForTimeout(3000);
await p.screenshot({ path: (process.env.OUT ?? "state.json").replace(/\.json$/, "-session.png") });
writeFileSync(process.env.OUT ?? "state.json", JSON.stringify(await ctx.storageState()));
await b.close(); console.log("signed in");
