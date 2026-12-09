import { test } from "node:test";
import assert from "node:assert/strict";
import { CameraRecorder } from "./videos.ts";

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
  assert.equal(await (await a)?.text(), "sample");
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
  assert.equal(await (await r.stop())?.text(), "new");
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
  assert.equal(await (await r.stop())?.text(), "next");
});
test("missing browser stop event cannot block completion indefinitely", async () => {
  const r = setup(); FakeRecorder.silent = true; r.start(stream);
  assert.equal(await r.stop(), null); assert.equal(r.recording, false);
});
