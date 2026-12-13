import assert from "node:assert/strict"; import { test } from "node:test";
import * as M from "./metrics.mts";
const near = (a: number, b: number, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`);
test("normalised error and PCK exclude missing annotations", () => {
  const e = M.normError([[1, 0], [0, 0], null], [[0, 0], null, [5, 5]], 2);
  assert.deepEqual(e, [0.5, null, null]);
  assert.deepEqual(M.pck([0.05, 0.2, null], 0.1), { pck: 0.5, n: 2 });
});
test("MPJPE absolute vs root-aligned are separate (a pure translation is 0 only after alignment)", () => {
  const ref = [[0, 0, 0], [0, 1, 0]], pred = [[10, 0, 0], [10, 1, 0]];
  near(M.mpjpe(pred, ref).mpjpe, 10); near(M.mpjpeRootAligned(pred, ref, 0).mpjpe, 0);
  // alignment does not hide scale: a 2x skeleton keeps its error
  near(M.mpjpeRootAligned([[0, 0, 0], [0, 2, 0]], ref, 0).mpjpe, 0.5);
});
test("joint angle: right angle, straight, degenerate, clamping", () => {
  near(M.angle([1, 0], [0, 0], [0, 1])!, 90); near(M.angle([1, 0, 0], [0, 0, 0], [-1, 0, 0])!, 180);
  assert.equal(M.angle([0, 0], [0, 0], [1, 1]), null);
  near(M.angle([1, 1e-12], [0, 0], [1, 0])!, 0, 1e-6);
});
test("CV, stationary mask, jitter and availability", () => {
  near(M.cv([2, 2, 2]), 0); near(M.cv([1, 3]), Math.SQRT2 / 2);
  const t = [0, 100, 200, 300, 400, 500, 600, 700];
  const still = t.map(() => [[0, 0]]), moving = t.map((x) => [[x / 100, 0]]);
  assert.ok(M.stationaryMask(still, t, 0.5, 1).every(Boolean));
  assert.ok(M.stationaryMask(moving, t, 0.5, 1).every((x) => !x)); // 10 units/s > 0.5: fast movement is not jitter
  near(M.jitter([[0, 0], [0, 0.1], [0, 0]], [true, true, true]).rms, 0.1);
  assert.deepEqual(M.availability([0, 100, 200, 1500], [true, true, true, true], 1000), { share: 1, gaps: 1, meanGapMs: 1300 });
});
test("repetition precision/recall with one-to-one matching; count error", () => {
  const r = M.repAccuracy([{ t0: 0, t1: 1000 }, { t0: 0, t1: 1000 }, { t0: 5000, t1: 6000 }], [{ t0: 0, t1: 1000 }, { t0: 2000, t1: 3000 }], 500);
  assert.deepEqual(r, { tp: 1, fp: 2, fn: 1, precision: 1 / 3, recall: 0.5 });
  assert.deepEqual(M.countError(9, 10), { error: -1, absError: 1 });
});
