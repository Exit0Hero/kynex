/** P0-8 (19 Dec 2026): build and served-file integrity checks for model assets (scripts/check-model-assets.mjs). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
// @ts-expect-error plain ES module script without type declarations
import { checkModelAssets, checkServedAssets, expectedWeightBytes, graphModelProblems } from "../../scripts/check-model-assets.mjs";

const manifest = [{ paths: ["m.bin"], weights: [{ name: "a", shape: [2, 3], dtype: "float32" }, { name: "b", shape: [4], dtype: "float32", quantization: { dtype: "uint8", scale: 1, min: 0 } }] }];
const model = JSON.stringify({ modelTopology: { node: [] }, weightsManifest: manifest });
const NEED = 2 * 3 * 4 + 4 * 1; // float32 6 elements + quantised uint8 4 elements = 28 bytes
const TASK = new Uint8Array([0, 0, 0x50, 0x4b, 3, 4, 0, 0]), WASM = new Uint8Array([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0]);
const HTML = '<!doctype html><html lang="en"><head></head><body><div id="root"></div></body></html>';

test("weight bytes from the manifest: plain and quantised specs", () => {
  assert.equal(expectedWeightBytes(manifest), NEED);
});

test("graph model: valid; HTML saved in its place; missing shard; truncated shard", () => {
  assert.deepEqual(graphModelProblems("m.json", model, () => NEED), []);
  assert.match(graphModelProblems("m.json", HTML, () => NEED)[0], /not valid JSON \(an HTML page was served\/saved instead of the model\)/);
  assert.match(graphModelProblems("m.json", model, () => null)[0], /weight shard m\.bin is missing/);
  assert.match(graphModelProblems("m.json", model, () => NEED - 1)[0], /hold 27 bytes, the manifest needs 28/);
});

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "kynex-assets-"));
  for (const d of ["models/secondary", "mediapipe/wasm", "tfjs/wasm"]) mkdirSync(join(root, d), { recursive: true });
  writeFileSync(join(root, "models/secondary/m.json"), model);
  writeFileSync(join(root, "models/secondary/m.bin"), new Uint8Array(NEED));
  writeFileSync(join(root, "models/pose.task"), TASK);
  writeFileSync(join(root, "mediapipe/wasm/v.wasm"), WASM);
  return root;
}

test("folder check: everything valid; then a broken .task, a wrong .wasm and a required file that is missing", () => {
  const root = fixture();
  const ok = checkModelAssets(root, ["models/pose.task"]);
  assert.deepEqual(ok.problems, []);
  assert.equal(ok.checked.length, 3);
  writeFileSync(join(root, "models/pose.task"), HTML);
  writeFileSync(join(root, "tfjs/wasm/t.wasm"), HTML);
  const bad = checkModelAssets(root, ["models/pose_landmarker_full.task"]);
  assert.deepEqual(bad.problems.sort(), [
    "models/pose.task: not a MediaPipe .task bundle (bad signature)",
    "models/pose_landmarker_full.task: required but missing",
    "tfjs/wasm/t.wasm: not WebAssembly (bad signature)",
  ]);
});

test("served check: the exact field failure (index.html for movenet-lightning.json) fails; real files pass", async () => {
  const files: Record<string, [string, Uint8Array | string]> = {
    "/models/secondary/movenet-thunder.json": ["application/json", model.replace("m.bin", "movenet-thunder.bin")],
    "/models/secondary/movenet-thunder.bin": ["application/octet-stream", new Uint8Array(NEED)],
    "/models/pose.task": ["application/octet-stream", TASK],
  };
  const srv = createServer((req, res) => {
    const f = files[req.url ?? ""];
    if (f) { res.writeHead(200, { "content-type": f[0] }); res.end(f[1]); return; }
    res.writeHead(200, { "content-type": "text/html" }); res.end(HTML); // the old SPA fallback
  }).listen(0);
  try {
    const base = `http://127.0.0.1:${(srv.address() as { port: number }).port}`;
    const { problems, results } = await checkServedAssets(base, ["/models/secondary/movenet-lightning.json", "/models/secondary/movenet-thunder.json", "/models/pose.task"]);
    assert.deepEqual(problems, ["/models/secondary/movenet-lightning.json: served an HTML page instead of the file"]);
    assert.deepEqual(results.map((r: { ok: boolean }) => r.ok), [false, true, true]);
  } finally { srv.close(); }
});
