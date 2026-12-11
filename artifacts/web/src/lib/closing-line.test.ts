import { test } from "node:test";
import assert from "node:assert/strict";
import { withFinalCount } from "./closing-line.ts";

const done = { en: "Well done. Exercise complete.", hi: "बहुत बढ़िया। व्यायाम पूरा।" };

test("FIX-07: the last rep of a set is announced once, inside the closing line", () => {
  assert.deepEqual(withFinalCount(done, "reps", 5), { en: "5. Well done. Exercise complete.", hi: "5। बहुत बढ़िया। व्यायाम पूरा।" });
  assert.equal(withFinalCount({ en: "Set done. Rest 20 seconds.", hi: "सेट पूरा। 20 सेकंड आराम।" }, "reps", 10).en, "10. Set done. Rest 20 seconds.");
});

test("FIX-07: holds and empty sets get no number", () => {
  assert.deepEqual(withFinalCount(done, "hold", 3), done);
  assert.deepEqual(withFinalCount(done, "reps", 0), done);
});

test("FIX-07: timed balance is not numbered", () => {
  assert.deepEqual(withFinalCount(done, "timed-balance", 1), done);
});
