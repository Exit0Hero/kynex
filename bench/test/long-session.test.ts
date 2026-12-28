// Day 5 part D (bench/results/2026-12-28-day5/CRITERIA.md), shortened to 5 minutes. SYNTHETIC. Not part of pnpm check.
import assert from "node:assert/strict";
import { test } from "node:test";
import { runLong } from "../camera/long-session.ts";

for (const id of ["squat", "side-bend"]) test(`D1: ${id}, 5 minutes with a loss in every rest, counts every rep`, () => {
  const r = runLong(id, 5);
  assert.ok(r.losses >= 2);
  assert.equal(r.counted, r.performed);
});
