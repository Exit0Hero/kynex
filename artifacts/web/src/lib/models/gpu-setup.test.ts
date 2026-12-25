import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { GPU_SETUP_LIMIT_MS, GpuSetupTimeout, gpuSetupWithin } from "./gpu-setup.ts";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const fakeModel = () => { const m = { closed: 0, close() { m.closed++; } }; return m; };
const after = <T,>(ms: number, v: T) => new Promise<T>((r) => setTimeout(() => r(v), ms));

test("GPU set-up limit is 20 s, the same as the worker path", () => {
  assert.equal(GPU_SETUP_LIMIT_MS, 20000);
  assert.match(readFileSync(new URL("../pose-worker.ts", import.meta.url), "utf8"), /INIT_TIMEOUT_MS = 20000/);
});

test("rule 1: a GPU set-up inside the limit returns that model, untouched", async () => {
  const m = fakeModel();
  assert.equal(await gpuSetupWithin(after(5, m), 200), m);
  await wait(250);
  assert.equal(m.closed, 0);
});

test("rule 2: a GPU set-up that never finishes ends with GpuSetupTimeout at the limit", async () => {
  const t0 = Date.now();
  await assert.rejects(gpuSetupWithin(new Promise<ReturnType<typeof fakeModel>>(() => {}), 50), (e) => e instanceof GpuSetupTimeout);
  const took = Date.now() - t0;
  assert.ok(took >= 45 && took < 1000, `rejected after ${took} ms`);
});

test("rule 3: a model that arrives after the limit is closed", async () => {
  const m = fakeModel();
  await assert.rejects(gpuSetupWithin(after(80, m), 20), GpuSetupTimeout);
  await wait(120);
  assert.equal(m.closed, 1);
});

test("rule 3: a GPU error after the limit raises no unhandled rejection", async () => {
  let unhandled = 0;
  const on = () => { unhandled++; };
  process.on("unhandledRejection", on);
  try {
    const late = new Promise<ReturnType<typeof fakeModel>>((_, no) => setTimeout(() => no(new Error("late GPU error")), 60));
    await assert.rejects(gpuSetupWithin(late, 20), GpuSetupTimeout);
    await wait(120);
    assert.equal(unhandled, 0);
  } finally { process.off("unhandledRejection", on); }
});

test("rule 4: a GPU error before the limit is passed on unchanged (the loader then uses the CPU, as before)", async () => {
  const err = new Error("WebGL not available");
  await assert.rejects(gpuSetupWithin(Promise.reject(err), 200), (e) => e === err);
});

test("the main-thread camera loader limits GPU set-up and keeps the CPU fallback", () => {
  const src = readFileSync(new URL("../pose.ts", import.meta.url), "utf8");
  assert.match(src, /await gpuSetupWithin\(make\("GPU"\)\)/);
  assert.match(src, /make\("CPU"\)/);
});
