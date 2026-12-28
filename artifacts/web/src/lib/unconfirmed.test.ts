import { test } from "node:test";
import assert from "node:assert/strict";
import { unconfirmedLines, unconfirmedOf } from "./unconfirmed.ts";

test("no unconfirmed movements adds nothing to the saved capture", () => {
  assert.deepEqual(unconfirmedOf([], (t) => t), {});
});

test("each unconfirmed movement is saved with time, side, range reached and reason, in time order", () => {
  const r = unconfirmedOf(
    [
      { startMs: 5000, endMs: 6000, side: null, peak: 21.04, progress: 1.234, uncertainReason: "knee rising with the ankle too small for the measured angle" },
      { startMs: 2000, endMs: 3100, side: "left", peak: 80.06, progress: 0.71 },
    ],
    (t) => t - 1000,
  );
  assert.deepEqual(r.unconfirmed, [
    { startMs: 1000, endMs: 2100, side: "left", peak: 80.1, progress: 0.71, reason: "not recorded" },
    { startMs: 4000, endMs: 5000, side: null, peak: 21, progress: 1.23, reason: "knee rising with the ankle too small for the measured angle" },
  ]);
});

test("times are clamped to the API's limits and the list to 100", () => {
  const many = Array.from({ length: 130 }, (_, i) => ({ startMs: i, endMs: i - 5, side: null, peak: NaN, progress: 0.5 }));
  const r = unconfirmedOf(many, (t) => t - 50).unconfirmed!;
  assert.equal(r.length, 100);
  assert.equal(r[0]!.startMs, 0);
  assert.ok(r.every((u) => u.endMs >= u.startMs && u.peak === 0));
});

test("report lines say when, which side, why and how far", () => {
  assert.deepEqual(unconfirmedLines([{ startMs: 18000, endMs: 19000, side: "left", peak: 1, progress: 0.62, reason: "no forward step seen" }]), [
    "18.0 s, left: no forward step seen (reached 62 % of the goal)",
  ]);
  assert.deepEqual(unconfirmedLines(undefined), []);
});

test("27 Dec: small movements are saved under their own key with the engine's reason", async () => {
  const { smallOf } = await import("./unconfirmed.ts");
  assert.deepEqual(smallOf([], (t) => t), {});
  const out = smallOf([{ startMs: 2000, endMs: 2500, side: "left", peak: 82.04, progress: 0.433, reason: "movement too small" }], (t) => t - 1000);
  assert.deepEqual(out, { small: [{ startMs: 1000, endMs: 1500, side: "left", peak: 82, progress: 0.43, reason: "movement too small" }] });
});

test("whole-rep identity check: discarded movements after the start signal are counted as a number only", async () => {
  const { discardedCount } = await import("./unconfirmed.ts");
  const r = { discarded: [{ startMs: 100, endMs: 900, side: null, reason: "patient not confirmed for the whole rep" }, { startMs: 3000, endMs: 4000, side: null, reason: "patient not confirmed for the whole rep" }] };
  assert.equal(discardedCount([{ r, goT: 2000 }]), 1, "before the start signal: not counted");
  assert.equal(discardedCount([{ r: {}, goT: 0 }]), 0, "engines without the list give 0");
});
