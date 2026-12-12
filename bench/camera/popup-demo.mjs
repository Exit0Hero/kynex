// DEVELOPMENT ONLY: renders the real CorrectionPopup component (FIX-14) in the app's dev server, over a real camera
// picture, with the person's own last 1.5 s (real frames of a development video and the pose model's landmarks for them),
// and saves screenshots. Used because the development videos do not trigger an assessable form fault (the engine marks
// front-view trunk lean as not assessable, D-FORM-1), so the pop-up cannot be shown through the live exercise screen.
//   BASE=http://localhost:8090 VIDEO=/path.y4m PF=bench/camera/inputs/squats.pf.json.gz OUT=... PLAYWRIGHT_DIR=... node bench/camera/popup-demo.mjs
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
const require = createRequire(join(process.env.PLAYWRIGHT_DIR ?? process.cwd(), "x.js"));
const { chromium } = require("playwright-core");
const BASE = process.env.BASE ?? "http://localhost:8090", OUT = process.env.OUT ?? "bench/out/camera/popup";
mkdirSync(OUT, { recursive: true });
const pf = JSON.parse(gunzipSync(readFileSync(process.env.PF)).toString()).frames;
const dir = mkdtempSync(join(tmpdir(), "kynex-popup-"));
try {
  // Frames 1.0-2.5 s into the second squat (15 fps extraction): the same instants as pf[i].
  const from = Number(process.env.FROM ?? 75), n = 22;
  execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", process.env.VIDEO, "-vf", "fps=15", "-start_number", "0", join(dir, "f%05d.jpg")]);
  const files = readdirSync(dir).filter((f) => f.endsWith(".jpg")).sort().slice(from, from + n);
  const b = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", headless: true });
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage();
  await p.route("**/__frame/*", (r) => r.fulfill({ body: readFileSync(join(dir, r.request().url().split("/").pop())), contentType: "image/jpeg" }));
  await p.goto(`${BASE}/`); await p.waitForTimeout(1500);
  await p.evaluate(async ({ files, pfs }) => {
    const React = (await import("/node_modules/.vite/deps/react.js")).default;
    const RDC = await import("/node_modules/.vite/deps/react-dom_client.js");
    const createRoot = RDC.createRoot ?? RDC.default.createRoot;
    const { CorrectionPopup } = await import("/src/components/camera/CameraParts.tsx");
    const { unpackDiagFrame } = await import("/@fs/home/claude/review/lib/motion-experimental/src/replay.ts");
    const frames = [];
    for (let i = 0; i < files.length; i++) {
      const img = new Image(); img.src = `/__frame/${files[i]}`; await img.decode();
      frames.push({ pose: unpackDiagFrame(pfs[i]), pic: await createImageBitmap(img, { resizeWidth: 240, resizeHeight: Math.round(240 * img.naturalHeight / img.naturalWidth) }) });
    }
    document.body.innerHTML = "";
    const host = document.createElement("div");
    host.style.cssText = "position:fixed;inset:0;background:#000;color:#fff";
    document.body.appendChild(host);
    const bg = document.createElement("img"); bg.src = `/__frame/${files[files.length - 1]}`; bg.style.cssText = "position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform:scaleX(-1)";
    host.appendChild(bg);
    const slot = document.createElement("div"); slot.style.cssText = "position:absolute;inset:0"; host.appendChild(slot);
    // Shoulders and hips: the trunk-lean correction's body points.
    createRoot(slot).render(React.createElement(CorrectionPopup, { frames, joints: [11, 12, 23, 24], cue: "Stay tall, don't lean", mirror: true, lang: "en", onDone: () => { window.__closed = (window.__closed ?? 0) + 1; slot.remove(); } }));
  }, { files, pfs: pf.slice(from, from + n) });
  await p.waitForTimeout(700);
  await p.screenshot({ path: join(OUT, "correction-popup-1.png") });
  await p.waitForTimeout(800);
  await p.screenshot({ path: join(OUT, "correction-popup-2.png") });
  await p.waitForTimeout(3500);
  const closed = await p.evaluate(() => window.__closed ?? 0);
  await p.screenshot({ path: join(OUT, "correction-popup-closed.png") });
  console.log(JSON.stringify({ frames: files.length, autoClosedAfter5s: closed === 1 }));
  await b.close();
} finally { rmSync(dir, { recursive: true, force: true }); }
