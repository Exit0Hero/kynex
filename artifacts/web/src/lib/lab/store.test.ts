import { test } from "node:test";
import assert from "node:assert/strict";
import { decodeFrames, encodeFrames } from "./store.ts";
import type { LabFrame } from "./session.ts";

test("recording codec: lossless round trip and much smaller than JSON (synthetic frames compress better than real ones)", async () => {
  // 1500 frames ~ 100 s at 15 fps, with v2 extended data (numbers like the live Lab produces).
  const frames: LabFrame[] = Array.from({ length: 1500 }, (_, i) => ({
    t: i * 66, img: Array.from({ length: 33 }, (_, j) => [Math.round((0.3 + 0.01 * j + 0.001 * (i % 50)) * 1e4) / 1e4, Math.round((0.2 + 0.02 * j) * 1e4) / 1e4, 0.99]),
    wld: Array.from({ length: 33 }, (_, j) => [0.01 * j, -0.02 * j, 0.003 * (i % 7)]), suspect: [], view: "front", viewConfidence: 0.8, available: true,
    p: { "left knee flexion": 30 + (i % 40), "right knee flexion": 31 + (i % 40), "left hand opening (fingertips to wrist, palm lengths)": 1.2 }, why: [],
    x: { m: "extended", pts: Array.from({ length: 70 * 6 }, (_, k) => (k % 6 === 0 ? k / 6 : Math.round(((k * 37) % 1000) / 1e3 * 1e4) / 1e4)), w: [], c: [70, 27, 17, 37], h: [{ s: "left", m: "pose-wrist", a: true }], f: true },
  }));
  const json = JSON.stringify(frames).length;
  const t0 = performance.now();
  const { blob, storage } = await encodeFrames(frames);
  const encMs = performance.now() - t0;
  assert.equal(storage, "gzip-json");
  const back = await decodeFrames(blob, storage);
  assert.equal(JSON.stringify(back), JSON.stringify(frames), "lossless");
  assert.ok(blob.size < json / 3, `compressed ${blob.size} vs JSON ${json}`);
  console.log(`codec: ${frames.length} frames, JSON ${(json / 1048576).toFixed(1)} MB -> gzip ${(blob.size / 1048576).toFixed(1)} MB in ${encMs.toFixed(0)} ms (Node)`);
});
