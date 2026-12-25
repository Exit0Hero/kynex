// Phase 7 v2 (P6, W3-W6): per-run camera performance from saved camera-diag runs ({ run } files written by the phone
// recorder, or bare runs). Engineering evidence only. Usage: node bench/camera/phase7-metrics.mjs <file.json>...
import { readFileSync } from "node:fs";
import { basename } from "node:path";
const q = (a, p) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const r1 = (x) => (x == null ? "-" : Math.round(x * 10) / 10);
const rows = [];
for (const f of process.argv.slice(2)) {
  const j = JSON.parse(readFileSync(f, "utf8"));
  const run = j.run ?? j;
  const fr = run.frames ?? [];
  if (fr.length < 10) continue;
  const ev = run.events ?? [];
  const backend = ev.find((e) => e.kind === "inference")?.value ?? "main-thread (no inference event)";
  const onMain = !String(backend).startsWith("worker");
  const t0 = fr[0].start, t1 = fr[fr.length - 1].drawn, secs = (t1 - t0) / 1000;
  const delay = source => fr.filter(x => x.captureSource === source && Number.isFinite(x.capture) &&
    x.capture >= 0 && x.capture <= x.start && Number.isFinite(x.drawn) && x.drawn >= x.start)
    .map(x => x.drawn - x.capture);
  const lat = delay("captureTime"), received = delay("receiveTime");
  const busy = fr.reduce((s, x) => s + (onMain ? x.inferMs : 0) + (x.preMs ?? 0) + (x.smoothMs ?? 0) + (x.onFrameMs ?? 0), 0);
  const vf = (run.videoFrames ?? []).filter((v) => v[0] >= t0 && v[0] <= t1).length;
  const lt = (run.longTasks ?? []).filter((l) => l[0] >= t0 && l[0] <= t1);
  const startup = (run.longTasks ?? []).filter((l) => l[0] < t0).map((l) => l[1]);
  rows.push({
    run: basename(f).slice(0, 40), backend, secs: r1(secs), posesPerS: r1(fr.length / secs), cameraFps: r1(vf / secs),
    neverProcessedPct: vf ? r1(100 * (1 - fr.length / vf)) : "-", poseAvailPct: r1(100 * fr.filter((x) => x.pose).length / fr.length),
    captureN: lat.length, receiveN: received.length, receiveToDrawnP95: r1(q(received, .95)),
    capToDrawnP50: r1(q(lat, 0.5)), capToDrawnP95: r1(q(lat, 0.95)), inferP50: r1(q(fr.map((x) => x.inferMs), 0.5)),
    mainBusyMsPerS: r1(busy / secs), mainBusyPct: r1(busy / secs / 10), longTasksPerMin: r1(lt.length / (secs / 60)),
    maxStartupBlockMs: startup.length ? r1(Math.max(...startup)) : 0,
    pending: ev.filter((e) => e.kind === "pending").length, staleResults: ev.filter((e) => e.kind === "worker-stale-result").length,
    workerFailed: ev.filter((e) => e.kind === "worker-failed").length,
  });
}
console.table(rows);
