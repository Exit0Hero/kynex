import assert from "node:assert/strict";
import test from "node:test";
import { parse, reference, score, validOnly } from "../human-count/score.ts";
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
test("attempts and complete movements are two separate references", () => {
  const p = parse("# clip\tcount\tsure\ttimes_s\tnote\tkinds\na\t3\tsure\t1,2,3\t\tc,x,x\nb\t2\tsure\t1,2\t\t\nc\t0\tsure\t\t\t\n");
  assert.equal(p.get("a")!.n, 3); assert.equal(validOnly(p).get("a")!.n, 1);
  assert.equal(validOnly(p).get("b")!.n, null, "movements never judged are not assumed complete");
  assert.equal(validOnly(p).get("c")!.n, 0);
});
test("an app that sees 17 movements and counts none is right about attempts and wrong only about nothing", () => {
  const truth = parse("a\t17\tsure\t\t\t" + Array(17).fill("x").join(",")), app = parse("a\t0\t\t\t17");
  assert.equal(score(reference(truth, truth, new Map()).ref, new Map([["a", { ...app.get("a")!, n: app.get("a")!.attempts }]])).exact, 1);
  assert.equal(score(reference(validOnly(truth), validOnly(truth), new Map()).ref, app).exact, 1);
});
