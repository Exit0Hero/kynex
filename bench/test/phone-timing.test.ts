import assert from "node:assert/strict";
import { test } from "node:test";
import { phoneTiming, type DiagRunJson } from "../src/diag.ts";

const run: DiagRunJson = {
  engine: "experimental", ua: "", events: [], videoSize: null,
  videoFrames: [[100,80,10],[200,180,11],[950,900,27]],
  frames: Array.from({ length: 4 }, (_, i) => ({
    start: 100 + i * 300, drawn: 200 + i * 300, inferMs: i === 3 ? 0 : 80,
    captureSource: i === 1 ? "receiveTime" : "captureTime", capture: 90 + i * 300,
    pose: i < 2, overlayPainted: i === 0, onFrameMs: 6,
  })),
};

test("presentation sequence, inference, tracking and paint have separate denominators", () => {
  const m = phoneTiming(run)!;
  assert.equal(m.videoPresentedFps, 20);
  assert.equal(m.modelCompletionsFps, 3);
  assert.equal(m.acceptedPoseFps, 2);
  assert.equal(m.skeletonPaintFps, 1);
  assert.deepEqual(m.paintedCaptureToCallbackEndMs, {n:1, median:110, p95:110});
  assert.equal(m.captureToCallbackEndMs?.n, 2);
  assert.equal(m.onFrameMs?.n, 3);
});

test("missing paint evidence, receive-time proxies and invalid clocks give no visible latency", () => {
  const legacy = phoneTiming({...run, frames:run.frames.map(({overlayPainted, ...f}) => f)})!;
  assert.equal(legacy.skeletonPaintFps, null);
  assert.equal(legacy.paintedCaptureToCallbackEndMs, null);
  const missing = phoneTiming({...run, frames:run.frames.map(f => ({...f,capture:f.start+1}))})!;
  assert.equal(missing.paintedCaptureToCallbackEndMs, null);
  assert.equal(phoneTiming({...run, frames:[]}), null);
});
