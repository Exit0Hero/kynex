import assert from "node:assert/strict";
import { test } from "node:test";
import { CervicalRun, faceEvery } from "./cervical-run.ts";

test("the face model takes about a tenth of the time, and never so little that a movement is missed", () => {
  assert.equal(faceEvery(2, 33), 2);
  assert.equal(faceEvery(8, 33), 3);
  assert.equal(faceEvery(25, 45), 4);
  assert.equal(faceEvery(12, 72), 2, "slow pictures: still five looks a second");
  assert.equal(faceEvery(Number.NaN, 33), 3);
});
test("a face model that fails to load, or breaks, never disturbs the test and stores nothing invented", async () => {
  const missing = new CervicalRun(() => Promise.reject(new Error("no file")));
  await new Promise((r) => setTimeout(r));
  for (let i = 0; i < 100; i++) missing.frame(null, {} as HTMLVideoElement, i * 33);
  assert.equal(missing.data(), null);
  let closed = 0;
  const breaks = new CervicalRun(() => Promise.resolve({ detectForVideo: () => { throw new Error("lost"); }, close: () => closed++ } as never));
  await new Promise((r) => setTimeout(r));
  breaks.frame(null, {} as HTMLVideoElement, 0);
  breaks.frame(null, {} as HTMLVideoElement, 33);
  assert.equal(closed, 1);
  assert.equal(breaks.data(), null);
});
