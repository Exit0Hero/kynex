import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { exactClip, pair, readPerson, reference, report, scoreClip, sha, type Camera } from "../human-count/validate.ts";
import { cycles, split } from "../camera/movement-audit.ts";
const person = (rows: [string, string, string][]) => readPerson("# clip\tcount\tsure\ttimes_s\tnote\tkinds\n" + rows.map(([id, t, k]) => [id, t ? t.split(",").length : 0, "sure", t, "", k].join("\t")).join("\n"));
const clip = (id: string, a: [number, number, string][], exercise = "squat") => ({ id, set: "downloaded", exercise, started: true, attempts: a.map(([start, end, kind]) => ({ start, end, kind })) }) as Camera[number];

test("marks pair in order and never further apart than the slack", () => {
  assert.deepEqual(pair([1, 3, 5], [3.2, 5.1]), [[1, 0], [2, 1]]); assert.deepEqual(pair([1], [2.6]), []); assert.deepEqual(pair([], [1]), []);
  assert.deepEqual(pair([2, 3], [2.9]), [[1, 0]], "the nearer one wins when only one can");
});
test("same count at different times is not agreement", () => {
  const r = reference(person([["a", "1,3", "c,c"], ["b", "1,3", "c,c"]]), person([["a", "1.2,3.1", "c,x"], ["b", "1,9", "c,c"]]), new Map());
  assert.deepEqual(r.open, ["b"]); assert.deepEqual(r.ref.get("a")!.map((m) => m.kind), ["c", "?"]); assert.equal(r.same, 1);
});
test("a third person settles a clip; a clip nobody could count stays open", () => {
  const a = person([["b", "1", "c"]]), b = person([["b", "1,4", "c,c"]]); a.set("z", null); b.set("z", null);
  const r = reference(a, b, person([["b", "1,4", "c,x"]])); assert.deepEqual(r.ref.get("b"), [{ t: 1, kind: "c" }, { t: 4, kind: "x" }]); assert.deepEqual(r.open, ["z"]);
});
test("missed, rejected and wrongly counted are kept apart", () => {
  const r = scoreClip(clip("a", [[1, 2, "valid"], [3, 4, "partial"], [5, 6, "valid"], [20, 21, "valid"]]), [{ t: 2.2, kind: "c" }, { t: 4.1, kind: "c" }, { t: 6, kind: "x" }, { t: 10, kind: "c" }]);
  assert.deepEqual([r.completeCounted, r.completeRejected, r.completeMissed, r.wrongCounted, r.seen, r.missed, r.extra], [1, 1, 1, 1, 3, 1, 1]); assert.equal(exactClip(r), false);
});
test("the right total by luck is not exact", () => {
  assert.equal(exactClip(scoreClip(clip("a", [[1, 2, "valid"], [20, 21, "valid"]]), [{ t: 2, kind: "c" }, { t: 10, kind: "c" }])), false);
});
test("clips without movements never enter the movement figures, and no total is printed", () => {
  const cam = [clip("a", [[1, 2, "valid"]]), clip("n1", []), clip("n2", [[1, 2, "unsure"]])], p = person([["a", "2,8", "c,c"], ["n1", "", ""], ["n2", "", ""]]), t = report(cam, p, p, new Map()).text;
  assert.match(t, /Clips WITH movements \(1\)/); assert.match(t, /Clips counted exactly \| 0 of 1/); assert.match(t, /False counts 0, attempts of any kind 1, clips left clean 2 of 2/); assert.doesNotMatch(t, /of 3 \|/);
});
test("damaged, doubled or unknown lines stop the run", () => {
  assert.throws(() => readPerson("a\t2\tsure\t1\t\tc")); assert.throws(() => readPerson("a\t1\tsure\t1\t\t")); assert.throws(() => readPerson("a\t0\tsure\t\t\t\na\t0\tsure\t\t\t"));
  assert.throws(() => report([clip("a", [])], person([["b", "", ""]]), person([["b", "", ""]]), new Map()), /no camera result/);
});
test("the rules are still the frozen ones", () => {
  const M = JSON.parse(readFileSync(new URL("../human-count/FROZEN-2027-01-02.json", import.meta.url), "utf8"));
  assert.equal(sha(readFileSync(new URL("../human-count/RULES-2027-01-02.md", import.meta.url), "utf8").replace(/\r/g, "")), M.rulesSha256); assert.match(M.cameraAttemptsSha256, /^[0-9a-f]{64}$/);
});
test("development and validation recordings never overlap", () => {
  const D = JSON.parse(readFileSync(new URL("../data-split.json", import.meta.url), "utf8")) as { validation: string[]; development: string[] }, v = new Set(D.validation);
  assert.equal(v.size, 45); assert.equal(new Set(D.development).size, D.development.length); assert.deepEqual(D.development.filter((x) => v.has(x)), []);
  const labels = readFileSync(new URL("../development-labels.tsv", import.meta.url), "utf8").split(/\r?\n/).filter((l) => l && !l.startsWith("#")).map((l) => l.split("\t")[0]!);
  assert.deepEqual(labels.filter((x) => !D.development.includes(x)), []);
});
test("audit: extras never hide a miss, and a movement needs a low before and after", () => {
  assert.deepEqual(split(4, 3, 0, 4), { counted: 3, partial: 0, unsure: 1, missed: 0, extra: 3 }); assert.deepEqual(split(5, 0, 2, 0), { counted: 0, partial: 2, unsure: 0, missed: 3, extra: 0 });
  const s = (v: number[]) => v.map((x, i) => ({ t: i * 300, v: x })); assert.equal(cycles(s([0, 1, 1, 0, 0, 1, 1, 0]), 0.5).count, 2); assert.equal(cycles(s([1, 1, 0, 0, 1, 1]), 0.5).count, 0); assert.equal(cycles(s([0, 0.1, 0.1, 0, 0.1]), 0.5).count, 0);
});
