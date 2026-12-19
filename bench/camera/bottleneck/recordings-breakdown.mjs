// D3/D4 (camera bottleneck isolation): stage breakdown from saved camera-diag runs. Usage: node recordings-breakdown.mjs <file.json>...
import { readFileSync } from "node:fs";
import { basename } from "node:path";
const q = (a, p) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? Math.round(s[Math.min(s.length - 1, Math.floor(p * s.length))] * 10) / 10 : null; };
for (const f of process.argv.slice(2)) {
  const run = JSON.parse(readFileSync(f, "utf8")).run;
  const fr = run.frames, ev = run.events;
  if (!fr || fr.length < 10) continue;
  const backend = ev.find((e) => e.kind === "inference")?.value ?? "main-thread";
  const worker = String(backend).startsWith("worker");
  const t0 = fr[0].start, t1 = fr.at(-1).drawn, secs = (t1 - t0) / 1000;
  const vf = run.videoFrames.filter((v) => v[0] >= t0 && v[0] <= t1);
  const presented = vf.length > 1 ? vf.at(-1)[2] - vf[0][2] : null;
  const cap = vf.map((v) => v[1]).filter(Number.isFinite);
  const capInt = cap.slice(1).map((c, i) => c - cap[i]);
  const sum = (k) => fr.reduce((s, x) => s + (x[k] ?? 0), 0) / secs;
  const out = {
    run: basename(f).slice(8, 27), backend, secs: Math.round(secs),
    presentedFps: presented != null ? Math.round(presented / secs * 10) / 10 : null, observedCallbackFps: Math.round(vf.length / secs * 10) / 10,
    captureIntervalP50: q(capInt, .5), analysedFps: Math.round(fr.length / secs * 10) / 10,
    "model ms/s (main only)": worker ? 0 : Math.round(sum("inferMs")), "pre ms/s": Math.round(sum("preMs")), "smooth ms/s": Math.round(sum("smoothMs")), "onFrame ms/s": Math.round(sum("onFrameMs")),
    modelP50: q(fr.map((x) => x.inferMs), .5), preP50: q(fr.map((x) => x.preMs), .5), smoothP50: q(fr.map((x) => x.smoothMs), .5), onFrameP50: q(fr.map((x) => x.onFrameMs), .5),
  };
  if (worker) {
    const grab = fr.filter((x) => x.capture != null).map((x) => x.start - x.capture);
    const wait = fr.map((x) => x.drawn - x.start - x.inferMs - (x.preMs ?? 0) - (x.smoothMs ?? 0) - (x.onFrameMs ?? 0));
    Object.assign(out, { grabDelayP50: q(grab, .5), grabDelayP95: q(grab, .95), "pendingWait+transferP50": q(wait, .5), "pendingWait+transferP95": q(wait, .95) });
  }
  console.log(JSON.stringify(out));
}
