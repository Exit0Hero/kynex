import test from "node:test";
import assert from "node:assert/strict";
import { contamination, FAULT_WINDOW_MS } from "../sprint-2/contamination.ts";

test("no wrong frames: nothing contaminated", () => {
  assert.deepEqual(contamination([{ startMs: 0, endMs: 2000 }], [{ t: 500, onWrongFrame: false }], []), { reps: 0, faults: 0, total: 0 });
});

test("a single wrong frame inside a rep contaminates the rep, edges included", () => {
  const reps = [{ startMs: 0, endMs: 1000 }, { startMs: 1000, endMs: 2000 }, { startMs: 3000, endMs: 4000 }];
  assert.equal(contamination(reps, [], [1000]).reps, 2);
  assert.equal(contamination(reps, [], [2500]).reps, 0);
  assert.equal(contamination(reps, [], [4000]).reps, 1);
});

test("faults: on a wrong frame, or within the window after one", () => {
  const faults = [
    { t: 100, onWrongFrame: true },
    { t: 5000 + FAULT_WINDOW_MS, onWrongFrame: false },
    { t: 5000 + FAULT_WINDOW_MS + 1, onWrongFrame: false },
    { t: 4999, onWrongFrame: false },
  ];
  assert.deepEqual(contamination([], faults, [5000]), { reps: 0, faults: 2, total: 2 });
});

test("order of wrong times does not matter", () => {
  const reps = [{ startMs: 10, endMs: 20 }];
  assert.equal(contamination(reps, [], [99, 15, 1]).reps, 1);
});
