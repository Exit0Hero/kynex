/** P0 (19 Dec 2026): model files that are missing, or answered with the app's web page, give a clear reason. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { diagnoseModelAsset, hasMagic, installHint, judgeResponse, loadWithDiagnosis } from "./model-assets.ts";

const INDEX_HTML = '<!doctype html><html lang="en">  <head><meta charset="UTF-8" /></head><body><div id="root"></div></body></html>';
const MOVENET = "/models/secondary/movenet-lightning.json";
const graph = (paths = ["movenet-lightning.bin"]) => JSON.stringify({ format: "graph-model", modelTopology: { node: [] }, weightsManifest: [{ paths, weights: [] }] });
const enc = new TextEncoder();

/** A fake server: path -> [status, content type, body]. Anything else is the SPA fallback (the bug) unless strict. */
function server(files: Record<string, [number, string, string | Uint8Array]>, spaFallback = true) {
  const calls: string[] = [];
  const f = async (url: string) => {
    calls.push(url);
    const hit = files[url] ?? (spaFallback ? [200, "text/html", INDEX_HTML] : [404, "text/plain", "Not Found"]);
    const body = typeof hit[2] === "string" ? enc.encode(hit[2]) : hit[2];
    return new Response(body as unknown as BodyInit, { status: hit[0], headers: { "content-type": hit[1] } });
  };
  return { f, calls };
}

test("exact field failure: index.html served for the MoveNet model JSON is named as 'not installed' with the command", async () => {
  const { f } = server({});
  const why = await diagnoseModelAsset(MOVENET, "tfjs-graph", f);
  assert.match(why!, /movenet-lightning\.json returned a web page \(text\/html\) instead of the model file/);
  assert.match(why!, /pnpm --filter @kynex\/web secondary-assets/);
});

test("loadWithDiagnosis replaces TF.js's parse error with the diagnosis and keeps the original as the cause", async () => {
  const { f } = server({});
  const parse = new Error(`Failed to parse model JSON of response from ${MOVENET}. Please make sure the server is serving valid JSON for this request.`);
  await assert.rejects(loadWithDiagnosis(MOVENET, "tfjs-graph", async () => { throw parse; }, f), (e: Error) => /not installed/.test(e.message) && e.cause === parse);
});

test("a 404 (production server, or the fixed development server) names the file and the install command", async () => {
  const { f } = server({}, false);
  assert.match((await diagnoseModelAsset(MOVENET, "tfjs-graph", f))!, /not on the server \(HTTP 404\)\. Install it with: pnpm --filter @kynex\/web secondary-assets/);
});

test("valid model JSON whose weight shard is missing is reported against the shard", async () => {
  const { f } = server({ [MOVENET]: [200, "application/json", graph()] }, false);
  assert.match((await diagnoseModelAsset(MOVENET, "tfjs-graph", f))!, /\/models\/secondary\/movenet-lightning\.bin \(weights of .*movenet-lightning\.json\) is not on the server/);
});

test("valid model JSON with its shard present: no diagnosis (the original error stands)", async () => {
  const { f, calls } = server({ [MOVENET]: [200, "application/json", graph()], "/models/secondary/movenet-lightning.bin": [200, "application/octet-stream", new Uint8Array(64)] }, false);
  assert.equal(await diagnoseModelAsset(MOVENET, "tfjs-graph", f), null);
  assert.deepEqual(calls, [MOVENET, "/models/secondary/movenet-lightning.bin"]);
  const orig = new Error("WebGL lost");
  await assert.rejects(loadWithDiagnosis(MOVENET, "tfjs-graph", async () => { throw orig; }, f), (e) => e === orig);
});

test("a successful load makes no extra request", async () => {
  const { f, calls } = server({});
  assert.equal(await loadWithDiagnosis(MOVENET, "tfjs-graph", async () => 42, f), 42);
  assert.equal(calls.length, 0);
});

test("truncated JSON, JSON that is not a model, bad .task and .wasm signatures", () => {
  assert.match((judgeResponse(MOVENET, "tfjs-graph", 200, "application/json", '{"modelTop', new Uint8Array()) as { reason: string }).reason, /not valid JSON/);
  assert.match((judgeResponse(MOVENET, "tfjs-graph", 200, "application/json", '{"a":1}', new Uint8Array()) as { reason: string }).reason, /not a TensorFlow\.js graph model/);
  assert.equal(hasMagic("task", new Uint8Array([0, 0, 0x50, 0x4b, 3, 4])), true, "MediaPipe .task: ZIP after a 2-byte prefix");
  assert.equal(hasMagic("task", new Uint8Array([0x50, 0x4b, 3, 4])), true);
  assert.equal(hasMagic("task", enc.encode("<!doc")), false);
  assert.equal(hasMagic("wasm", new Uint8Array([0, 0x61, 0x73, 0x6d])), true);
  assert.match((judgeResponse("/tfjs/wasm/tfjs-backend-wasm.wasm", "wasm", 200, "application/wasm", "", enc.encode("nope")) as { reason: string }).reason, /not a valid WebAssembly/);
});

test("install hints for each family", () => {
  assert.match(installHint("/models/regional/hand_landmarker.task"), /--regional/);
  assert.match(installHint("/models/pose_landmarker_full.task"), /pose-assets/);
  assert.match(installHint("/tfjs/wasm/tfjs-backend-wasm.wasm"), /secondary-assets/);
});

test("a network failure is reported as unreachable, not as a missing file", async () => {
  const why = await diagnoseModelAsset(MOVENET, "tfjs-graph", async () => { throw new TypeError("Failed to fetch"); });
  assert.match(why!, /could not be reached \(Failed to fetch\)/);
});
