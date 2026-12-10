import assert from "node:assert/strict";
import { test } from "node:test";
import { anatomicalProxies } from "../src/anatomy.ts";
import { viewOf } from "../src/view.ts";
import { makeFrame, type PoseParams } from "./synthetic.ts";

const get = (o: PoseParams, name: string) => {
  const f = makeFrame(0, o); const v = viewOf(f);
  return anatomicalProxies(f, { view: v.raw, rollDeg: v.rollDeg }).find((p) => p.name === name)!;
};

test("3D proxies recover the synthetic geometry (knee flexion, shoulder elevation, trunk lean) in any view", () => {
  for (const turn of [0, 45, 85]) {
    assert.ok(Math.abs(get({ kneeFlex: 60, turn }, "left knee flexion").value! - 60) < 3, `knee @${turn}`);
    assert.ok(Math.abs(get({ abdL: 90, turn }, "left shoulder elevation proxy").value! - 90) < 5, `abduction @${turn}`);
    assert.ok(Math.abs(get({ trunkFwd: 30, turn }, "trunk inclination (3D, from vertical)").value! - 30) < 4, `trunk @${turn}`);
  }
});

test("view-dependent proxies are flagged not observable in the wrong view, with a reason (never silently substituted)", () => {
  const front = get({}, "left ankle dorsiflexion proxy"), side = get({ turn: 85 }, "left ankle dorsiflexion proxy");
  assert.equal(front.observable, false); assert.match(front.reason!, /side view/);
  assert.equal(side.observable, true);
  assert.equal(get({ turn: 85 }, "left knee alignment (frontal, 2D)").observable, false);
  assert.equal(get({}, "left knee alignment (frontal, 2D)").observable, true);
  assert.equal(get({}, "lateral trunk shift (2D, torso lengths)").source, "image-2d");
});

test("asymmetry from paired proxies; unobserved joints -> value null, not estimated", () => {
  assert.ok(Math.abs(get({ kneeFlex: 60, kneeFlexR: 40 }, "knee flexion asymmetry (L - R)").value! - 20) < 4);
  const f = makeFrame(0, { kneeFlex: 60 });
  const hidden = { ...f, image: f.image.map((p, i) => (i === 25 ? { ...p, visibility: 0.1 } : p)) };
  const p = anatomicalProxies(hidden, null);
  assert.equal(p.find((x) => x.name === "left knee flexion")!.value, null);
  assert.equal(p.find((x) => x.name === "knee flexion asymmetry (L - R)")!.value, null);
});

test("lateral trunk lean shows in the frontal 2D shift proxy; facing the camera the rotation proxy is ~0", () => {
  assert.ok(Math.abs(get({ trunkSide: 20 }, "lateral trunk shift (2D, torso lengths)").value!) > 0.2);
  assert.ok(Math.abs(get({}, "lateral trunk shift (2D, torso lengths)").value!) < 0.05);
  assert.ok(Math.abs(get({}, "shoulder-pelvis rotation proxy (3D)").value!) < 2);
});

test("pelvic tilt is the hip line's tilt, folded to [-90, 90]: ~0 for a level pelvis facing the camera", () => {
  assert.ok(Math.abs(get({}, "pelvic tilt proxy (frontal, 2D)").value!) < 3, String(get({}, "pelvic tilt proxy (frontal, 2D)").value));
});
