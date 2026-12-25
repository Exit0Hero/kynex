/** P0-1 (19 Dec 2026): in development, a missing model or runtime file is a 404, never the app's index.html. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "vite";
import { assetFileFor, isMissingAsset, missingAssetsAre404 } from "../../asset-guard.ts";

const pub = mkdtempSync(join(tmpdir(), "kynex-public-"));
mkdirSync(join(pub, "models", "secondary"), { recursive: true });
writeFileSync(join(pub, "models", "secondary", "movenet-thunder.json"), '{"modelTopology":{},"weightsManifest":[]}');

test("asset folders map to files; app routes do not", () => {
  assert.equal(assetFileFor(pub, "/models/secondary/movenet-lightning.json"), join(pub, "models/secondary/movenet-lightning.json"));
  assert.equal(assetFileFor(pub, "/tfjs/wasm/tfjs-backend-wasm.wasm?v=1"), join(pub, "tfjs/wasm/tfjs-backend-wasm.wasm"));
  for (const route of ["/", "/lab", "/learn/squat/try", "/modelsx/a.json", "/api/me"]) assert.equal(assetFileFor(pub, route), null, route);
});

test("missing vs present; path traversal never escapes the public folder", () => {
  assert.equal(isMissingAsset(pub, "/models/secondary/movenet-lightning.json"), true);
  assert.equal(isMissingAsset(pub, "/models/secondary/movenet-thunder.json"), false);
  assert.equal(isMissingAsset(pub, "/models/secondary"), true, "a folder is not a file");
  assert.equal(isMissingAsset(pub, "/models/%2e%2e/%2e%2e/etc/passwd"), true);
  assert.equal(isMissingAsset(pub, "/lab"), false, "app routes are left to the SPA fallback");
});

test("Vite development server (appType spa): missing MoveNet JSON is 404 text/plain; present file and app routes unchanged", async () => {
  const root = mkdtempSync(join(tmpdir(), "kynex-root-"));
  writeFileSync(join(root, "index.html"), "<!doctype html><html><body><div id=root></div></body></html>");
  const server = await createServer({ root, publicDir: pub, logLevel: "silent", configFile: false, appType: "spa", server: { port: 0, host: "127.0.0.1" }, plugins: [missingAssetsAre404(pub)] });
  await server.listen();
  try {
    const base = `http://127.0.0.1:${(server.httpServer!.address() as { port: number }).port}`;
    const miss = await fetch(`${base}/models/secondary/movenet-lightning.json`);
    assert.equal(miss.status, 404, "was 200 text/html (index.html) before the fix");
    assert.match(miss.headers.get("content-type")!, /text\/plain/);
    const present = await fetch(`${base}/models/secondary/movenet-thunder.json`);
    assert.equal(present.status, 200);
    assert.deepEqual(Object.keys(await present.json()), ["modelTopology", "weightsManifest"]);
    for (const p of ["/tfjs/wasm/tfjs-backend-wasm.wasm", "/regional/regional.worker.js", "/models/regional/hand_landmarker.task"]) assert.equal((await fetch(base + p)).status, 404, p);
    const route = await fetch(`${base}/lab`);
    assert.equal(route.status, 200);
    assert.match(await route.text(), /<div id=root>/, "app routes still get index.html");
  } finally { await server.close(); }
});
