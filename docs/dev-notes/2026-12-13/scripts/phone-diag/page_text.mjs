const [id] = process.argv.slice(2);
const ws = new WebSocket(`ws://localhost:9222/devtools/page/${id}`);
ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression: "document.querySelector('main')?.innerText ?? document.body.innerText", returnByValue: true } }));
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id === 1) { console.log(d.result?.result?.value); ws.close(); } };
