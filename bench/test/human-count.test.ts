import assert from "node:assert/strict";
import test from "node:test";
import { parse, reference, score } from "../human-count/score.ts";
const A = parse("# clip\tcount\na\t5\tsure\nb\t3\tsure\nc\t\tcannot count\nd\t0\tsure\n"), B = parse("a\t5\r\nb\t4\r\nc\t2\r\nd\t0\r\n");
test("only agreed or settled clips become the reference", () => {
  const r = reference(A, B, new Map());
  assert.deepEqual([...r.ref], [["a", 5], ["d", 0]]); assert.deepEqual(r.open, ["b", "c"]); assert.equal(r.same, 2); assert.equal(r.both, 3);
  assert.equal(reference(A, B, parse("b\t4")).ref.get("b"), 4);
});
test("a clip without an app result is a failure, even when the true count is 0", () => {
  const s = score(new Map([["a", 5], ["b", 4], ["d", 0]]), parse("a\t6"));
  assert.deepEqual(s, { clips: 3, exact: 0, missed: 4, invented: 1, noResult: 2 });
});
