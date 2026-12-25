// Drive detector-bench.html with a fake camera and summarise. Usage: node det-drive.mjs <y4m> "<query>" <label>
import { chromium } from "../eager-frames/lib.mjs";
const [y4m, query, label] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true,
  args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-video-capture=${y4m}`, "--enable-gpu", "--use-angle=d3d11", "--ignore-certificate-errors", "--enable-unsafe-webgpu", "--enable-precise-memory-info"] });
const ctx = await b.newContext({ permissions: ["camera"], ignoreHTTPSErrors: true });
const p = await ctx.newPage();
await p.goto(`https://localhost:3444/detector-bench.html?${query}`);
for (let i = 0; i < 200; i++) { const st = await p.evaluate(() => window.__det?.state); if (st === "done" || st === "error") break; await p.waitForTimeout(1000); }
const B = await p.evaluate(() => window.__det); await b.close();
if (B.error) { console.log(label, "ERROR", B.error.slice(0, 400)); process.exit(0); }
const med = (a) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? +s[s.length >> 1].toFixed(1) : null; };
const p95 = (a) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? +s[Math.floor(s.length * 0.95)].toFixed(1) : null; };
const mp = B.mp.slice(20), t0 = mp[0][1], sec = (mp.at(-1)[1] - t0) / 1000;
const truthAt = new Map(B.mp.map((r) => [r[0], r[4]]));
// Appearances: first frame whose truth turns 1 -> 2 (capture time).
const appear = []; for (let i = 1; i < B.mp.length; i++) if (B.mp[i - 1][4] === 1 && B.mp[i][4] === 2 && B.mp[i][1] >= t0) appear.push(B.mp[i][0]);
const delays = (rows, nIdx) => appear.map((a) => { const r = rows.find((x) => x[0] >= a && x[nIdx] >= 2); return r ? r[1] - a : null; }); // result time - appearance capture
const det = B.det.filter((r) => r[1] >= t0);
const dTruth = det.map((r) => [r, truthAt.get(r[0])]).filter(([, t]) => t);
const out = { label, mpPerSec: +(mp.length / sec).toFixed(1), mpMs: med(mp.map((r) => r[3])), mpMsP95: p95(mp.map((r) => r[3])),
  detPerSec: det.length ? +(det.length / sec).toFixed(1) : 0, detRunMs: med(det.map((r) => r[3])), detRunP95: p95(det.map((r) => r[3])), detPrepPostMs: med(det.map((r) => r[4])),
  detLatency: med(det.map((r) => r[1] - r[0])),
  missedTwo: dTruth.length ? +(100 * dTruth.filter(([r, t]) => t === 2 && r[2] < 2).length / Math.max(1, dTruth.filter(([, t]) => t === 2).length)).toFixed(1) : null,
  extraOne: dTruth.length ? +(100 * dTruth.filter(([r, t]) => t === 1 && r[2] >= 2).length / Math.max(1, dTruth.filter(([, t]) => t === 1).length)).toFixed(1) : null,
  missedOne: dTruth.length ? +(100 * dTruth.filter(([r]) => r[2] === 0).length / dTruth.length).toFixed(1) : null,
  newcomerDelayDet: det.length ? delays(det, 2).map((x) => x && Math.round(x)) : null,
  newcomerDelayMp: B.cfg.mp === 2 ? delays(mp, 2).map((x) => x && Math.round(x)) : null,
  heapMB: B.heap && +(B.heap / 1e6).toFixed(1), loadMs: B.loadMs };
if (process.env.DUMP) { const h = (rows, i) => rows.reduce((m, r) => (m[r[i]] = (m[r[i]] ?? 0) + 1, m), {}); out.detBoxCounts = h(det, 2); out.mpPeopleCounts = h(mp, 2); }
console.log(JSON.stringify(out));
