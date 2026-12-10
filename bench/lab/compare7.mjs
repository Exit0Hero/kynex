// DEVELOPMENT-ONLY Phase 7 A/B/C/D comparison: the same input video, machine and external measurement for every
// engine version (Phase 5, Phase 6, Phase 7 builds, each served by its own local app on its own port). Measures what
// every version exposes the same way (window.__labStats: fps over 2 s, inference-start->screen latency, Lab cost,
// identifier counts, hand statuses) plus the JS heap. Desktop integration on the sandbox CPU: NOT smartphone results.
//   CODE=<local test sign-in code> TARGETS="p5=http://localhost:8081=99999 00001=core,p6=...=core+extended+hands,p7=..." INPUT=name=/path.y4m OUT=... PLAYWRIGHT_DIR=... node bench/lab/compare7.mjs
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
const require = createRequire(join(process.env.PLAYWRIGHT_DIR ?? process.cwd(), "x.js"));
const { chromium } = require("playwright-core");
const OUT = process.env.OUT ?? "bench/out/compare7"; mkdirSync(OUT, { recursive: true });
const [inputName, y4m] = process.env.INPUT.split("=");
const targets = process.env.TARGETS.split(",").map((t) => { const [name, base, number, modes] = t.split("="); return { name, base, number, modes: modes.split("+") }; });
const WARM = Number(process.env.WARM ?? 10000), MEASURE = Number(process.env.MEASURE ?? 20000);

async function signIn(b, t) {
  const stateFile = join(OUT, `state-${t.name}.json`);
  if (existsSync(stateFile)) return JSON.parse(readFileSync(stateFile, "utf8"));
  const ctx = await b.newContext(); const p = await ctx.newPage();
  await p.goto(t.base); await p.waitForTimeout(2500);
  await p.getByRole("button", { name: "Sign in" }).first().click();
  await p.getByRole("button", { name: t.number }).click();
  await p.getByRole("button", { name: "Send code" }).click(); await p.waitForTimeout(2000);
  if (!process.env.CODE) throw new Error("set CODE to the TEST_SIGN_IN_CODE the local app was started with");
  await p.locator("input").first().fill(process.env.CODE);
  await p.getByRole("button", { name: /verify/i }).click(); await p.waitForTimeout(3000);
  if (await p.getByText("Before we begin").count()) { for (const x of ["I agree to the Terms", "My health details are accurate", "Allow QI Spine to use my exercise"]) await p.getByText(x).click(); await p.getByRole("button", { name: "Continue" }).click(); await p.waitForTimeout(2500); }
  if (await p.getByText("Tell us about you").count()) {
    await p.locator("input").first().fill("Bench Patient");
    await p.getByRole("button", { name: /Date of birth/ }).click(); await p.getByRole("button", { name: "Set 1 January 1990" }).click();
    await p.getByRole("button", { name: "Male", exact: true }).click();
    await p.getByPlaceholder("Area, city or PIN code").fill("Mumbai"); await p.waitForTimeout(1500);
    for (const bt of await p.$$("button")) if (((await bt.textContent()) ?? "").startsWith("MumbaiMumbai")) { await bt.click(); break; }
    await p.$eval("form", (f) => f.requestSubmit()); await p.waitForTimeout(3000);
  }
  const st = await ctx.storageState(); writeFileSync(stateFile, JSON.stringify(st)); await ctx.close(); return st;
}
const q = (v, p) => { const s = v.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))] : null; };
const mean = (v) => { const s = v.filter(Number.isFinite); return s.length ? s.reduce((a, b) => a + b, 0) / s.length : null; };
const results = [];
const b = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", headless: true, args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-video-capture=${y4m}`, "--enable-precise-memory-info", "--disable-gpu"] });
for (const t of targets) {
  const storageState = await signIn(b, t);
  const ctx = await b.newContext({ permissions: ["camera"], viewport: { width: 1440, height: 960 }, storageState });
  await ctx.addInitScript(() => { localStorage.setItem("kynex-pose-delegate", "CPU"); localStorage.removeItem("kynex-camera-switches"); localStorage.removeItem("kynex-lab-tier"); });
  const p = await ctx.newPage();
  await p.goto(`${t.base}/lab`); await p.waitForTimeout(3000);
  for (const mode of t.modes) {
    if (await p.getByTestId(`lab-mode-${mode}`).count()) await p.getByTestId(`lab-mode-${mode}`).click();
    else if (mode !== "core") { results.push({ target: t.name, mode, unsupported: true }); continue; }
    if (await p.getByTestId("lab-start").count()) await p.getByTestId("lab-start").click();
    await p.waitForTimeout(WARM);
    const s = [];
    for (let k = 0; k < MEASURE; k += 500) { s.push(await p.evaluate(() => ({ st: window.__labStats ?? null, heap: performance.memory ? performance.memory.usedJSHeapSize / 1048576 : null }))); await p.waitForTimeout(500); }
    const st = s.map((x) => x.st).filter(Boolean);
    const hands = st.filter((x) => x.hands);
    results.push({
      target: t.name, input: inputName, mode, samples: st.length,
      fpsMean: mean(st.map((x) => x.fps)), fpsP10: q(st.map((x) => x.fps), 0.1),
      latencyMed: q(st.map((x) => x.latencyMs), 0.5), latencyP95: q(st.map((x) => x.latencyMs), 0.95), labMsMean: mean(st.map((x) => x.labMs)),
      detectedMed: st.some((x) => x.counts) ? q(st.map((x) => x.counts?.detected), 0.5) : 33, detectedMax: st.some((x) => x.counts) ? Math.max(...st.map((x) => x.counts?.detected ?? 0)) : 33,
      handObserved: hands.length ? hands.filter((x) => x.hands.left === "observed" || x.hands.right === "observed").length / hands.length : null,
      faceObserved: st.some((x) => x.counts) ? st.filter((x) => (x.counts?.byModel?.["mp-face"] ?? 0) > 0).length / st.length : null,
      heapMeanMB: mean(s.map((x) => x.heap)), heapMaxMB: Math.max(...s.map((x) => x.heap ?? 0)),
    });
    console.log(JSON.stringify(results.at(-1)));
  }
  await ctx.close();
}
await b.close();
writeFileSync(join(OUT, `compare-${inputName}.json`), JSON.stringify(results, null, 1));
