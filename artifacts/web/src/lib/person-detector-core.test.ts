import { test } from "node:test";
import assert from "node:assert/strict";
import { DET_SIZE, NANODET_ROWS, decodeNanodet, preprocessNanodet } from "./person-detector-core.ts";

/** A model output with every score 0 and flat distance logits, plus a helper to place one person. */
const blank = () => new Float32Array(NANODET_ROWS * 112);
/** Put a detection at the stride-8 anchor (ax, ay) with distances (in stride units) l, t, r, b as peaked logits. */
function place(d: Float32Array, ax: number, ay: number, score: number, dist: [number, number, number, number]) {
  const row = ay * 40 + ax, o = row * 112;
  d[o] = score;
  dist.forEach((k, side) => { for (let j = 0; j < 8; j++) d[o + 80 + side * 8 + j] = j === k ? 20 : 0; });
}

test("HYD-u1 output size is 2125 rows for a 320 input", () => assert.equal(NANODET_ROWS, 2125));

test("HYD-u2 one strong anchor decodes to the expected person box", () => {
  const d = blank();
  place(d, 20, 20, 0.9, [3, 5, 3, 5]); // centre (160, 160), 24 px left/right, 40 px up/down
  const [b] = decodeNanodet(d);
  assert.ok(b);
  assert.ok(Math.abs(b[0] - 136 / DET_SIZE) < 1e-3 && Math.abs(b[1] - 120 / DET_SIZE) < 1e-3);
  assert.ok(Math.abs(b[2] - 184 / DET_SIZE) < 1e-3 && Math.abs(b[3] - 200 / DET_SIZE) < 1e-3);
  assert.equal(b[4], d[(20 * 40 + 20) * 112]);
});

test("HYD-u3 below-threshold scores are dropped; overlapping duplicates are merged; separate people are kept", () => {
  const d = blank();
  place(d, 10, 20, 0.8, [3, 5, 3, 5]);
  place(d, 11, 20, 0.7, [3, 5, 3, 5]); // same person, one anchor over
  place(d, 30, 20, 0.6, [3, 5, 3, 5]); // another person
  place(d, 5, 5, 0.2, [1, 1, 1, 1]); // faint, below 0.25
  const boxes = decodeNanodet(d);
  assert.equal(boxes.length, 2);
  assert.ok(boxes[0]![4] > boxes[1]![4]);
});

test("HYD-u4 only class 0 (person) is read: other classes never make a box", () => {
  const d = blank();
  d[(20 * 40 + 20) * 112 + 2] = 0.99; // class 2 (car)
  assert.equal(decodeNanodet(d).length, 0);
});

test("HYD-u5 preprocessing is BGR planar with the config's mean and std", () => {
  const px = new Uint8ClampedArray(DET_SIZE * DET_SIZE * 4);
  px[0] = 255; px[1] = 0; px[2] = 0; px[3] = 255; // first pixel pure red
  const x = preprocessNanodet(px), n = DET_SIZE * DET_SIZE;
  assert.ok(Math.abs(x[0]! - (0 - 103.53) / 57.375) < 1e-4, "blue plane first");
  assert.ok(Math.abs(x[2 * n]! - (255 - 123.675) / 58.395) < 1e-4, "red plane last");
});
