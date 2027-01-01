import assert from "node:assert/strict";
import { test } from "node:test";
import { wholeFoot } from "../camera/foot-picture/rule.ts";

const rows = (floor: number, w = 0.25) => [...Array(floor).fill(0), ...Array(100 - floor).fill(w)];
test("a foot is whole only with floor under it, and only if it is really a foot", () => {
  assert.equal(wholeFoot({ rows: rows(5), shin: 0.25 }, 720, 0.93), true);
  assert.equal(wholeFoot({ rows: rows(3), shin: 0.25 }, 720, 0.93), false, "less than half a percent of floor");
  assert.equal(wholeFoot({ rows: rows(0), shin: 0.25 }, 720, 0.93), false, "touches the edge");
  assert.equal(wholeFoot({ rows: rows(100), shin: 0.25 }, 720, 0.93), false, "no outline at all proves nothing");
  assert.equal(wholeFoot({ rows: rows(60), shin: 0.25 }, 720, 0.93), false, "outline ends above the ankle: a faded leg, not a foot");
});
