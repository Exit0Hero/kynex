// node cam_fps.mjs <targetId> [seconds]: camera only (no model, no worker) - frame rate the phone camera delivers now
const [id, secs = "8"] = process.argv.slice(2);
const expr = `(async () => {
  const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", aspectRatio: { ideal: 4/3 }, width: { ideal: 1280 }, height: { ideal: 960 }, frameRate: { ideal: 30 } }, audio: false });
  const tr = s.getVideoTracks()[0]; const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.srcObject = s; await v.play();
  await new Promise(r => setTimeout(r, 1500));
  const caps = []; const end = performance.now() + ${Number(secs)} * 1000;
  await new Promise(res => { const f = (n, m) => { caps.push(m.captureTime ?? m.receiveTime ?? n); if (performance.now() < end) v.requestVideoFrameCallback(f); else res(); }; v.requestVideoFrameCallback(f); });
  const st = tr.getSettings(), cp = tr.getCapabilities ? tr.getCapabilities() : {}; tr.stop();
  const g = caps.slice(1).map((c, i) => c - caps[i]).sort((a, b) => a - b);
  return { fps: +(caps.length / ${Number(secs)}).toFixed(1), gapMed: +g[g.length >> 1].toFixed(1), gapP95: +g[Math.floor(g.length * .95)].toFixed(1), settingsFps: st.frameRate, size: [st.width, st.height], capsFps: cp.frameRate };
})()`;
const ws = new WebSocket(`ws://localhost:9222/devtools/page/${id}`);
ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression: expr, awaitPromise: true, returnByValue: true, userGesture: true } }));
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id === 1) { console.log(JSON.stringify(d.result?.result?.value ?? d.result?.exceptionDetails?.exception?.description ?? d)); ws.close(); } };
