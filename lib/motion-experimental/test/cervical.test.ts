import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { cervical, LM } from "../src/index.ts";
import { noiseOf, shoot, type Shot } from "./cervical-sim.ts";

// docs/cervical/2026-12-31-crom-spec.md. SIMULATED evidence only: known angles, perspective camera.
type Move = cervical.CervicalMovement;
interface Play { shot: (k: number) => Shot; face?: boolean; base?: Shot; reps?: number; fps?: number; config?: Partial<cervical.CervicalConfig>; extra?: Partial<cervical.CervicalExtra>; drop?: (k: number, i: number) => boolean; after?: (e: cervical.CervicalEngine, t: number) => void }
/** 3 s neutral, then repetitions: 1.5 s out, 0.6 s held, 1.5 s back, 0.6 s rest. k = 0..1 is how far into the movement. */
function play(movement: Move, p: Play) {
  const e = new cervical.CervicalEngine(cervical.cervicalConfig(movement, p.config));
  const fps = p.fps ?? 30, cycle = 4.2, total = 3 + cycle * (p.reps ?? 1);
  let t = 0;
  for (let i = 0; i / fps < total; i++) {
    t = (i * 1000) / fps;
    const s = i / fps - 3, c = s < 0 ? -1 : s % cycle;
    const x = c < 0 ? 0 : c < 1.5 ? c / 1.5 : c < 2.1 ? 1 : c < 3.6 ? 1 - (c - 2.1) / 1.5 : 0, k = 0.5 - Math.cos(Math.PI * x) / 2;
    const { frame, face } = shoot(t, { ...p.base, ...(s < 0 ? {} : p.shot(k)) });
    const gone = s >= 0 && p.drop?.(k, i);
    e.update(gone ? null : frame, { ...(p.face ? { head: gone ? null : cervical.headFromFaceMatrix(face) } : {}), ...p.extra }, t);
  }
  p.after?.(e, t);
  const r = e.results("2026-12-31T00:00:00.000Z");
  return { e, reps: e.repetitions, by: (d: cervical.CervicalDirection) => r.find((x) => x.direction === d)! };
}
const near = (got: number | null, want: number, tol: number, what: string) => assert.ok(got !== null && Math.abs(got - want) <= tol, `${what}: got ${got}, want ${want} within ${tol}`);
const lat = (roll: number, more: Shot = {}) => (k: number): Shot => ({ ...more, neck: { ...more.neck, roll: roll * k } });
const SIDE: Shot = { facing: 90 };

describe("cervical ROM: orientation maths", () => {
  test("angles survive the round trip, and the face matrix gives them back", () => {
    for (const roll of [-40, 0, 25]) for (const pitch of [-50, 0, 45]) for (const yaw of [-70, 0, 60]) {
      const a = cervical.toAngles(cervical.fromAngles({ roll, pitch, yaw }));
      near(a.roll, roll, 1e-6, "roll"); near(a.pitch, pitch, 1e-6, "pitch"); near(a.yaw, yaw, 1e-6, "yaw");
      const b = cervical.toAngles(cervical.headFromFaceMatrix(shoot(0, { neck: { roll, pitch, yaw } }).face)!);
      near(b.roll, roll, 1e-6, "face roll"); near(b.pitch, pitch, 1e-6, "face pitch"); near(b.yaw, yaw, 1e-6, "face yaw");
    }
  });
  test("neutral belongs on the right: the brief's order turns a pure head turn into side bend", () => {
    const { fromAngles: q, mul, inverse, toAngles } = cervical;
    const neutral = q({ roll: 0, pitch: 25, yaw: 0 }), relative = mul(q({ roll: 0, pitch: 0, yaw: 60 }), neutral);
    const ours = toAngles(mul(relative, inverse(neutral))), brief = toAngles(mul(inverse(neutral), relative));
    near(ours.yaw, 60, 1e-6, "turn"); near(ours.roll, 0, 1e-6, "no side bend");
    assert.ok(Math.abs(brief.roll) > 15, `the other order reads ${brief.roll.toFixed(1)} degrees of side bend`);
  });
});

for (const face of [false, true]) {
  describe(`cervical side bend (${face ? "3D with the face model" : "2D frontal"})`, () => {
    const method = face ? "3D_HEAD_TORSO" : "2D_FRONTAL";
    test("neutral head and torso: about 0", () => {
      const { e, reps } = play("lateral-flexion", { face, shot: () => ({}) });
      near(e.snapshot().angle, 0, 0.5, "neutral");
      assert.equal(reps.length, 0);
      assert.equal(e.snapshot().method, method);
    });
    test("30 degrees reads about 30, left and right named correctly", () => {
      near(play("lateral-flexion", { face, shot: lat(30) }).by("left").peakROMDegrees, 30, 3, "left");
      const r = play("lateral-flexion", { face, shot: lat(-30) });
      near(r.by("right").peakROMDegrees, 30, 3, "right");
      assert.equal(r.by("left").peakROMDegrees, null, "the other side has no number, not zero");
    });
    test("40 degree head tilt with 10 degree torso tilt reads about 30, and the torso is recorded", () => {
      const r = play("lateral-flexion", { face, shot: (k) => ({ neck: { roll: 30 * k }, torso: { roll: 10 * k } }) });
      near(r.by("left").peakROMDegrees, 30, 3, "ROM");
      near(r.by("left").torsoCompensationDegrees, 10, 2.5, "torso");
      assert.ok(r.reps[0]!.compensations.includes("torso-side-bend"));
    });
    test("a shrug of both shoulders without head tilt: no ROM, and it is seen", () => {
      const r = play("lateral-flexion", { face, shot: (k) => ({ shrug: { left: 0.05 * k, right: 0.05 * k } }) });
      assert.equal(r.reps.length, 0);
      const both = play("lateral-flexion", { face, shot: (k) => ({ neck: { roll: 25 * k }, shrug: { left: 0.06 * k, right: 0.06 * k } }) });
      assert.equal(both.by("left").shoulderCompensationDetected, true);
      const unseen = play("lateral-flexion", { face, base: { hide: [LM.leftHip, LM.rightHip] }, shot: lat(25, { hide: [LM.leftHip, LM.rightHip] }) });
      assert.equal(unseen.by("left").shoulderCompensationDetected, null, "without hips a shrug is unknown, not absent");
    });
    test("the whole body leaning, or the phone tilting: no ROM", () => {
      assert.equal(play("lateral-flexion", { face, shot: (k) => ({ torso: { roll: 25 * k } }) }).reps.length, 0);
      assert.equal(play("lateral-flexion", { face, shot: (k) => ({ cameraRoll: 15 * k }) }).reps.length, 0);
    });
    test("mirrored source: the correct side", () => {
      near(play("lateral-flexion", { face, base: { mirrored: true }, config: { mirroredSource: true }, shot: lat(30, { mirrored: true }) }).by("left").peakROMDegrees, 30, 3, "left");
    });
    test("a person whose resting head is tilted is measured from their own neutral", () => {
      const posture = { roll: 8, pitch: 6 };
      const r = play("lateral-flexion", { face, base: { posture }, shot: lat(20, { posture }) });
      near(r.by("left").peakROMDegrees, 20, 3, "ROM");
      near(r.by("left").neutralAngleDegrees, 8, 3, "neutral is reported separately");
    });
    test("a held stretch is not taken as neutral, unless the physio allows it for this person", () => {
      const held = { neck: { roll: -25 } };
      const r = play("lateral-flexion", { face, base: held, shot: (k) => ({ neck: { roll: -25 + 50 * k } }) });
      assert.equal(r.reps.length, 0);
      const e = new cervical.CervicalEngine(cervical.cervicalConfig("lateral-flexion")), own = new cervical.CervicalEngine(cervical.cervicalConfig("lateral-flexion", { neutralLimit: { roll: 30, pitch: 30, yaw: 20 } }));
      for (let i = 0; i < 100; i++) { const x = shoot(i * 33, held), extra = face ? { head: cervical.headFromFaceMatrix(x.face) } : {}; e.update(x.frame, extra); own.update(x.frame, extra); }
      assert.equal(e.snapshot().problem, "not-straight");
      assert.equal(own.snapshot().phase, "ready");
    });
    test("shallow and restricted movement: detected, measured, target not reached", () => {
      const r = play("lateral-flexion", { face, reps: 3, config: { target: { left: 35, right: 20 } }, shot: lat(25) }).by("left");
      assert.equal(r.detectedRepetitions, 3);
      assert.equal(r.completedRepetitions, 3);
      near(r.peakROMDegrees, 25, 3, "ROM");
      near(r.targetAchievementPercent, 71, 9, "share of the target");
      const small = play("lateral-flexion", { face, config: { startDeg: 5, completeDeg: 8, target: { left: 10 } }, shot: lat(10.5) });
      assert.equal(small.reps.length, 1);
      assert.equal(small.reps[0]!.completed, true, "a restricted person's own completion level");
      const shallow = play("lateral-flexion", { face, shot: lat(12) });
      assert.equal(shallow.by("left").detectedRepetitions, 1);
      assert.equal(shallow.by("left").completedRepetitions, 0);
      near(shallow.by("left").peakROMDegrees, 12, 3, "recorded although not completed");
    });
    test("an interruption gives no repetition and no number", () => {
      const r = play("lateral-flexion", { face, shot: lat(30), drop: (k) => k > 0.6 });
      assert.equal(r.reps.length, 0);
      assert.equal(r.by("left").peakROMDegrees, null);
      assert.equal(r.by("left").confidenceLevel, "unavailable");
      assert.equal(r.by("left").longitudinalComparisonEligible, false);
    });
    test("poor light lowers confidence and stops comparison over time", () => {
      const r = play("lateral-flexion", { face, shot: lat(30), extra: { light: "poor" } }).by("left");
      assert.equal(r.confidenceLevel, "low");
      assert.equal(r.longitudinalComparisonEligible, false);
      assert.ok(r.confidenceReasons.includes("poor-light"));
    });
    test("the camera moved: the neutral no longer applies, and it is never taken again by itself", () => {
      const r = play("lateral-flexion", { face, shot: lat(30), after: (e, t) => {
        for (let i = 1; i < 90; i++) { const x = shoot(t + i * 33, { distance: 2.2 }); e.update(x.frame, face ? { head: cervical.headFromFaceMatrix(x.face) } : {}, t + i * 33); }
      } });
      assert.equal(r.e.snapshot().phase, "calibration-invalid");
      assert.equal(r.by("left").calibrationValid, false);
      assert.equal(r.by("left").longitudinalComparisonEligible, false);
      near(r.by("left").peakROMDegrees, 30, 3, "what was measured before is kept");
      assert.equal(r.e.recalibrate(), true);
      assert.equal(r.e.snapshot().phase, "calibrating");
    });
  });
}

describe("cervical rotation, flexion and extension", () => {
  test("rotation left and right with the face model; unavailable without it", () => {
    for (const [yaw, d] of [[60, "left"], [-60, "right"]] as const) near(play("rotation", { face: true, shot: (k) => ({ neck: { yaw: yaw * k } }) }).by(d).peakROMDegrees, 60, 3, d);
    const flat = play("rotation", { shot: (k) => ({ neck: { yaw: 60 * k } }) });
    assert.equal(flat.e.snapshot().problem, "no-method");
    assert.equal(flat.by("left").measurementMethod, "UNAVAILABLE");
    assert.equal(flat.by("left").peakROMDegrees, null);
  });
  test("turning the whole body is not neck rotation; a shoulder turn along with it is recorded", () => {
    assert.equal(play("rotation", { face: true, shot: (k) => ({ torso: { yaw: 30 * k } }) }).reps.length, 0);
    const r = play("rotation", { face: true, shot: (k) => ({ neck: { yaw: 40 * k }, torso: { yaw: 20 * k } }) });
    near(r.by("left").peakROMDegrees, 40, 3, "ROM");
    assert.ok(r.reps[0]!.compensations.includes("torso-turn"));
  });
  test("extreme rotation where the face is lost: no invented number", () => {
    const r = play("rotation", { face: true, shot: (k) => ({ neck: { yaw: 85 * k } }), drop: (k) => k > 0.65 });
    assert.equal(r.by("left").peakROMDegrees, null);
  });
  for (const face of [false, true]) test(`flexion and extension, ${face ? "3D from the front" : "2D from the side"}: size and direction`, () => {
    const base = face ? {} : SIDE;
    for (const facing of face ? [0] : [90, -90]) {
      near(play("flexion-extension", { face, base: { ...base, facing }, shot: (k) => ({ facing, neck: { pitch: 40 * k } }) }).by("flexion").peakROMDegrees, 40, 3, `flexion ${facing}`);
      near(play("flexion-extension", { face, base: { ...base, facing }, shot: (k) => ({ facing, neck: { pitch: -40 * k } }) }).by("extension").peakROMDegrees, 40, 3, `extension ${facing}`);
    }
  });
  test("bending the whole trunk forward is not neck flexion, but is recorded beside a real one", () => {
    for (const face of [false, true]) {
      const facing = face ? 0 : 90;
      assert.equal(play("flexion-extension", { face, base: { facing }, shot: (k) => ({ facing, torso: { pitch: 30 * k } }) }).reps.length, 0, `face ${face}`);
      const r = play("flexion-extension", { face, base: { facing }, shot: (k) => ({ facing, neck: { pitch: 25 * k }, torso: { pitch: 15 * k } }) });
      near(r.by("flexion").peakROMDegrees, 25, 3, "ROM");
      assert.ok(r.reps[0]!.compensations.includes("torso-forward"));
    }
  });
  test("pushing the head forward is not flexion; from the side it is seen", () => {
    assert.equal(play("flexion-extension", { base: SIDE, shot: (k) => ({ facing: 90, forward: 0.08 * k }) }).reps.length, 0);
    const r = play("flexion-extension", { base: SIDE, shot: (k) => ({ facing: 90, forward: 0.08 * k, neck: { pitch: 20 * k } }) });
    assert.ok(r.reps[0]!.compensations.includes("head-forward"));
  });
  test("flexion from the front without hips: at most low confidence", () => {
    const hide = [LM.leftHip, LM.rightHip];
    const r = play("flexion-extension", { face: true, base: { hide }, shot: (k) => ({ hide, neck: { pitch: 35 * k } }) }).by("flexion");
    assert.equal(r.confidenceLevel, "low");
    assert.equal(r.torsoCompensationDegrees === null || Math.abs(r.torsoCompensationDegrees) < 1, true);
  });
  test("combined movement: separate parts, and an exercise may allow it", () => {
    const shot = (k: number): Shot => ({ neck: { roll: 25 * k, yaw: 30 * k, pitch: 10 * k } });
    const r = play("lateral-flexion", { face: true, shot }).reps[0]!;
    near(r.romDegrees, 25, 3, "side bend"); near(r.compensation.offAxis.yaw!, 30, 4, "turn"); near(r.compensation.offAxis.pitch!, 10, 3, "nod");
    assert.ok(r.compensations.includes("neck-rotation"));
    const allowed = play("lateral-flexion", { face: true, shot, config: { limits: { ...cervical.DEFAULT_LIMITS, offAxis: null } } }).reps[0]!;
    assert.ok(!allowed.compensations.includes("neck-rotation"));
    near(allowed.compensation.offAxis.yaw!, 30, 4, "still recorded");
  });
  test("a turned head lowers the confidence of a flat side bend", () => {
    const r = play("lateral-flexion", { shot: (k) => ({ neck: { roll: 25 * k, yaw: 40 * k } }) }).by("left");
    assert.ok(["low", "unavailable"].includes(r.confidenceLevel), r.confidenceLevel);
  });
  test("only the side bend with the face model may be compared over time", () => {
    const good = play("lateral-flexion", { face: true, shot: lat(30) }).by("left");
    assert.equal(good.confidenceLevel, "high", good.confidenceReasons.join());
    assert.equal(good.longitudinalComparisonEligible, true);
    for (const r of [play("lateral-flexion", { shot: lat(30) }).by("left"), play("rotation", { face: true, shot: (k) => ({ neck: { yaw: 50 * k } }) }).by("left"), play("flexion-extension", { face: true, shot: (k) => ({ neck: { pitch: 30 * k } }) }).by("flexion"), play("flexion-extension", { base: SIDE, shot: (k) => ({ facing: 90, neck: { pitch: 30 * k } }) }).by("flexion")]) {
      assert.notEqual(r.peakROMDegrees, null);
      assert.equal(r.confidenceLevel, "low");
      assert.equal(r.longitudinalComparisonEligible, false);
    }
  });
  test("a slow phone, face model on every fifth picture at 20 a second: same answer", () => {
    const e = new cervical.CervicalEngine(cervical.cervicalConfig("lateral-flexion"));
    for (let i = 0; i < 20 * 14; i++) {
      const s = i / 20 - 4, x = s < 0 ? 0 : Math.max(0, 1 - Math.abs((s % 5) - 2) / 2), got = shoot(i * 50, { neck: { roll: 30 * Math.min(1, x * 1.3) } });
      e.update(got.frame, i % 5 ? {} : { head: cervical.headFromFaceMatrix(got.face) });
    }
    assert.equal(e.repetitions.length, 2);
    for (const r of e.repetitions) near(r.romDegrees, 30, 3, "ROM");
  });
  test("a very slow phone still waits for the face model instead of settling for the ear line", () => {
    const e = new cervical.CervicalEngine(cervical.cervicalConfig("lateral-flexion"));
    for (let i = 0; i < 60; i++) { const got = shoot(i * 90); e.update(got.frame, i % 5 ? {} : { head: cervical.headFromFaceMatrix(got.face) }); }
    assert.notEqual(e.snapshot().method, "2D_FRONTAL");
  });
  test("part of the face hidden: unavailable, never a guess", () => {
    const hide = [LM.leftEar];
    assert.equal(play("lateral-flexion", { base: { hide }, shot: lat(30, { hide }) }).by("left").peakROMDegrees, null);
  });
  test("hold, speed and the prescribed maximum are separate answers", () => {
    const r = play("lateral-flexion", { face: true, shot: lat(40), config: { maxDeg: 35, holdMs: 5000, maxSpeed: 20 } }).reps[0]!;
    assert.equal(r.aboveMaximum, true);
    assert.equal(r.completed, false, "not held long enough");
    assert.equal(r.tooFast, true);
    near(r.romDegrees, 40, 3, "ROM is reported all the same");
  });
  test("a new neutral is refused in the middle of a repetition", () => {
    const e = new cervical.CervicalEngine(cervical.cervicalConfig("lateral-flexion"));
    for (let i = 0; i < 130; i++) e.update(shoot(i * 33, { neck: { roll: i < 90 ? 0 : Math.min(25, i - 90) } }).frame);
    assert.equal(e.snapshot().phase, "moving");
    assert.equal(e.recalibrate(), false);
  });
});

test("C1: known angles through a perspective camera, noise included: mean error <= 3, 95th percentile <= 5", (t) => {
  const groups: Record<string, number[]> = {};
  let seed = 1;
  const run = (name: string, movement: Move, face: boolean, angle: number, dir: cervical.CervicalDirection, shot: (k: number) => Shot, base: Shot) => {
    const noise = noiseOf(seed++, 0.0008);
    // Start at 4 degrees: this measures the error, not the 8-degree start setting.
    const got = play(movement, { face, config: { startDeg: 4, returnDeg: 3 }, base: { ...base, noise }, shot: (k) => ({ ...base, ...shot(k), noise }) }).by(dir).peakROMDegrees;
    assert.notEqual(got, null, `${name} ${angle}`);
    (groups[name] ??= []).push(Math.abs(got! - angle));
  };
  for (const distance of [0.7, 1.4, 2.5]) for (const cameraRoll of [-6, 0, 6]) for (const a of [10, 20, 30, 40]) for (const s of [1, -1]) {
    const base = { distance, cameraRoll };
    for (const face of [false, true]) run(face ? "3D side bend" : "2D side bend", "lateral-flexion", face, a, s > 0 ? "left" : "right", (k) => ({ neck: { roll: a * s * k } }), base);
    run("3D rotation", "rotation", true, a * 1.75, s > 0 ? "left" : "right", (k) => ({ neck: { yaw: a * 1.75 * s * k } }), base);
    run("3D flexion/extension", "flexion-extension", true, a, s > 0 ? "flexion" : "extension", (k) => ({ neck: { pitch: a * s * k } }), base);
    if (distance > 1) run("2D side view flexion/extension", "flexion-extension", false, a, s > 0 ? "flexion" : "extension", (k) => ({ neck: { pitch: a * s * k } }), { ...base, facing: 80 });
  }
  for (const [name, e] of Object.entries(groups)) {
    e.sort((x, y) => x - y);
    const mae = e.reduce((x, y) => x + y, 0) / e.length, p95 = e[Math.ceil(e.length * 0.95) - 1]!;
    t.diagnostic(`${name}: n ${e.length}, mean ${mae.toFixed(2)}, 95th ${p95.toFixed(2)}, worst ${e.at(-1)!.toFixed(2)}`);
    assert.ok(mae <= 3 && p95 <= 5, `${name}: mean ${mae.toFixed(2)}, 95th ${p95.toFixed(2)}`);
  }
});
