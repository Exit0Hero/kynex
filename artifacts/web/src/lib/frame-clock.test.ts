import assert from "node:assert/strict";
import { test } from "node:test";
import { FrameClock, MIN_STEP_MS } from "./frame-clock.ts";

test("switch off: the inference-start clock, exactly as before", () => {
  const c = new FrameClock(false);
  assert.deepEqual([100, 133, 166].map((t) => c.stamp({ captureTime: t - 40 }, t).t), [100, 133, 166]);
  assert.equal(c.stamp(null, 200).source, "inferenceStart");
});

test("captureTime used when present and plausible; latency removed", () => {
  const c = new FrameClock(true);
  const s = c.stamp({ captureTime: 960, receiveTime: 980, expectedDisplayTime: 1020 }, 1000);
  assert.equal(s.t, 960);
  assert.equal(s.source, "captureTime");
  assert.equal(s.capture, 960);
  assert.equal(s.presentation, 1020);
  assert.equal(s.inferenceStart, 1000);
});

test("jittered processing does not leak into frame times (regular capture, irregular inference)", () => {
  const c = new FrameClock(true);
  const delays = [20, 45, 25, 60, 22, 38, 51, 24];
  const ts = delays.map((d, i) => c.stamp({ captureTime: 1000 + 33.3 * i }, 1000 + 33.3 * i + d).t);
  ts.forEach((t, i) => assert.ok(Math.abs(t - (1000 + 33.3 * i)) < 1e-9));
});

test("no capture times on this browser: falls back to receiveTime, then media time mapped onto the perf clock", () => {
  const r = new FrameClock(true);
  assert.equal(r.stamp({ receiveTime: 990 }, 1000).source, "receiveTime");
  const m = new FrameClock(true);
  const a = m.stamp({ mediaTime: 5.0 }, 1000);
  const b = m.stamp({ mediaTime: 5.0333 }, 1050); // processed late
  assert.equal(a.source, "mediaTime");
  assert.ok(Math.abs(b.t - a.t - 33.3) < 0.01, `media spacing kept: ${b.t - a.t}`);
});

test("a session never mixes clocks: a missing capture time is estimated from the running latency", () => {
  const c = new FrameClock(true);
  c.stamp({ captureTime: 960 }, 1000);
  c.stamp({ captureTime: 993 }, 1033);
  const s = c.stamp({ receiveTime: 1050 }, 1066); // captureTime missing this frame
  assert.equal(s.source, "estimated");
  assert.ok(Math.abs(s.t - 1026) < 0.5, `estimated ${s.t}`);
});

test("implausible capture times are ignored (future, or older than 1 s)", () => {
  const c = new FrameClock(true);
  assert.equal(c.stamp({ captureTime: 5000 }, 1000).source, "inferenceStart");
  const d = new FrameClock(true);
  assert.equal(d.stamp({ captureTime: -2000 }, 1000).source, "inferenceStart");
});

test("stamps are strictly increasing even when the camera repeats or reorders times", () => {
  const c = new FrameClock(true);
  const out = [c.stamp({ captureTime: 100 }, 120).t, c.stamp({ captureTime: 100 }, 150).t, c.stamp({ captureTime: 90 }, 180).t];
  assert.ok(out[1]! >= out[0]! + MIN_STEP_MS && out[2]! >= out[1]! + MIN_STEP_MS);
});

test("no metadata at all with the switch on: inference start (nothing to correct with)", () => {
  const c = new FrameClock(true);
  assert.equal(c.stamp(null, 500).t, 500);
  assert.equal(c.stamp({}, 533).source, "inferenceStart");
});

test("first frame without camera times: the session stays on inference start (no mid-session clock switch)", () => {
  const c = new FrameClock(true);
  c.stamp(null, 1000);
  assert.equal(c.stamp({ captureTime: 1010 }, 1033).source, "inferenceStart");
});

test("worker delivery retains the source sequence when later preview frames have arrived", () => {
  for (const enabled of [false, true]) {
    const clock = new FrameClock(enabled);
    const meta = { presentedFrames: 42, expectedDisplayTime: 101, captureTime: 90 };
    const submitted = clock.stamp(meta, 100);
    meta.presentedFrames += 3;
    assert.equal(clock.stamp(meta, 190).presentedFrames, 45);
    assert.equal(submitted.presentedFrames, 42);
    assert.equal(submitted.presentation, 101);
    assert.equal(clock.stamp({ presentedFrames: NaN }, 220).presentedFrames, undefined);
  }
});
