import assert from "node:assert/strict";
import { test } from "node:test";
import { halvesOf, repTally } from "./halves.ts";

test("nothing done yet: no half, nothing to finish", () => {
  assert.deepEqual(halvesOf(0, 0), { left: false, right: false, next: null });
});

test("a turn to the left is half a rep: the right is still to do", () => {
  assert.deepEqual(halvesOf(1, 0), { left: true, right: false, next: "right" });
});

test("a turn to the right first is half a rep too: the left is still to do", () => {
  assert.deepEqual(halvesOf(0, 1), { left: false, right: true, next: "left" });
});

test("a full turn each way is one rep: both halves are used up, the next rep starts empty", () => {
  assert.deepEqual(halvesOf(1, 1), { left: false, right: false, next: null });
});

test("half a rep later in the set", () => {
  assert.deepEqual(halvesOf(4, 3), { left: true, right: false, next: "right" });
  assert.deepEqual(halvesOf(3, 5), { left: false, right: true, next: "left" });
});

const rep = (side: string | null, faults: string[] = [], full = true) => ({ side, full, faults });

test("every counted rep counts, a rep with a form note is added to the ones that need a correction", () => {
  const reps = [rep(null), rep(null, ["knees-in"]), rep(null), rep(null, ["knees-in", "lean"]), rep(null, [], false)];
  assert.deepEqual(repTally(reps, false), { done: 4, flawed: 2, short: 0 });
});

test("a turn each way is one rep; the rep needs a correction if either turn had a note", () => {
  const reps = [rep("left"), rep("right"), rep("left", ["shoulders-turning"]), rep("right"), rep("left"), rep("right", ["shoulders-turning"]), rep("left")];
  // The last left turn has no right turn yet: half a rep, not counted.
  assert.deepEqual(repTally(reps, true), { done: 3, flawed: 2, short: 0 });
});

test("one turn each way with a note on both is still one rep to correct", () => {
  assert.deepEqual(repTally([rep("left", ["a"]), rep("right", ["a"])], true), { done: 1, flawed: 1, short: 0 });
});

test("a counted rep that did not go all the way is counted as short (no more \"All 10 done well\")", () => {
  const r = (side: string | null, progress: number) => ({ side, full: true, faults: [], progress });
  assert.deepEqual(repTally([r(null, 1), r(null, 0.7), r(null, 0.9)], false), { done: 3, flawed: 0, short: 1 });
  assert.deepEqual(repTally([r("left", 0.6), r("right", 1)], true), { done: 1, flawed: 0, short: 1 });
});
