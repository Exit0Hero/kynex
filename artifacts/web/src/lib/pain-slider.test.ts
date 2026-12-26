import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isZeroKey, liftValue, THUMB } from "./pain-slider.ts";

const W = 300 + THUMB; // 30 px to a step
const at = (n: number) => 100 + THUMB / 2 + n * 30;

describe("the pain slider", () => {
  it("ends where the finger lifted, on phones that do not move it themselves", () => {
    for (let n = 0; n <= 10; n++) assert.equal(liftValue(at(n), 100, W, 0), n);
    assert.equal(liftValue(5, 100, W, 4), 0, "past the left end");
    assert.equal(liftValue(9999, 100, W, 4), 10, "past the right end");
  });
  it("does not shift when the thumb is touched a little off its middle", () => {
    assert.equal(liftValue(at(7) + 20, 100, W, 7), 7);
    assert.equal(liftValue(at(0) - 20, 100, W, 0), 0);
  });
  it("a key that cannot lower it any further means 0; Tab and the rest mean nothing", () => {
    assert.ok(isZeroKey("Home") && isZeroKey("ArrowLeft"));
    assert.ok(!isZeroKey("Tab") && !isZeroKey("ArrowRight") && !isZeroKey("Enter"));
  });
});
