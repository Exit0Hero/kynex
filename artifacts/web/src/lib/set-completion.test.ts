/** Acceptance tests (frozen before the ExerciseRun change): End set never fabricates completion. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { savedStatusOf, setsDoneOf } from "./set-completion.ts";

test("SC1: sets ended by the counter are completed", () => {
  assert.equal(setsDoneOf([{ end: 10 }, { end: 20 }]), 2);
});
test("SC2: a set ended early is not a completed set", () => {
  assert.equal(setsDoneOf([{ end: 10, early: true }, { end: 20 }]), 1);
});
test("SC3: an unfinished (still open) set is not completed", () => {
  assert.equal(setsDoneOf([{ end: 10 }, { end: 0 }]), 1);
});
test("SC4: any early-ended set makes the exercise stopped, never done", () => {
  assert.equal(savedStatusOf("done", [{ end: 10, early: true }, { end: 20 }]), "stopped");
});
test("SC5: all sets completed keeps done; Stop stays stopped", () => {
  assert.equal(savedStatusOf("done", [{ end: 10 }, { end: 20 }]), "done");
  assert.equal(savedStatusOf("stopped", [{ end: 10 }]), "stopped");
});
