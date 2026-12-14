// Saves every camera diagnostics run (window.__kynexDiag) from the Kynex tabs, one file per run, labelled by page
// (lab / session), start time and run number; plus phone memory and battery temperature every 30 s. Read-only on the app.
import { writeFileSync, appendFileSync, mkdirSync } from "node:fs";
import { execSync } from "node:child_process";
const OUT = process.argv[2]; mkdirSync(OUT, { recursive: true });
const seen = new Map(); const t0 = Date.now(); const stamp = () => new Date().toISOString();
const evalIn = (id, expr) => new Promise((res) => {
  const ws = new WebSocket(`ws://localhost:9222/devtools/page/${id}`); const to = setTimeout(() => { try { ws.close(); } catch {} res(null); }, 20000);
  ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression: expr, returnByValue: true } }));
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id === 1) { clearTimeout(to); ws.close(); res(d.result?.result?.value ?? null); } };
  ws.onerror = () => { clearTimeout(to); res(null); };
});
const PROBE = `(() => { const r = (window.__kynexDiag?.runs ?? []); return { path: location.pathname, wall: Date.now(), mem: performance.memory ? { used: performance.memory.usedJSHeapSize, total: performance.memory.totalJSHeapSize } : null, runs: r.map((x, i) => ({ i, startedAt: x.startedAt, engine: x.engine, n: x.frames.length + x.events.length + x.ticks.length })) }; })()`;
async function tick() {
  let tabs = []; try { tabs = (await (await fetch("http://127.0.0.1:9222/json")).json()).filter((t) => t.type === "page" && t.url.includes("192.168.31.75:3443")); } catch { return; }
  for (const t of tabs) {
    const p = await evalIn(t.id, PROBE); if (!p) continue;
    for (const r of p.runs) {
      const key = `${t.id}:${r.startedAt}`; if (seen.get(key) === r.n) continue;
      const full = await evalIn(t.id, `(() => { const x = window.__kynexDiag.runs[${r.i}]; return x && x.startedAt === ${r.startedAt} ? x : null; })()`); if (!full) continue;
      if (!seen.has(key)) { const kind = p.path.startsWith("/lab") ? "lab" : "session"; seen.set(key + ":name", `${kind}-${stamp().replace(/[:.]/g, "-")}-tab${t.id}-run${r.i + 1}`); appendFileSync(`${OUT}/sessions.log`, `${stamp()} NEW ${seen.get(key + ":name")} path=${p.path} engine=${r.engine}\n`); }
      seen.set(key, r.n);
      writeFileSync(`${OUT}/${seen.get(key + ":name")}.json`, JSON.stringify({ label: seen.get(key + ":name"), path: p.path, savedAt: stamp(), jsHeap: p.mem, run: full }));
    }
  }
}
function phone() {
  // re-forward: the adb DevTools forward was found dropped twice (12-13 Dec), which silently stopped capture.
  try { execSync("adb forward tcp:9222 localabstract:chrome_devtools_remote", { stdio: "ignore" }); } catch {}
  try {
    const temp = execSync("adb shell dumpsys battery", { encoding: "utf8" }).match(/temperature: (\d+)/)?.[1];
    const mem = execSync("adb shell dumpsys meminfo com.android.chrome", { encoding: "utf8" }).match(/TOTAL PSS:\s*(\d+)|TOTAL\s+(\d+)/);
    appendFileSync(`${OUT}/phone-perf.csv`, `${stamp()},${temp ? Number(temp) / 10 : ""},${mem ? (mem[1] ?? mem[2]) : ""}\n`);
  } catch {}
}
appendFileSync(`${OUT}/phone-perf.csv`, "time,battery_temp_C,chrome_total_pss_kB\n");
setInterval(() => void tick(), 10000); setInterval(phone, 30000); phone(); void tick();
console.log("collecting to", OUT);
