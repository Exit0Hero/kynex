// Form-check sweep (bench/results/2026-12-28-form-sweep): no judged pair may invent a fault; the one known silent pass
// (D-FORM-2, squat at the 55 deg gate edge) is pinned so a change to it is noticed.
import assert from "node:assert/strict";
import { test } from "node:test";
import { sweep } from "../camera/form-sweep.ts";

test("form sweep: F1 holds for every judged pair; F2 fails only for squat (D-FORM-2, open)", () => {
  const res = sweep().filter((p) => p.judged);
  assert.deepEqual(res.map((p) => p.exercise).sort(), ["back-extension", "shoulder-abduction", "side-bend", "squat"]);
  for (const p of res) assert.ok(p.f1, `${p.exercise} invented a fault`);
  assert.deepEqual(res.filter((p) => !p.f2).map((p) => p.exercise), ["squat"]);
});
