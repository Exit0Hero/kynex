import { test } from "node:test";
import assert from "node:assert/strict";
import { limitDisplayTrail } from "./display-trailing.ts";
import type { PoseFrame } from "@kynex/motion-experimental";

function pose(x: number): PoseFrame {
  return { t: 50, aspect: 4/3, image: Array.from({ length: 33 }, () =>
    ({ x, y: .4, z: 0, visibility: .95, presence: 1 })), world: [] };
}
test("only high-confidence same-frame distal drawing positions are bounded", () => {
  const d = pose(.4), checked = pose(.42), native = pose(.42);
  const before = structuredClone([d, checked, native]);
  const result = limitDisplayTrail(d, checked, native);
  for (const i of [15,16,27,28]) {
    assert.ok(Math.abs((.42 - result.image[i]!.x) * d.aspect - .01) < 1e-9);
  }
  assert.equal(result.image[25], d.image[25]);
  assert.deepEqual([d, checked, native], before);
  assert.equal(limitDisplayTrail(d, pose(.401), pose(.401)), d);
});
test("no interpolation toward stale, replaced, hidden or suspect observations", () => {
  const d = pose(.4), c = pose(.42);
  for (const n of [{ ...c, t: 51 }, { ...c, aspect: .75 }, pose(.43), { ...c, suspect: [15,16,27,28] }]) {
    assert.equal(limitDisplayTrail(d, c, n), d);
  }
  for (const patch of [{ presence: .1 }, { visibility: .7 }, { x: NaN }]) {
    const bad = pose(.42);
    Object.assign(bad.image[15]!, patch);
    assert.equal(limitDisplayTrail(d, bad, bad).image[15], d.image[15]);
  }
});
