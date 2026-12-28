// Day 5 part C (bench/results/2026-12-28-day5/CRITERIA.md). SYNTHETIC. Not part of pnpm check.
import assert from "node:assert/strict";
import { test } from "node:test";
import { sweep } from "../camera/occlusion-sweep.ts";

test("C1/C2: hidden, drifting joints never add a rep or make a movement look deeper", () => {
  const { cases } = sweep();
  assert.ok(cases.length >= 100);
  assert.deepEqual(cases.filter((c) => !c.c1 || !c.c2), []);
});
