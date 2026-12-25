/** P0-1 (19 Dec 2026): the production web server answers 404 for a missing asset in every asset folder, never index.html. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import express from "express";
import { config } from "../src/config.ts";
import { attachWebApp } from "../src/web.ts";

test("built web app: missing files under /models, /tfjs, /regional, /mediapipe are 404; app routes get index.html", async () => {
  const root = mkdtempSync(join(tmpdir(), "kynex-web-"));
  mkdirSync(join(root, "dist", "models", "secondary"), { recursive: true });
  writeFileSync(join(root, "dist", "index.html"), "<!doctype html><div id=root></div>");
  writeFileSync(join(root, "dist", "models", "secondary", "movenet-thunder.json"), '{"modelTopology":{}}');
  const saved = { webRoot: config.webRoot, env: process.env.KYNEX_SERVE_BUILT_WEB };
  (config as { webRoot: string }).webRoot = root;
  process.env.KYNEX_SERVE_BUILT_WEB = "1";
  const app = express();
  try { await attachWebApp(app); } finally {
    (config as { webRoot: string }).webRoot = saved.webRoot;
    if (saved.env === undefined) delete process.env.KYNEX_SERVE_BUILT_WEB; else process.env.KYNEX_SERVE_BUILT_WEB = saved.env;
  }
  const server = app.listen(0);
  try {
    const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    for (const p of ["/models/secondary/movenet-lightning.json", "/tfjs/wasm/tfjs-backend-wasm.wasm", "/regional/regional.worker.js", "/models/regional/hand_landmarker.task", "/mediapipe/wasm/x.wasm"]) {
      const r = await fetch(base + p);
      assert.equal(r.status, 404, p);
      assert.doesNotMatch(await r.text(), /id=root/, `${p} must not be index.html`);
    }
    const ok = await fetch(`${base}/models/secondary/movenet-thunder.json`);
    assert.equal(ok.status, 200);
    assert.match(ok.headers.get("content-type")!, /json/);
    const route = await fetch(`${base}/lab`);
    assert.equal(route.status, 200);
    assert.match(await route.text(), /id=root/);
  } finally { server.close(); }
});
