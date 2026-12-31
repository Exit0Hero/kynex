import assert from "node:assert/strict";
import test from "node:test";
import { type Attempt, match, together } from "../camera/scorecards.ts";
const a = (start: number, end: number, side: string | null = null, kind: Attempt["kind"] = "partial"): Attempt => ({ start, end, side, kind, share: 0.7, range: 90, sure: "ok" });
test("two arms moving together are one movement; alternating arms are two", () => {
  assert.equal(together([a(0, 1000, "left"), a(100, 1100, "right", "valid")]).length, 1);
  assert.equal(together([a(0, 1000, "left"), a(100, 1100, "right", "valid")])[0]!.kind, "valid");
  assert.equal(together([a(0, 1000, "left"), a(900, 1900, "right")]).length, 2);
  assert.equal(together([a(0, 1000, "left"), a(100, 1100, "left")]).length, 2);
});
test("one attempt matches one movement: a duplicate is extra, an unseen one is missed", () => {
  assert.deepEqual(match([a(0, 1000), a(200, 900), a(9000, 9500)], [500, 5000], 250), { hit: 1, missed: 1, extra: 2 });
});
