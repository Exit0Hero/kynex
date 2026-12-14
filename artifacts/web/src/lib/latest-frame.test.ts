// Phase 7 v2 criteria P1-P5 (docs/camera-evidence/2026-12-14_phase7-camera-performance-v2-criteria.md).
import { test } from "node:test";
import assert from "node:assert/strict";
import { LatestFrame } from "./latest-frame.ts";

function harness() {
  const released: string[] = [];
  const delivered: [string, number][] = [];
  const errors: unknown[] = [];
  const calls: { name: string; resolve: (v: string) => void; reject: (e: unknown) => void }[] = [];
  let inFlight = 0, maxInFlight = 0;
  const s = new LatestFrame<string, string>(
    (f) => new Promise<string>((resolve, reject) => {
      inFlight++; maxInFlight = Math.max(maxInFlight, inFlight);
      calls.push({ name: f.value, resolve: (v) => { inFlight--; resolve(v); }, reject: (e) => { inFlight--; reject(e); } });
    }),
    (r, t) => delivered.push([r, t]),
    (e) => errors.push(e),
  );
  const frame = (name: string, t: number) => ({ captureMs: t, value: name, release: () => released.push(name) });
  const tick = () => new Promise((r) => setTimeout(r, 0));
  return { s, frame, released, delivered, errors, calls, tick, max: () => maxInFlight };
}

test("P1: A in flight, B then C arrive -> B replaced and closed at once, C analysed next, never a queue", async () => {
  const h = harness();
  h.s.submit(h.frame("A", 1));
  assert.equal(h.s.busy, true);
  h.s.submit(h.frame("B", 2));
  h.s.submit(h.frame("C", 3));
  assert.deepEqual(h.released, ["B"]); // replaced immediately, before A finishes
  h.calls[0]!.resolve("rA"); await h.tick();
  assert.deepEqual(h.calls.map(c => c.name), ["A", "C"]);
  h.calls[1]!.resolve("rC"); await h.tick();
  assert.deepEqual(h.delivered, [["rA", 1], ["rC", 3]]); // own capture times, in order
  assert.deepEqual(h.released.sort(), ["A", "B", "C"]); // P5: every frame closed
  assert.equal(h.max(), 1);
  assert.equal(h.s.busy, false);
});

test("P2: equal or older capture time is refused and closed (no duplicate or out-of-order timestamps)", async () => {
  const h = harness();
  assert.equal(h.s.submit(h.frame("A", 5)), true);
  assert.equal(h.s.submit(h.frame("dup", 5)), false);
  assert.equal(h.s.submit(h.frame("old", 4)), false);
  assert.equal(h.s.submit(h.frame("nan", Number.NaN)), false);
  assert.deepEqual(h.released, ["dup", "old", "nan"]);
  h.calls[0]!.resolve("rA"); await h.tick();
  assert.deepEqual(h.delivered, [["rA", 5]]);
});

test("P3: a result that returns after reset (exercise switch / restart) is discarded; pending closed", async () => {
  const h = harness();
  h.s.submit(h.frame("A", 1));
  h.s.submit(h.frame("B", 2));
  h.s.reset();
  assert.deepEqual(h.released, ["B"]);
  h.calls[0]!.resolve("rA"); await h.tick();
  assert.deepEqual(h.delivered, []);
  h.s.submit(h.frame("D", 1)); // new epoch: time base restarts
  h.calls[1]!.resolve("rD"); await h.tick();
  assert.deepEqual(h.delivered, [["rD", 1]]);
});

test("P3/P5: stop closes the pending frame, drops the in-flight result and refuses later frames", async () => {
  const h = harness();
  h.s.submit(h.frame("A", 1));
  h.s.submit(h.frame("B", 2));
  h.s.stop();
  h.calls[0]!.resolve("rA"); await h.tick();
  assert.equal(h.s.submit(h.frame("C", 3)), false);
  assert.deepEqual(h.delivered, []);
  assert.equal(h.calls.length, 1); // B never analysed
  assert.deepEqual(h.released.sort(), ["A", "B", "C"]);
});

test("P4: a failure reaches the error handler once, the pending frame still runs; after stop errors are silent", async () => {
  const h = harness();
  h.s.submit(h.frame("A", 1));
  h.s.submit(h.frame("B", 2));
  h.calls[0]!.reject(new Error("worker died")); await h.tick();
  assert.equal(h.errors.length, 1);
  h.s.stop();
  h.calls[1]!.reject(new Error("late")); await h.tick();
  assert.equal(h.errors.length, 1);
  assert.deepEqual(h.released.sort(), ["A", "B"]);
});
