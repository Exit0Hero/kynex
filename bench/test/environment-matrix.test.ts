// Day 6 E1 (bench/results/2026-12-28-day6/CRITERIA.md). SYNTHETIC. Not part of pnpm check.
import assert from "node:assert/strict";
import { test } from "node:test";
import { matrix } from "../camera/environment-matrix.ts";

test("E1: no distance, low-light proxy, speed or frame-rate condition invents a rep", () => {
  const { rows } = matrix();
  assert.ok(rows.length >= 100);
  assert.deepEqual(rows.filter((r) => r.counted > 6), []);
});
