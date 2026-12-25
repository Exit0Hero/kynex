import { test } from "node:test";
import assert from "node:assert/strict";
import { AsyncQualitySampler } from "./quality-sampler.ts";
import { assessQuality, greyOf, QUALITY_H, QUALITY_W } from "./image-quality.ts";

const video = { videoWidth: 960 } as unknown as HTMLVideoElement;
const pixels = () => { const p = new Uint8ClampedArray(QUALITY_W * QUALITY_H * 4); for (let i = 0; i < p.length; i++) p[i] = (i * 37) % 256; return p; };
function deps() {
  const calls = { shrink: 0, closed: 0 }; let resolve: (() => void) | null = null;
  return { calls, release: () => resolve?.(), d: {
    shrink: () => { calls.shrink++; return new Promise<{ close(): void } & CanvasImageSource>((ok) => { resolve = () => ok({ close: () => { calls.closed++; } } as never); }); },
    read: () => pixels(),
  } };
}
const flush = () => new Promise((r) => setTimeout(r, 0));

test("QS-1 the report equals the synchronous path's report for the same pixels", async () => {
  const got: unknown[] = []; const k = deps();
  const s = new AsyncQualitySampler((q) => got.push(q), k.d);
  s.tick(2000, video); k.release(); await flush();
  assert.deepEqual(got, [assessQuality(greyOf(pixels(), QUALITY_W, QUALITY_H), QUALITY_W, QUALITY_H)]);
  assert.equal(k.calls.closed, 1, "the copy is released");
});

test("QS-1 at most once a second and never two copies pending", async () => {
  const k = deps(); const s = new AsyncQualitySampler(() => {}, k.d);
  s.tick(2000, video); s.tick(3500, video);
  assert.equal(k.calls.shrink, 1, "a copy is pending: no second one");
  k.release(); await flush();
  s.tick(2900, video); assert.equal(k.calls.shrink, 1, "within a second of the last one");
  s.tick(3100, video); assert.equal(k.calls.shrink, 2);
});

test("QS-1 errors are swallowed and nothing is reported after stop", async () => {
  const got: unknown[] = [];
  const bad = new AsyncQualitySampler((q) => got.push(q), { shrink: () => Promise.reject(new Error("no picture")), read: () => pixels() });
  bad.tick(2000, video); await flush(); bad.tick(3100, video); await flush();
  assert.equal(got.length, 0);
  const k = deps(); const s = new AsyncQualitySampler((q) => got.push(q), k.d);
  s.tick(2000, video); s.stop(); k.release(); await flush();
  assert.equal(got.length, 0); assert.equal(k.calls.closed, 1);
});
