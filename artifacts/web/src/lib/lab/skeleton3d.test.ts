import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_VIEW3D, stepView, VIEW_PRESETS, type Motion3D } from "./skeleton3d.ts";

test("3D view: presets are reached smoothly (no jump) and the target clears; inertia decays to rest", () => {
  let v = { ...DEFAULT_VIEW3D };
  const m: Motion3D = { target: { ...VIEW_PRESETS.side }, vyaw: 0 };
  const first = stepView(v, m, 16);
  assert.ok(Math.abs(first.yaw - v.yaw) < Math.abs(VIEW_PRESETS.side.yaw - v.yaw) * 0.3, "eases, does not jump");
  for (let i = 0; i < 120; i++) v = stepView(v, m, 16);
  assert.ok(Math.abs(v.yaw - VIEW_PRESETS.side.yaw) < 0.01 && m.target === null);
  const spin: Motion3D = { target: null, vyaw: 0.05 };
  let w = { ...DEFAULT_VIEW3D };
  for (let i = 0; i < 200; i++) w = stepView(w, spin, 16);
  assert.ok(Math.abs(spin.vyaw) < 0.0006 && w.yaw > DEFAULT_VIEW3D.yaw);
});
