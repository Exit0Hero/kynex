import { test } from "node:test";
import assert from "node:assert/strict";
import { RestTimer } from "./rest-timer.ts";

test("a 20 s rest ends after 20 s however often the screen is redrawn", () => {
  for (const redrawEvery of [16, 33, 250, 999, 1000, 1001]) {
    const r = new RestTimer();
    r.start(5000, 20);
    let endedAt: number | null = null;
    for (let t = 5000; t <= 30000 && endedAt === null; t += redrawEvery) if (r.left(t) === 0) endedAt = t;
    assert.ok(endedAt !== null && endedAt >= 25000 && endedAt < 25000 + redrawEvery + 1, `redraw ${redrawEvery} ms: ended ${endedAt}`);
  }
});

test("the seconds shown count down 20, 19, … 1", () => {
  const r = new RestTimer();
  r.start(0, 20);
  assert.equal(r.left(0), 20);
  assert.equal(r.left(1), 20);
  assert.equal(r.left(1000), 19);
  assert.equal(r.left(19001), 1);
  assert.equal(r.left(20000), 0);
  assert.equal(r.left(60000), 0);
});

test("skip ends the rest at once", () => {
  const r = new RestTimer();
  r.start(0, 20);
  r.skip(3000);
  assert.equal(r.left(3000), 0);
});
