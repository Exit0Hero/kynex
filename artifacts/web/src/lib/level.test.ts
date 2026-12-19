import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { DEFAULT_TARGET, LevelGate, screenUp } from "./level.ts";

/** A phone on the floor may lean back; a sideways lean or a forward lean says which way to move it. */
const floor = { ...DEFAULT_TARGET, pitchDeg: [-5, 25] as [number, number] };
const rad = (d: number) => (d * Math.PI) / 180;
/** Gravity in screen coordinates for a phone tilted back by `pitch` and leaning by `roll` degrees. */
const up = (pitch: number, roll = 0) => ({ x: 9.81 * Math.cos(rad(pitch)) * Math.sin(rad(roll)), y: 9.81 * Math.cos(rad(pitch)) * Math.cos(rad(roll)), z: 9.81 * Math.sin(rad(pitch)) });

function settle(pitch: number, roll = 0) {
  const gate = new LevelGate(floor, 0);
  let last = gate.update(up(pitch, roll), 0);
  let confirmed = 0;
  for (let t = 100; t <= 1500; t += 100) {
    last = gate.update(up(pitch, roll), t);
    if (last.confirmed) confirmed++;
  }
  return { status: last.status, confirmed };
}

describe("phone level", () => {
  test("a phone leaning back 18 degrees on the floor counts as level, and says so once", () => {
    const { status, confirmed } = settle(18);
    assert.equal(status.state, "aligned");
    assert.equal(confirmed, 1);
  });

  test("it says which way to move the phone", () => {
    assert.equal(settle(-20).status.hint, "tilt-back");
    assert.equal(settle(45).status.hint, "tilt-forward");
    assert.equal(settle(5, 20).status.hint, "tilt-right");
    assert.equal(settle(5, -20).status.hint, "tilt-left");
  });

  test("iPhones report gravity the other way round", () => {
    assert.equal(screenUp({ x: 0, y: -9.81, z: 0 }, 0, "ios").y, screenUp({ x: 0, y: 9.81, z: 0 }, 0, "android").y);
  });
});
