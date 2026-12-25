// DEVELOPMENT DIAGNOSTIC ONLY: runs one bench configuration on the USB-connected phone (Chrome DevTools over adb forward
// tcp:9222) and saves window.__bench plus battery temperature before/after. Usage:
//   node drive.mjs <outDir> <label> "<query>"     e.g.  node drive.mjs D:/out cam30-720 "mode=cam&w=1280&h=720&fps=30&dur=60"
import { writeFileSync } from "node:fs"; import { execSync } from "node:child_process";
const [out, label, query] = process.argv.slice(2);
const temp = () => { try { return +execSync("adb shell dumpsys battery").toString().match(/temperature: (\d+)/)[1] / 10; } catch { return null; } };
const tabs = await (await fetch("http://127.0.0.1:9222/json")).json();
const tab = tabs.find((t) => t.type === "page" && /:3444\//.test(t.url)) ?? tabs.find((t) => t.type === "page" && /192\.168/.test(t.url));
const ws = new WebSocket(tab.webSocketDebuggerUrl.replace("localhost", "127.0.0.1"));
let n = 0; const pend = new Map();
const call = (method, params = {}) => new Promise((res) => { const id = ++n; pend.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
ws.onmessage = (e) => { const d = JSON.parse(e.data); pend.get(d.id)?.(d); pend.delete(d.id); };
await new Promise((r) => (ws.onopen = r));
const ev = async (expr) => (await call("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
const tBefore = temp();
await call("Page.navigate", { url: query.startsWith("/") ? `https://192.168.31.75:3444${query}` : `https://192.168.31.75:3444/bench.html?${query}` });
await new Promise((r) => setTimeout(r, 3000));
let st;
const pss = () => { try { return execSync("adb shell dumpsys meminfo").toString().split("\n").filter((l) => /K: com\.android\.chrome/.test(l)).reduce((t, l) => t + +l.trim().split("K:")[0].replace(/,/g, ""), 0); } catch { return null; } };
const mem = [];
for (let i = 0; i < 1800; i++) { st = await ev("window.__bench?.state"); if (st === "done" || st === "error") break; if (i % 10 === 5 && st === "running") mem.push(pss()); await new Promise((r) => setTimeout(r, 1000)); }
const b = await ev("JSON.stringify(window.__bench)");
const tAfter = temp();
writeFileSync(`${out}/${label}.json`, JSON.stringify({ label, query, tempBefore: tBefore, tempAfter: tAfter, chromePssKbMax: mem.length ? Math.max(...mem.filter(Number.isFinite)) : null, bench: JSON.parse(b ?? "null") }));
console.log(label, st, "temp", tBefore, "->", tAfter);
process.exit(0);
