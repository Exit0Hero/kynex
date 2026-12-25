import { createRequire } from "node:module";
import { readFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
const require = createRequire(process.env.PLAYWRIGHT_FROM ?? import.meta.url);
export const { chromium } = require("playwright-core");
// Folder holding sq20.y4m (20 fps fake camera), state<N>.json (signed-in test-account browser state, never committed) and out/.
export const E = process.env.KYNEX_E2E_DIR ?? "./e2e-local";
export const BASE = "http://localhost:8095";
export async function open(n, out) {
  mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true,
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-video-capture=${process.env.Y4M ?? E + "/squat.y4m"}`, "--autoplay-policy=no-user-gesture-required", ...(process.env.GPU === "1" ? ["--enable-gpu", "--use-angle=d3d11"] : ["--disable-gpu"])] });
  const ctx = await b.newContext({ permissions: ["camera"], viewport: { width: 1280, height: 720 }, acceptDownloads: true, storageState: JSON.parse(readFileSync(`${E}/state${n}.json`, "utf8")) });
  if (process.env.GPU === "1") await ctx.addInitScript(() => { window.__gpu = true; localStorage.removeItem("kynex-pose-delegate"); });
  await ctx.addInitScript(() => {
    localStorage.setItem("kynex-motion-engine", "experimental");
    if (!window.__gpu) localStorage.setItem("kynex-pose-delegate", "CPU");
    window.__spoken = [];
    if (window.speechSynthesis) window.speechSynthesis.speak = (u) => { window.__spoken.push(u.text); };
    const md = navigator.mediaDevices;
    if (md?.getUserMedia) {
      const orig = md.getUserMedia.bind(md);
      window.__streams = []; window.__gum = 0;
      md.getUserMedia = async (c) => {
        window.__gum++;
        if (window.__failCamera && c?.video) throw new DOMException("Could not start video source", "NotReadableError");
        const s = await orig(c); window.__streams.push(s); return s;
      };
      window.__killCamera = () => {
        window.__failCamera = true;
        for (const s of window.__streams) for (const t of s.getVideoTracks()) { t.stop(); t.dispatchEvent(new Event("ended")); }
      };
    }
  });
  const p = await ctx.newPage();
  const log = [];
  p.on("pageerror", (e) => log.push("pageerror " + String(e).slice(0, 300)));
  p.on("console", (m) => { if (m.type() === "error") log.push("console " + m.text().slice(0, 300)); });
  return { b, ctx, p, log };
}
export const text = (p) => p.evaluate(() => document.querySelector("main")?.innerText?.replace(/\s+/g, " ").slice(0, 500) ?? document.body.innerText.replace(/\s+/g, " ").slice(0, 500));
export async function startSession(p) {
  await p.goto(`${BASE}/session`); await p.waitForTimeout(3000);
  const slider = p.locator('input[type="range"]');
  if (await slider.count()) { await slider.first().fill("2"); }
  { const no = p.getByRole("button", { name: /^(No, all as before|नहीं, सब पहले जैसा)$/ }); if (await no.count()) await no.first().click(); }
  await p.waitForTimeout(500);
  await p.getByRole("button", { name: /^(Start|Continue|शुरू करें|जारी रखें)$/ }).click();
  p.getByTestId("prep-ready").click({ timeout: 120000 }).catch(() => {});
}
export const pending = (p) => p.evaluate(() => Object.fromEntries(Object.keys(sessionStorage).filter((k) => k.startsWith("kynex:pending:")).map((k) => [k, JSON.parse(sessionStorage.getItem(k))])));
/** Stop the exercise and finish the whole session, so the next run starts afresh at exercise 1. */
export async function finishSession(p) {
  const t = async () => (await p.evaluate(() => document.body.innerText)).replace(/\s+/g, " ");
  for (let i = 0; i < 8; i++) {
    const ready = p.getByTestId("prep-ready"); if (await ready.count()) { await ready.first().click().catch(() => {}); await p.waitForTimeout(2500); }
    const stop = p.getByRole("button", { name: /^Stop$/ }); if (await stop.count()) { await stop.first().click(); await p.waitForTimeout(1500); }
    const ok = p.getByRole("button", { name: /^OK$/ }); if (await ok.count()) await ok.first().click().catch(() => {});
    const fin = p.getByRole("button", { name: /^(Finish session|Next exercise)$/ });
    if (await fin.count()) { await fin.first().click().catch(() => {}); await p.waitForTimeout(1500); }
    const sl = p.getByLabel(/Pain now, 0 to 10/); if (await sl.count()) { await sl.first().click(); await p.keyboard.press("ArrowRight"); }
    const rep = p.getByRole("button", { name: /View session report/ }); if (await rep.count()) { await rep.first().click(); await p.waitForTimeout(2500); return (await t()).slice(0, 120); }
  }
  return "NOT FINISHED: " + (await t()).slice(0, 200);
}
