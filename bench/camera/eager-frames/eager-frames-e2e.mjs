// Eager frames: same 20 fps video through the real app, main-thread CPU model, EF on vs off.
import fs, { readFileSync, writeFileSync } from "node:fs";
import { E, chromium, startSession, finishSession } from "./lib.mjs";
const on = process.env.EF === "1";
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true,
  args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-video-capture=${E}/sq20.y4m`, "--autoplay-policy=no-user-gesture-required", ...(process.env.GPU === "1" ? ["--enable-gpu", "--use-angle=d3d11"] : ["--disable-gpu"])] });
const ctx = await b.newContext({ permissions: ["camera"], viewport: { width: 1280, height: 720 }, storageState: JSON.parse(readFileSync(`${E}/state${process.env.ST ?? 1}.json`, "utf8")) });
await ctx.addInitScript(({ on, DEL }) => {
  localStorage.setItem("kynex-camera-diag", "1"); if (DEL === "CPU") localStorage.setItem("kynex-pose-delegate", "CPU"); else localStorage.removeItem("kynex-pose-delegate"); localStorage.removeItem("kynex-pose-worker");
  localStorage.setItem("kynex-camera-switches", JSON.stringify({ eagerFrames: on }));
  if (window.speechSynthesis) window.speechSynthesis.speak = () => {};
  window.__raf = []; const loop = (t) => { window.__raf.push(t); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
}, { on, DEL: process.env.DEL ?? "CPU" });
const p = await ctx.newPage();
if (process.env.THROTTLE) await (await ctx.newCDPSession(p)).send("Emulation.setCPUThrottlingRate", { rate: Number(process.env.THROTTLE) });
await startSession(p);
await p.waitForTimeout(4000); const exercise = (await p.evaluate(() => document.body.innerText)).trim().split("\n")[0].slice(0, 30);
if (!/squat/i.test(exercise)) { console.error("WRONG EXERCISE " + exercise); }
await p.waitForTimeout(Number(process.env.SECS ?? 45) * 1000);
if (process.env.BTN) console.log("BTN", JSON.stringify(await p.evaluate(() => [...document.querySelectorAll("button")].map((x) => (x.getAttribute("aria-label") ?? "") + "/" + x.innerText.trim().slice(0, 25)))));
if (process.env.PAGE) console.log("PAGE", (await p.evaluate(() => document.body.innerText)).replace(/\s+/g, " ").slice(0, 400));
const res = await p.evaluate(() => ({ runs: window.__kynexDiag?.runs ?? [], raf: window.__raf }));
const fin = await finishSession(p).catch((e) => "FINISH ERR " + e.message); if (/NOT FIN|ERR/.test(fin)) console.error(fin);
await b.close();
const r = res.runs.at(-1) ?? {}; const fr = (r.frames ?? []).filter((f) => Number.isFinite(f.inferMs) && f.inferMs > 0);
const t0 = fr[5]?.start, t1 = fr.at(-1)?.drawn, sec = (t1 - t0) / 1000, win = fr.filter((f) => f.start >= t0);
const q = (a, p) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? +s[Math.min(s.length - 1, Math.floor(s.length * p))].toFixed(1) : null; };
const med = (a) => q(a, 0.5);
const pf = win.map((f) => f.presentedFrames).filter(Number.isFinite); const dup = pf.length - new Set(pf).size;
const lat = win.filter((f) => f.captureSource === "captureTime" && f.capture <= f.start).map((f) => f.drawn - f.capture);
const caps = win.map((f) => f.capture).filter(Number.isFinite); let backwards = 0; for (let i = 1; i < caps.length; i++) if (caps[i] <= caps[i - 1]) backwards++;
const raf = res.raf.filter((t) => t >= t0 && t <= t1);
const ev = (r.events ?? []); const count = (k) => ev.filter((e) => e.kind === k && e.t >= t0).length;
const reps = ev.filter((e) => e.kind === "rep-analysis").map((e) => e.value?.classification ?? "?");
const gaps = win.slice(1).map((f, i) => f.start - win[i].start);
const vf = (r.videoFrames ?? []).filter((v) => v[0] >= t0 && v[0] <= t1); const camFps = vf.length > 1 ? 1000 * (vf.at(-1)[2] - vf[0][2]) / (vf.at(-1)[0] - vf[0][0]) : null;
const presented = pf.length ? pf.at(-1) - pf[0] + 1 : null;
const out = { exercise, ef: on, switch: r.switches?.eagerFrames, seconds: +sec.toFixed(1), cameraFps: camFps && +camFps.toFixed(1), inferenceFps: +(win.length / sec).toFixed(2),
  renderFps: +(raf.length / sec).toFixed(1), cameraFramesShown: presented, analysed: new Set(pf).size, dropped: presented && presented - new Set(pf).size, droppedPct: presented && +(100 * (presented - new Set(pf).size) / presented).toFixed(1),
  duplicates: dup, captureBackwards: backwards, inferMsMedian: med(win.map((f) => f.inferMs)), gapMsMedian: med(gaps), gapMsP95: q(gaps, 0.95),
  latencyMedian: med(lat), latencyP95: q(lat, 0.95), latN: lat.length, poseShare: +(win.filter((f) => f.pose).length / win.length).toFixed(3),
  subjectEvents: count("subject"), lost: count("lost"), accepted: count("accepted"), reps: reps.length, repKinds: reps.join(","),
  longTasksOver100: (r.longTasks ?? []).filter((x) => (x[1] ?? x.duration ?? 0) > 100).length };
fs.writeFileSync(`${E}/out/ef-raw-${on ? "on" : "off"}-${process.env.TAG ?? 0}.json`, JSON.stringify({ frames: win.map((f) => [f.start, f.drawn, f.capture, f.presentedFrames, f.inferMs, f.pose ? 1 : 0]), raf, events: ev.filter((e) => /rep|subject|lost|accepted/.test(e.kind)) }));
writeFileSync(`${E}/out/ef-sum-${on ? "on" : "off"}-${process.env.TAG ?? 0}.json`, JSON.stringify(out));
console.log(JSON.stringify(out));
