import { test } from "node:test";
import assert from "node:assert/strict";
import { CameraRecorder, outlineAt, playbackSegments, type RecordedVideo } from "./videos.ts";

/** Text of a one-segment recording (stop() returns segments since V1; these tests predate that and record one). */
const text = async (v: RecordedVideo | null) => (v ? (assert.equal(v.segments.length, 1), await v.segments[0]!.blob.text()) : undefined);

class FakeRecorder {
  static latest: FakeRecorder;
  static failStart = false;
  static failStop = false;
  static silent = false;
  static isTypeSupported() { return true; }
  state = "inactive";
  mimeType = "video/webm";
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor() { FakeRecorder.latest = this; }
  start() {
    if (FakeRecorder.failStart) throw Error("start failed");
    this.state = "recording";
  }
  stop() {
    if (FakeRecorder.failStop) throw Error("stop failed");
    this.state = "inactive";
    if (!FakeRecorder.silent) queueMicrotask(() => this.onstop?.());
  }
  chunk(data: Blob) { this.ondataavailable?.({ data }); }
}
const stream = { active: true } as MediaStream;
function setup() {
  Object.defineProperty(globalThis, "MediaRecorder", { configurable: true, writable: true, value: FakeRecorder });
  FakeRecorder.failStart = FakeRecorder.failStop = FakeRecorder.silent = false;
  return new CameraRecorder();
}
test("normal stop keeps video and outline, concurrent stops share result", async () => {
  const r = setup(); r.start(stream);
  r.mark([{ x: .2, y: .4 }]);
  FakeRecorder.latest.chunk(new Blob(["sample"]));
  const a = r.stop(); assert.equal(r.stop(), a);
  assert.equal(await text(await a), "sample");
  assert.equal(r.outline.length, 1); assert.equal(r.recording, false);
});
test("abandoned recorder frees chunks and ignores stale callback", async () => {
  const r = setup(); r.start(stream);
  const old = FakeRecorder.latest;
  const callback = old.ondataavailable!;
  old.chunk(new Blob(["discarded"])); r.discard();
  assert.equal(old.state, "inactive");
  r.start(stream); callback({ data: new Blob(["stale"]) });
  FakeRecorder.latest.chunk(new Blob(["new"]));
  assert.equal(await text(await r.stop()), "new");
});
test("oversized recording is discarded without pretending it is complete", async () => {
  const r = setup(); r.start(stream);
  FakeRecorder.latest.chunk({ size: 129 * 1024 * 1024 } as Blob);
  assert.equal(r.recording, false); assert.equal(await r.stop(), null);
});
test("recorder start and stop errors do not throw or hang", async () => {
  const r = setup(); FakeRecorder.failStart = true; r.start(stream);
  assert.equal(r.recording, false); FakeRecorder.failStart = false;
  r.start(stream); FakeRecorder.failStop = true;
  assert.equal(await r.stop(), null); assert.equal(r.recording, false);
});
test("discard settles an outstanding stop, and restart works", async () => {
  const r = setup(); FakeRecorder.silent = true; r.start(stream);
  const pending = r.stop(); r.discard(); assert.equal(await pending, null);
  FakeRecorder.silent = false; r.start(stream);
  FakeRecorder.latest.chunk(new Blob(["next"]));
  assert.equal(await text(await r.stop()), "next");
});
test("missing browser stop event cannot block completion indefinitely", async () => {
  const r = setup(); FakeRecorder.silent = true; r.start(stream);
  assert.equal(await r.stop(), null); assert.equal(r.recording, false);
});

// V1-V5 (docs/camera-evidence/2026-12-20_recording-across-reconnect-criteria.md).
/** The browser ends a recorder whose stream's tracks stopped: last data, then inactive (no onstop handler is set yet). */
function streamEnded(rec: FakeRecorder, last: string) { rec.chunk(new Blob([last])); rec.state = "inactive"; }
const stream2 = { active: true } as MediaStream;

test("V1: the camera dropped and was not restarted: what was recorded is kept (was discarded)", async () => {
  const r = setup(); r.start(stream);
  FakeRecorder.latest.chunk(new Blob(["before-"]));
  streamEnded(FakeRecorder.latest, "drop");
  const v = await r.stop();
  assert.ok(v, "the video before the drop must not be lost");
  assert.equal(await v.segments.map((s) => s.blob).reduce(async (a, b) => (await a) + (await b.text()), Promise.resolve("")), "before-drop");
});
test("V1: a camera restart keeps both segments in order with their start times", async () => {
  const r = setup(); r.start(stream);
  const first = FakeRecorder.latest;
  first.chunk(new Blob(["A"]));
  r.mark([{ x: .1, y: .1 }]);
  streamEnded(first, "a");
  await new Promise((res) => setTimeout(res, 15));
  r.resume(stream2);
  assert.notEqual(FakeRecorder.latest, first, "a new recorder on the new stream");
  assert.equal(r.recording, true);
  FakeRecorder.latest.chunk(new Blob(["B"]));
  const v = await r.stop();
  assert.equal(v?.segments.length, 2);
  assert.equal(await v!.segments[0]!.blob.text(), "Aa");
  assert.equal(await v!.segments[1]!.blob.text(), "B");
  assert.ok(v!.segments[1]!.startMs >= 10 && v!.segments[0]!.startMs <= v!.segments[1]!.startMs);
  assert.equal(r.outline.length, 1, "the outline survives the restart");
});
test("V5: resume detaches the old recorder; same stream, before start, after stop: no-op", async () => {
  const r = setup();
  r.resume(stream2); assert.equal(r.recording, false, "nothing before start");
  r.start(stream);
  const first = FakeRecorder.latest;
  r.resume(stream); assert.equal(FakeRecorder.latest, first, "same stream: nothing changes");
  r.resume(stream2);
  assert.equal(first.ondataavailable, null); assert.equal(first.state, "inactive");
  first.chunk(new Blob(["late"])); // a late callback of the old recorder changes nothing
  await r.stop();
  const after = FakeRecorder.latest;
  r.resume(stream); assert.equal(FakeRecorder.latest, after, "nothing after stop");
});
test("V4: the size limit counts every segment together", async () => {
  const r = setup(); r.start(stream);
  FakeRecorder.latest.chunk({ size: 100 * 1024 * 1024 } as Blob);
  r.resume(stream2);
  FakeRecorder.latest.chunk({ size: 40 * 1024 * 1024 } as Blob);
  assert.equal(r.recording, false); assert.equal(await r.stop(), null);
});
test("V5: discard releases every segment", async () => {
  const r = setup(); r.start(stream);
  FakeRecorder.latest.chunk(new Blob(["A"]));
  r.resume(stream2); r.discard();
  assert.equal(await r.stop(), null);
});
test("V2: playback pieces and outline lookup", () => {
  const a = new Blob(["a"]), b = new Blob(["b"]);
  assert.deepEqual(playbackSegments({ blob: a }), [{ blob: a, startMs: 0 }]);
  const segs = [{ blob: a, startMs: 0 }, { blob: b, startMs: 5000 }];
  assert.equal(playbackSegments({ blob: a, segments: segs }), segs);
  const o = [[0, 1], [4000, 2], [5200, 3]];
  assert.deepEqual(outlineAt(o, 5000 + 300), [5200, 3]);
  assert.deepEqual(outlineAt(o, 4500), [4000, 2]);
  assert.deepEqual(outlineAt(o, -5), [0, 1]);
  assert.equal(outlineAt([], 10), undefined);
});
