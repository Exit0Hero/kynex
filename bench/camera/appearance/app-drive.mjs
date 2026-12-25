import { chromium } from "../eager-frames/lib.mjs"; import { writeFileSync } from "node:fs";
const [y4m, dur, out] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true,
  args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-video-capture=${y4m}`, "--enable-gpu", "--use-angle=d3d11", "--ignore-certificate-errors"] });
const p = await (await b.newContext({ permissions: ["camera"], ignoreHTTPSErrors: true })).newPage();
await p.goto(`https://localhost:3444/appearance-bench.html?dur=${dur}`);
for (let i = 0; i < 300; i++) { const st = await p.evaluate(() => window.__app?.state); if (st === "done" || st === "error") break; await p.waitForTimeout(1000); }
const A = await p.evaluate(() => window.__app); await b.close();
if (A.error) console.log("ERROR", A.error); writeFileSync(out, JSON.stringify(A)); console.log(out, A.rows?.length, A.size);
