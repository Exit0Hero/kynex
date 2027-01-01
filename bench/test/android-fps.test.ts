import assert from "node:assert/strict";
import { test } from "node:test";
import { part, type RunData } from "../android-fps/analyse.ts";
import { makeFrame } from "../../lib/motion-experimental/test/synthetic.ts";

/** A made-up session in the tool's own format: proves the reader works, says nothing about a phone. */
function fake(rate: number, squats: number): RunData {
  const t0 = 100_000, frames: RunData["frames"] = [], sensor: number[][] = [], total = 23 + squats * 4 + 5;
  for (let i = 0; i < total * rate; i++) {
    const s = i / rate, t = t0 + (i * 1000) / rate, u = s - 24, flex = u > 0 && u < squats * 4 ? 50 * (1 - Math.cos((2 * Math.PI * u) / 4)) : 0;
    const p = makeFrame(t, { kneeFlex: flex } as never) as any, pf = [t, p.aspect ?? 0.75];
    // the made-up person stands with the ankles at 0.93 of the height, which the start rule rightly refuses: move them up
    for (const l of p.image) pf.push(l.x, l.y - 0.1, l.z, l.visibility ?? 1, l.presence ?? 1);
    for (const l of p.world) pf.push(l.x, l.y, l.z, l.visibility ?? 1);
    frames.push({ start: t, sensor: t - 20, prepMs: 5, modelMs: 20, lateMs: 45, light: 120, pf });
    sensor.push([t - 20, 12, 100]);
  }
  return { setting: "fixed30", script: "movement-normal", frames, sensor, heat: [], cues: [[t0, "still"], [t0 + 15000, "ready"], [t0 + 23000, "squat"], [t0 + 23000 + squats * 4000 + 4000, "rest"]] };
}

test("camera rate reader: rate, delay and squat count come out of the tool's format", () => {
  for (const rate of [20, 30]) {
    const p = part(fake(rate, 6));
    assert.ok(Math.abs(p.newPerS - rate) < 0.1, `${p.newPerS}`);
    assert.equal(p.late95, 45);
    assert.equal(p.lostPct, 0);
    assert.equal(p.squat!.full, 6);
    assert.equal(p.calf, null);
  }
});
