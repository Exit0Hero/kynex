import assert from "node:assert/strict";
import { test } from "node:test";
import { clock, momentAt, momentsOf, seekFor, SHOW_AFTER_MS } from "./recap.ts";

const reps = [{ startMs: 1000, endMs: 3000 }, { startMs: 4000, endMs: 6000 }, { startMs: 7000, endMs: 9000 }];
const ev = (startMs: number, endMs: number, fault = "leaning-forward") => ({ fault, side: null, startMs, endMs, joints: [11, 23] });

test("moments move to the video clock and name their rep", () => {
  const m = momentsOf([ev(4500, 5200), ev(1200, 1900, "knee-valgus"), ev(6600, 6800)], reps, 2500);
  assert.deepEqual(m.map((x) => [x.atMs, x.rep, x.fault]), [[3700, 1, "knee-valgus"], [7000, 2, "leaning-forward"], [9100, null, "leaning-forward"]]);
});

test("no offset (older video) or no events: no moments", () => {
  assert.deepEqual(momentsOf([ev(1, 2)], reps, undefined), []);
  assert.deepEqual(momentsOf(undefined, reps, 0), []);
});

test("the red shows during the fault and briefly after, then clears", () => {
  const m = momentsOf([ev(4500, 5200)], reps, 0);
  assert.equal(momentAt(m, 4400), null);
  assert.equal(momentAt(m, 4800)?.rep, 2);
  assert.ok(momentAt(m, 5200 + SHOW_AFTER_MS - 1));
  assert.equal(momentAt(m, 5200 + SHOW_AFTER_MS + 1), null);
});

test("seeking respects camera restarts: inside a segment, in a gap, after the end", () => {
  // Two segments: 0-10 s and 14-20 s (camera restarted; 10-14 s was not recorded).
  const starts = [0, 14000], durs = [10000, 6000];
  assert.deepEqual(seekFor(starts, durs, 3000), { seg: 0, time: 2.5 });
  assert.deepEqual(seekFor(starts, durs, 12000), { seg: 1, time: 0 });
  assert.deepEqual(seekFor(starts, durs, 15000), { seg: 1, time: 0.5 });
  assert.equal(seekFor(starts, durs, 25000), null);
  assert.equal(clock(65400), "1:05");
});
