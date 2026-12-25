// Time MediaPipe Full in VIDEO mode: numPoses 1 vs 2 on a one-person and a two-person fake camera (laptop GPU).
import { chromium } from "../eager-frames/lib.mjs";
// Needs bench/camera/bottleneck/serve.mjs running (https://localhost:3444). Usage: node det-trigger.mjs <video.y4m> <numPoses> <label>
const [y4m, poses, label] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true,
  args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-video-capture=${y4m}`, "--enable-gpu", "--use-angle=d3d11", "--ignore-certificate-errors"] });
const ctx = await b.newContext({ permissions: ["camera"], ignoreHTTPSErrors: true });
const p = await ctx.newPage();
await p.goto(`https://localhost:3444/bench.html?mode=pose&poses=${poses}&dur=30&w=720&h=640&fps=20`);
for (let i = 0; i < 120; i++) { const st = await p.evaluate(() => window.__bench?.state); if (st === "done" || st === "error") break; await p.waitForTimeout(1000); }
const B = await p.evaluate(() => window.__bench); await b.close();
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? +s[s.length >> 1].toFixed(1) : null; };
const by = {}; B.model.forEach((ms, i) => { const k = B.posesFound[i]; (by[k] ??= []).push(ms); });
console.log(label, "numPoses", poses, "state", B.state, B.error ?? "", "| model ms median by people found:", Object.entries(by).map(([k, v]) => `${k} people: ${med(v.slice(5))} ms (n=${v.length})`).join(", "));
