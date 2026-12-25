import assert from "node:assert/strict";
import { test } from "node:test";
import { FreshSlot, WORKER_FRESH_MS } from "./worker-slot.ts";

const frame = () => { const f = { closed: false, close() { f.closed = true; } }; return f; };

test("WS1: a fresh waiting picture is sent with its own camera time", () => {
  const s = new FreshSlot();
  const f = frame();
  s.offer({ frame: f, capture: 1000, arrived: 1010 });
  const got = s.take(1030);
  assert.ok(got);
  assert.equal(got.entry.capture, 1000);
  assert.equal(got.age, 30);
  assert.equal(f.closed, false); // the caller hands it to the worker, which closes it
  assert.equal(s.waiting, false);
});

test("WS2: a picture older than the limit is closed and not sent; the worker waits for the next one", () => {
  const s = new FreshSlot();
  const f = frame();
  s.offer({ frame: f, capture: 1000, arrived: 1010 });
  assert.equal(s.take(1000 + WORKER_FRESH_MS + 1), null);
  assert.equal(f.closed, true);
  assert.deepEqual(s.stats, { offered: 1, replaced: 0, sent: 0, tooOld: 1 });
});

test("WS3: a newer picture replaces and closes the older one (no queue)", () => {
  const s = new FreshSlot();
  const a = frame(), b = frame();
  s.offer({ frame: a, capture: 1000, arrived: 1005 });
  s.offer({ frame: b, capture: 1050, arrived: 1055 });
  assert.equal(a.closed, true);
  assert.equal(s.take(1060)?.entry.frame, b);
  assert.equal(s.stats.replaced, 1);
});

test("WS4: without a camera time the callback time is used; a future camera time is not trusted", () => {
  const s = new FreshSlot();
  s.offer({ frame: frame(), capture: null, arrived: 1000 });
  assert.equal(s.take(1030)?.age, 30);
  s.offer({ frame: frame(), capture: 5000, arrived: 1000 });
  assert.equal(s.take(1050), null); // 50 ms since the callback: too old
});

test("WS5: clear closes the waiting picture", () => {
  const s = new FreshSlot();
  const f = frame();
  s.offer({ frame: f, capture: 1, arrived: 1 });
  s.clear();
  assert.equal(f.closed, true);
  assert.equal(s.take(2), null);
});

test("a future callback or a broken clock cannot make a waiting frame fresh", () => {
  for (const arrived of [Infinity, NaN, 1001]) {
    const slot = new FreshSlot();
    const f = frame();
    slot.offer({frame:f, capture:null, arrived});
    assert.equal(slot.take(1000), null);
    assert.equal(f.closed, true);
  }
});
