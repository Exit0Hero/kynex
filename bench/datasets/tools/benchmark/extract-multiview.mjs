// Runs the app's own pose model (bench/camera/extract-live.mjs, numPoses 2) on the Multi-View Fitness dev sample.
// Cached per video; aborts if C: free space drops below 200 MB. All temp files on D:.
import { spawn, execFileSync } from "node:child_process";
import { readdirSync, existsSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
const ROOT = "D:/dev/kynex-datasets", REPO = "D:/dev/kynex-wt/integrated", IN = `${ROOT}/multiview/videos`, OUT = `${ROOT}/derived/multiview`;
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const env = { ...process.env, TEMP: "D:/dev/tmp", TMP: "D:/dev/tmp" };
mkdirSync(OUT, { recursive: true });
const ffdir = dirname((await import(`file:///${ROOT}/tools/node_modules/ffmpeg-static/index.js`)).default);
const cFree = () => Number(execFileSync("powershell", ["-NoProfile", "-Command", "(Get-PSDrive C).Free"]).toString().trim()) / 1e6;
const vite = spawn(process.execPath, [`${REPO}/artifacts/web/node_modules/vite/bin/vite.js`, "--port", "8090", "--strictPort"], { cwd: `${REPO}/artifacts/web`, env, stdio: "ignore" });
try {
  for (let i = 0; i < 120; i++) { try { if ((await fetch("http://localhost:8090/")).ok) break; } catch {} await new Promise((r) => setTimeout(r, 1000)); }
  await fetch("http://localhost:8090/src/main.tsx").catch(() => {}); await new Promise((r) => setTimeout(r, 3000));
  for (const f of readdirSync(IN).filter((x) => x.endsWith(".mp4")).sort()) {
    const out = `${OUT}/${f.replace(".mp4", "")}.mpf.json.gz`;
    if (existsSync(out)) continue;
    if (cFree() < 200) { console.log("ABORT: C: below 200 MB"); break; }
    try { execFileSync(process.execPath, [`${REPO}/bench/camera/extract-live.mjs`], { env: { ...env, PATH: `${ffdir};${env.PATH}`, BASE: "http://localhost:8090", VIDEO: `${IN}/${f}`, FPS: "15", MAX_S: "60", NUM_POSES: "2", OUT: out, CHROME, PLAYWRIGHT_DIR: `${ROOT}/tools` }, stdio: "inherit", timeout: 20 * 60 * 1000 }); }
    catch (e) { console.log(`FAILED ${f}: ${String(e.message).split("\n")[0]}`); }
  }
} finally { vite.kill(); console.log(`done; C: ${cFree().toFixed(0)} MB free`); }
