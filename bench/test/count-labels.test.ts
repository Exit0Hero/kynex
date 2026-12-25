import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { parseCountLabels } from "../src/count-labels.ts";

test("legacy label counts, including valid negatives, preserve their meaning", () => {
  const labels = parseCountLabels("# comment\r\na\t0\tnegative\r\nb\t6\tturns\r\n");
  assert.deepEqual(labels.get("a"), { reps: 0, note: "negative", reportOnly: false });
  assert.deepEqual(labels.get("b"), { reps: 6, note: "turns", reportOnly: false });
});

test("the frozen disputed neck count and non-comparable glances are report-only", () => {
  const file = new URL("../results/2026-12-23-neck-own-recordings/labels.tsv", import.meta.url);
  const labels = parseCountLabels(readFileSync(file, "utf8"));
  assert.equal(labels.get("own-neck-10")?.reps, 6);
  assert.equal(labels.get("own-neck-10")?.reportOnly, true);
  assert.equal(labels.get("own-neck-8")?.reportOnly, true);
  assert.equal(labels.get("own-neck-14")?.reportOnly, false);
  const drive = parseCountLabels(readFileSync(new URL("../results/2026-12-23-neck-head-framing/labels.tsv", import.meta.url), "utf8"));
  assert.equal(drive.get("dr-neck-lateral-flexion-1")?.reps, 1);
  assert.equal(drive.get("dr-neck-lateral-flexion-1")?.reportOnly, true);
});

test("malformed or duplicate labels cannot silently become negative clips", () => {
  for (const invalid of ["a\t", "a\t-1", "a\tNaN", "a\t2.5", "a\t3\tnote\tunknown",
    "a\t3\t\treport-only", "a\t1\na\t2"]) assert.throws(() => parseCountLabels(invalid));
});
