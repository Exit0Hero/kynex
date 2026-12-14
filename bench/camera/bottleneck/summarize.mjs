// DEVELOPMENT DIAGNOSTIC ONLY: one line per bench result file (D1/D2/D5). Usage: node summarize.mjs <file.json>...
import { readFileSync } from "node:fs";
const q = (a, p) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? Math.round(s[Math.min(s.length - 1, Math.floor(p * s.length))] * 10) / 10 : null; };
for (const f of process.argv.slice(2)) {
  const { label, tempBefore, tempAfter, chromePssKbMax, bench: b } = JSON.parse(readFileSync(f, "utf8"));
  if (!b || b.state !== "done") { console.log(label, "state", b?.state, b?.error); continue; }
  const vf = b.vf, secs = (b.endedAt - b.startedAt) / 1000;
  const cap = vf.map((x) => x[1]).filter(Number.isFinite), ci = cap.slice(1).map((c, i) => c - cap[i]);
  const presented = vf.at(-1)[2] - vf[0][2];
  const st = b.settings, se = b.settingsEnd ?? {};
  console.log(JSON.stringify({ label, temp: `${tempBefore}->${tempAfter}`, res: `${st.width}x${st.height}`, fpsSetting: st.frameRate,
    expStart: st.exposureTime ?? null, expEnd: se.exposureTime ?? null, applyError: b.applyError, capExpRange: b.capabilities?.exposureTime ? [b.capabilities.exposureTime.min, b.capabilities.exposureTime.max] : null,
    capFps: b.capabilities?.frameRate?.max ?? null, presentedFps: Math.round(presented / secs * 10) / 10, observedFps: Math.round(vf.length / secs * 10) / 10,
    intervalP50: q(ci, .5), intervalP95: q(ci, .95),
    ...(b.model.length ? { modelP50: q(b.model, .5), modelP95: q(b.model, .95), analysedFps: Math.round(b.model.length / secs * 10) / 10, poseAvailPct: Math.round(100 * b.posesFound.filter((x) => x > 0).length / b.posesFound.length), renderP50: q(b.render, .5), modelLoadMs: Math.round(b.modelLoadMs), longTasksPerMin: Math.round(b.longTasks.length / secs * 60) } : {}),
    ...(b.frames?.length ? (() => { const f = b.frames, one = f.filter((x) => x[1] === 1), two = f.filter((x) => x[1] === 2);
      const after = f.filter((x, i) => i > 0 && f[i - 1][1] !== x[1]);
      return { V: b.cfg.V, mode: b.cfg.mode, meanMsPerFrame: Math.round(f.reduce((t, x) => t + x[2] + x[4], 0) / f.length * 10) / 10, oneP50: q(one.map((x) => x[2]), .5), twoP50: q(two.map((x) => x[2]), .5),
        twoShare: Math.round(100 * two.length / f.length), firstAfterAlternateP50: q(after.map((x) => x[2]), .5), switchP50: q(b.switches, .5), switchMax: b.switches.length ? Math.round(Math.max(...b.switches)) : null,
        pose1AvailPct: one.length ? Math.round(100 * one.filter((x) => x[3] > 0).length / one.length) : null, longTasksOver100: b.longTasks.filter((l) => l[1] > 100).length, model1LoadMs: b.model1LoadMs ? Math.round(b.model1LoadMs) : null }; })() : {}),
    chromePssMB: chromePssKbMax ? Math.round(chromePssKbMax / 1024) : null }));
}
