// The committed capability matrix must match the exercise definitions (regenerate with
// `node bench/camera/capability-matrix.ts > docs/EXERCISE_CAPABILITY_MATRIX.md`).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { capabilityMarkdown } from "../camera/capability-matrix.ts";

test("docs/EXERCISE_CAPABILITY_MATRIX.md is up to date with the exercise definitions", () => {
  const committed = readFileSync(new URL("../../docs/EXERCISE_CAPABILITY_MATRIX.md", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.equal(committed, capabilityMarkdown());
});
