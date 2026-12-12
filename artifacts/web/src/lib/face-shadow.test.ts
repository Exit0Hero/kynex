/** Neck face shadow, criteria NS1-NS7 (docs/camera-evidence/2026-12-12_neck-face-shadow-criteria.md). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { FACE_SHADOW_INTERVAL_MS, FaceShadow, faceShadowWanted, headAngles } from "./face-shadow.ts";

function rig(opts: { failLoad?: boolean } = {}) {
  const posted: { type: string; id?: number }[] = [];
  let cb: (m: never) => void = () => {};
  let terminated = 0;
  const rec: [string, unknown][] = [];
  const fakeImg = () => ({ close() {} }) as unknown as ImageBitmap;
  const sh = new FaceShadow({
    base: "x",
    transport: () => ({ post: (m) => posted.push(m as never), onMessage: (c) => { cb = c as never; }, onFailure: () => {}, terminate: () => { terminated++; } }),
    grab: async () => fakeImg(),
    record: (k, v) => rec.push([k, v]),
  });
  const send = (m: unknown) => cb(m as never);
  if (!opts.failLoad) send({ type: "loaded", kind: "mp-face", ms: 10 });
  return { sh, posted, send, rec, terminated: () => terminated };
}
const flush = () => new Promise((r) => setTimeout(r, 0));
const rotZ = (deg: number) => { const a = (deg * Math.PI) / 180; return [Math.cos(a), Math.sin(a), 0, 0, -Math.sin(a), Math.cos(a), 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; };
const rotY = (deg: number) => { const a = (deg * Math.PI) / 180; return [Math.cos(a), 0, -Math.sin(a), 0, 0, 1, 0, 0, Math.sin(a), 0, Math.cos(a), 0, 0, 0, 0, 1]; };

test("NS1: neck exercises on the experimental engine only", () => {
  assert.equal(faceShadowWanted("neck-side-bend", true), true);
  assert.equal(faceShadowWanted("chin-tuck", true), true);
  assert.equal(faceShadowWanted("neck-side-bend", false), false);
  assert.equal(faceShadowWanted("squat", true), false);
});

test("NS4: known rotations give known angles", () => {
  assert.deepEqual(headAngles(rotZ(20)), { yaw: 0, pitch: 0, roll: 20 });
  assert.equal(headAngles(rotY(30))!.yaw, 30);
  assert.equal(headAngles([1, 2]), null);
});

test("NS3: one in flight, at most one per interval", async () => {
  const { sh, posted, send } = rig();
  sh.tick(0, true); await flush();
  sh.tick(FACE_SHADOW_INTERVAL_MS + 1, true); await flush(); // still in flight: dropped
  assert.equal(posted.filter((m) => m.type === "infer").length, 1);
  send({ type: "result", id: 1, kind: "mp-face", inferMs: 30, perImage: [{ face: null }] });
  sh.tick(FACE_SHADOW_INTERVAL_MS + 50, true); await flush(); // too soon after the last send
  sh.tick(2 * FACE_SHADOW_INTERVAL_MS + 1, true); await flush();
  assert.equal(posted.filter((m) => m.type === "infer").length, 2);
});

test("NS2/NS5: a sample records face, angles and the shoulders flag, in diagnostics only", async () => {
  const { sh, send, rec } = rig();
  sh.tick(0, false); await flush();
  send({ type: "result", id: 1, kind: "mp-face", inferMs: 31.6, perImage: [{ face: { image: new Float32Array(3), matrix: rotZ(-15) } }] });
  assert.deepEqual(sh.samples[0], { t: 0, face: true, angles: { yaw: 0, pitch: 0, roll: -15 }, shoulders: false, inferMs: 32 });
  assert.ok(rec.every(([k]) => k === "face" || k === "face-shadow"));
});

test("NS6: a failure is recorded once and only stops the shadow", async () => {
  const { sh, send, rec, terminated } = rig({ failLoad: true });
  send({ type: "load-error", kind: "mp-face", message: "no model" });
  send({ type: "load-error", kind: "mp-face", message: "again" });
  assert.equal(sh.status, "failed");
  assert.equal(rec.filter(([, v]) => (v as { state?: string }).state === "failed").length, 1);
  assert.equal(terminated(), 1);
  sh.tick(1000, true); // no throw, nothing sent
});

test("NS7: stop terminates the worker and summarises", () => {
  const { sh, rec, terminated } = rig();
  sh.stop(); sh.stop();
  assert.equal(terminated(), 1);
  assert.deepEqual(rec.at(-1), ["face-shadow", { state: "stopped", samples: 0, found: 0 }]);
});
