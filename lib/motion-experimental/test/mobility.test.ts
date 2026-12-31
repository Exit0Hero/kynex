import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { LM, mobility, type Point3, type PoseFrame } from "../src/index.ts";

// Pass marks M1-M6: docs/mobility/2026-12-31-mobility-baseline-design.md. SIMULATED evidence only.
type Side = "left" | "right";
interface Pose { neck?: number; arm?: number; bend?: number; ankle?: number; knee?: number; heel?: number; look?: number; ears?: number; roll?: number; uneven?: number; rise?: number }
const R = Math.PI / 180, ASPECT = 9 / 16;
const polar = (o: { x: number; y: number }, deg: number, len: number, dir: number) => ({ x: o.x + Math.sin(deg * R) * len * dir, y: o.y + Math.cos(deg * R) * len });

/** A body drawn in square units (picture height = 1). Side view: `near` faces the camera; dir is the way it faces. */
function frame(t: number, view: "front" | "side", p: Pose, near: Side = "right", o: { noise?: () => number; hide?: number[] } = {}): PoseFrame {
  const pts = new Map<number, { x: number; y: number; z: number }>();
  const put = (i: number, q: { x: number; y: number }, z = 0) => pts.set(i, { ...q, z });
  if (view === "front") {
    const cx = 0.28;
    for (const [s, k] of [["left", 1], ["right", -1]] as const) {
      const un = (p.uneven ?? 0) * R; // positive: the patient's left shoulder is lower
      put(LM[`${s}Shoulder`], { x: cx + Math.cos(un) * 0.08 * k, y: 0.3 + Math.sin(un) * 0.08 * k - (p.rise ?? 0) });
      put(LM[`${s}Elbow`], { x: cx + 0.1 * k, y: 0.43 });
      put(LM[`${s}Wrist`], { x: cx + 0.1 * k, y: 0.55 });
      put(LM[`${s}Hip`], { x: cx + 0.05 * k, y: 0.55 });
      put(LM[`${s}Knee`], { x: cx + 0.05 * k, y: 0.73 });
      put(LM[`${s}Ankle`], { x: cx + 0.05 * k, y: 0.9 });
      // The head turns about the base of the neck, 0.15 shoulder widths above the shoulder line (protocol 2).
      const lean = (p.neck ?? 0) * R; // positive: toward the patient's left (picture right)
      const c = { x: cx + Math.sin(lean) * 0.1, y: 0.3 - 0.024 - Math.cos(lean) * 0.1 };
      const n = (p.ears ?? p.neck ?? 0) * R;
      put(LM[`${s}Ear`], { x: c.x + Math.cos(n) * 0.04 * k, y: c.y + Math.sin(n) * 0.04 * k });
      put(LM.nose, { x: c.x + (p.look ?? 0) * 0.04 * Math.cos(n), y: c.y + (p.look ?? 0) * 0.04 * Math.sin(n) });
    }
  } else {
    const dir = near === "right" ? 1 : -1;
    const ankle = { x: 0.28, y: 0.9 };
    const knee = { x: ankle.x + Math.sin((p.ankle ?? 0) * R) * 0.18 * dir, y: ankle.y - Math.cos((p.ankle ?? 0) * R) * 0.18 };
    const thigh = -(p.knee ?? 0) + (p.ankle ?? 0); // lean of the thigh; a bent knee puts the hip behind it
    const hip = { x: knee.x + Math.sin(thigh * R) * 0.18 * dir, y: knee.y - Math.cos(thigh * R) * 0.18 };
    const trunk = thigh + (p.bend ?? 0);
    const sh = { x: hip.x + Math.sin(trunk * R) * 0.25 * dir, y: hip.y - Math.cos(trunk * R) * 0.25 };
    const elbow = polar(sh, (p.arm ?? 0) - trunk, 0.13, dir);
    const foot = (p.heel ?? 0) * R;
    for (const s of ["left", "right"] as const) {
      const z = s === near ? -0.15 : 0.15;
      put(LM[`${s}Ankle`], ankle, z); put(LM[`${s}Knee`], knee, z); put(LM[`${s}Hip`], hip, z); put(LM[`${s}Shoulder`], sh, z);
      put(LM[`${s}Elbow`], elbow, z); put(LM[`${s}Wrist`], polar(sh, (p.arm ?? 0) - trunk, 0.25, dir), z);
      const toe = { x: ankle.x + 0.07 * dir, y: 0.93 };
      put(LM[`${s}FootIndex`], toe, z);
      put(LM[`${s}Heel`], { x: toe.x - Math.cos(foot) * 0.1 * dir, y: toe.y - Math.sin(foot) * 0.1 }, z);
      put(LM[`${s}Ear`], { x: sh.x, y: sh.y - 0.1 }, z);
    }
    put(LM.nose, { x: sh.x + 0.05 * dir, y: sh.y - 0.1 });
  }
  if (p.roll) for (const q of pts.values()) { // the whole picture turned, as with a tilted phone
    const a = p.roll * R, x = q.x - 0.28, y = q.y - 0.5;
    q.x = 0.28 + x * Math.cos(a) - y * Math.sin(a);
    q.y = 0.5 + x * Math.sin(a) + y * Math.cos(a);
  }
  const image: Point3[] = [], world: Point3[] = [];
  for (let i = 0; i < 33; i++) {
    const q = pts.get(i);
    const n = o.noise ?? (() => 0);
    image.push(q ? { x: (q.x + n()) / ASPECT, y: q.y + n(), z: q.z, visibility: o.hide?.includes(i) ? 0 : 0.95 } : { x: 0, y: 0, z: 0, visibility: 0 });
    // World: for a side view left and right differ in depth, for a front view across the picture.
    world.push(q ? { x: view === "front" ? q.x - 0.28 : 0, y: q.y - 0.55, z: q.z, visibility: 0.95 } : { x: 0, y: 0, z: 0, visibility: 0 });
  }
  return { t, image, world, aspect: ASPECT };
}
function rng(seed: number) {
  let a = seed;
  const u = () => ((a = (a * 1664525 + 1013904223) % 4294967296), (a + 0.5) / 4294967296);
  return () => Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u());
}

const KEY = { neck: "neck", shoulder: "arm", hip: "bend", ankle: "ankle" } as const;
interface Run { fps?: number; peak: number; tries?: number; near?: Side; extra?: (deg: number) => Pose; o?: (deg: number, i: number) => { noise?: () => number; hide?: number[] }; spike?: number }
/** Still 1.5 s (neck 2.6 s: shoulders first, then the head), then tries: 1.5 s up, 0.6 s held, 1.5 s down, 0.7 s still. */
function run(step: mobility.MobilityStep, r: Run) {
  const m = new mobility.MobilityMeasurer(step);
  const fps = r.fps ?? 30, view = step.joint === "neck" ? "front" : "side";
  const lead = step.joint === "neck" ? 2.6 : 1.5;
  const cycle = 4.3, total = lead + cycle * (r.tries ?? 3);
  const blocks = new Set<string>();
  for (let i = 0; i / fps < total; i++) {
    const s = i / fps - lead, c = s < 0 ? -1 : s % cycle;
    const k = c < 0 ? 0 : c < 1.5 ? c / 1.5 : c < 2.1 ? 1 : c < 3.6 ? 1 - (c - 2.1) / 1.5 : 0;
    let deg = r.peak * (0.5 - Math.cos(Math.PI * k) / 2);
    const spiked = r.spike && c >= 1.8 && c < 1.8 + 1 / fps;
    if (spiked) deg += r.spike!;
    const f = frame((i * 1000) / fps, view, { [KEY[step.joint]]: deg, ...r.extra?.(deg) }, r.near ?? step.side ?? "right", r.o?.(deg, i));
    const live = m.update(f);
    if (live.block) blocks.add(live.block);
  }
  return { m, blocks };
}
const near = (got: number | null, want: number, tol: number, what: string) => assert.ok(got !== null && Math.abs(got - want) <= tol, `${what}: got ${got}, want ${want} within ${tol}`);

const CASES: [mobility.MobilityStep, number][] = [
  [{ joint: "shoulder", side: "left" }, 150],
  [{ joint: "shoulder", side: "right" }, 165],
  [{ joint: "hip", side: null }, 95],
  [{ joint: "ankle", side: "left" }, 34],
  [{ joint: "ankle", side: "right" }, 28],
];

describe("mobility measurement (simulated)", () => {
  for (const fps of [15, 30]) {
    test(`M1: clean movements read within 2 degrees at ${fps} frames a second, three tries each`, () => {
      for (const [step, peak] of CASES) {
        const { m } = run(step, { peak, fps });
        near(m.best(step.side), peak, 2, `${step.joint} ${step.side}`);
        assert.equal(m.snapshot().phase, "done", step.joint);
        assert.equal(m.snapshot().tries.length, 3);
      }
      for (const sign of [1, -1]) {
        const { m } = run({ joint: "neck", side: null }, { peak: 38 * sign, fps });
        near(m.best(sign > 0 ? "left" : "right"), 38, 2, "neck");
        assert.equal(m.best(sign > 0 ? "right" : "left"), null, "the side not moved has no number");
        assert.notEqual(m.snapshot().phase, "done", "both sides are needed");
      }
    });
  }
  test("M2: landmark noise (0.3 % of the picture height) stays within 6 degrees", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const n = rng(seed);
      const o = () => ({ noise: () => n() * 0.003 });
      for (const [step, peak] of CASES) near(run(step, { peak, o }).m.best(step.side), peak, 6, `${step.joint} seed ${seed}`);
      near(run({ joint: "neck", side: null }, { peak: 38, o }).m.best("left"), 38, 6, `neck seed ${seed}`);
    }
  });
  test("M3: a single-frame jump does not raise the result", () => {
    for (const [step, peak] of CASES) near(run(step, { peak, spike: 30 }).m.best(step.side), peak, 2, step.joint);
    near(run({ joint: "neck", side: null }, { peak: 38, spike: 30 }).m.best("left"), 38, 2, "neck");
  });
  test("M4: a needed joint hidden near the top gives no number", () => {
    const hide: Record<string, number[]> = { shoulder: [LM.leftElbow, LM.rightElbow], hip: [LM.leftShoulder, LM.rightShoulder], ankle: [LM.leftKnee, LM.rightKnee], neck: [LM.leftShoulder] };
    for (const [step, peak] of [...CASES, [{ joint: "neck", side: null }, 38] as [mobility.MobilityStep, number]]) {
      const { m, blocks } = run(step, { peak, o: (deg) => (deg > peak * 0.7 ? { hide: hide[step.joint] } : {}) });
      assert.equal(m.best(step.joint === "neck" ? "left" : step.side), null, step.joint);
      assert.ok(blocks.has("not-seen"));
      assert.ok(m.snapshot().missed >= 1);
    }
  });
  test("M5: the wrong view, side, bent knees or a lifted heel give no number, and say why", () => {
    const wrongSide = run({ joint: "shoulder", side: "left" }, { peak: 150, near: "right" });
    assert.equal(wrongSide.m.best("left"), null);
    assert.ok(wrongSide.blocks.has("other-side"));
    const knees = run({ joint: "hip", side: null }, { peak: 95, extra: (d) => ({ knee: d * 0.6 }) });
    assert.equal(knees.m.best(null), null);
    assert.ok(knees.blocks.has("knees-bent"));
    const heel = run({ joint: "ankle", side: "left" }, { peak: 34, extra: (d) => ({ heel: d * 0.8 }) });
    assert.equal(heel.m.best("left"), null);
    assert.ok(heel.blocks.has("heel-up"));
    for (const [joint, view, want] of [["shoulder", "front", "turn-side"], ["neck", "side", "face-camera"]] as const) {
      const m = new mobility.MobilityMeasurer({ joint, side: joint === "neck" ? null : "left" });
      let l = m.snapshot();
      for (let i = 0; i < 60; i++) l = m.update(frame(i * 33, view, {}, "left"));
      assert.equal(l.block, want);
      assert.equal(l.angle, null);
    }
  });
  test("M8 (added after the replay of real clips): turning the head is not a side bend", () => {
    const { m, blocks } = run({ joint: "neck", side: null }, { peak: 30, extra: (d) => ({ look: d / 20 }) });
    assert.equal(m.best("left"), null);
    assert.ok(blocks.has("head-turned"));
  });
  test("a head already tilted is not taken as the start position", () => {
    for (const [tilted, want] of [[12, "stand-straight"], [3, null]] as const) {
      const m = new mobility.MobilityMeasurer({ joint: "neck", side: null });
      let l = m.snapshot();
      for (let i = 0; i < 90; i++) l = m.update(frame(i * 33, "front", { neck: tilted }));
      assert.equal(l.block, want);
      assert.equal(l.phase, want ? "placing" : "ready");
    }
  });
  test("protocol 2: the neck is a lever on the shoulder line, not the slope of the face", () => {
    const tilted = run({ joint: "neck", side: null }, { peak: 0, extra: (_d) => ({ neck: 0, ears: 25 }) });
    assert.equal(tilted.m.snapshot().tries.length, 0, "ears that slope while the neck stays upright are not a neck movement");
    near(run({ joint: "neck", side: null }, { peak: 35, extra: () => ({ ears: 5 }) }).m.best("left"), 35, 2, "neck moves, face stays level");
  });
  test("a tilted or slowly turning phone does not change the neck result", () => {
    near(run({ joint: "neck", side: null }, { peak: 35, extra: () => ({ roll: 8 }) }).m.best("left"), 35, 2, "tilted phone");
    near(run({ joint: "neck", side: null }, { peak: 35, extra: (d) => ({ roll: d / 5 }) }).m.best("left"), 35, 2, "turning phone");
  });
  test("a lost try says why, and shoulders that tip along do not count", () => {
    const { m, blocks } = run({ joint: "neck", side: null }, { peak: 35, extra: (d) => ({ roll: d * 0.8 }) });
    assert.equal(m.best("left"), null);
    assert.ok(blocks.has("shoulders-still"));
    assert.equal(m.snapshot().lost[0], "shoulders-still");
    const uneven = new mobility.MobilityMeasurer({ joint: "neck", side: null });
    let l = uneven.snapshot();
    for (let i = 0; i < 40; i++) l = uneven.update(frame(i * 33, "front", { roll: 36 }));
    assert.equal(l.block, "shoulders-level");
  });
  /** Largest angle, warnings and lost tries when the shoulders do something during three 35 degree bends. */
  const along = (extra: (deg: number) => Pose) => {
    const step = { joint: "neck", side: null } as const, m = new mobility.MobilityMeasurer(step);
    let warned = 0, after = false;
    for (let i = 0; i < 30 * 15.5; i++) {
      const s = i / 30 - 2.6, c = s < 0 ? -1 : s % 4.3, k = c < 0 ? 0 : c < 1.5 ? c / 1.5 : c < 2.1 ? 1 : c < 3.6 ? 1 - (c - 2.1) / 1.5 : 0, deg = 35 * (0.5 - Math.cos(Math.PI * k) / 2);
      const l = m.update(frame((i * 1000) / 30, "front", { neck: deg, ...extra(deg) }));
      if (l.shouldersMoving) warned++;
      after = l.shouldersMoving;
    }
    return { best: m.best("left"), warned, after, tries: m.snapshot().tries.length, lost: m.snapshot().lost };
  };
  test("protocol 4: a little shoulder movement is taken out of the angle, without a warning", () => {
    const still = along(() => ({}));
    assert.deepEqual([still.warned, still.tries], [0, 3]);
    // Shoulders tilting 5 degrees along with a head 35 degrees from upright: the neck itself did 30.
    const tilt = along((d) => ({ uneven: d / 7 }));
    near(tilt.best, 30, 2, "tilt");
    assert.equal(tilt.warned, 0);
    const lift = along((d) => ({ rise: (d / 35) * 0.014 }));
    near(lift.best, 35, 5, "lift");
    assert.equal(lift.warned, 0);
  });
  test("protocol 4: shoulders moving too much bring the warning at once; it goes when they are back", () => {
    for (const extra of [(d: number) => ({ uneven: d / 3.5 }), (d: number) => ({ rise: (d / 35) * 0.028 })]) {
      const r = along(extra);
      assert.ok(r.warned > 20, `warned on ${r.warned} pictures`);
      assert.equal(r.after, false);
      assert.equal(r.tries, 3, "still counted: this much is taken out of the angle");
    }
    near(along((d) => ({ rise: (d / 35) * 0.028 })).best, 35, 6, "lifted shoulders do not add to the neck");
  });
  test("protocol 4: far too much does not count, and says why", () => {
    for (const extra of [(d: number) => ({ uneven: d / 1.9 }), (d: number) => ({ rise: (d / 35) * 0.06 })]) {
      const r = along(extra);
      assert.equal(r.tries, 0);
      assert.equal(r.lost[0], "shoulders-still");
      assert.ok(r.warned > 0);
    }
  });
  test("protocol 4: a phone moving in the hand is not shoulder movement", () => {
    const m = new mobility.MobilityMeasurer({ joint: "neck", side: null });
    for (let i = 0; i < 300; i++) {
      const f = frame(i * 33, "front", { roll: i < 90 ? 0 : Math.min(9, (i - 90) / 20) });
      for (const p of f.image) { p.y += i < 90 ? 0 : 0.05 * Math.sin(i / 20); }
      assert.equal(m.update(f).shouldersMoving, false);
    }
  });
  test("protocol 3: uneven shoulders are learned as they are and do not change the neck result", () => {
    for (const uneven of [-12, -6, 6, 12]) {
      const { m, blocks } = run({ joint: "neck", side: null }, { peak: 35, extra: () => ({ uneven }) });
      near(m.best("left"), 35, 2, `shoulders ${uneven}`);
      assert.equal(blocks.size, 0, "nobody is told to level their shoulders");
    }
  });
  test("protocol 3: a shoulder outside the picture is never used to learn the line", () => {
    const m = new mobility.MobilityMeasurer({ joint: "neck", side: null });
    for (let i = 0; i < 90; i++) {
      const f = frame(i * 33, "front", {});
      for (const p of f.image) p.x += 0.4;
      m.update(f);
    }
    assert.equal(m.snapshot().block, "not-seen");
    assert.equal(m.snapshot().setup, "shoulders");
  });
  test("protocol 3: the shoulders are learned first, and only once they are steady", () => {
    const m = new mobility.MobilityMeasurer({ joint: "neck", side: null });
    let t = 0;
    for (; t < 3000; t += 33) m.update(frame(t, "front", { uneven: 10 * Math.sin(t / 250) }));
    assert.equal(m.snapshot().setup, "shoulders", "rocking shoulders are not a steady line");
    const seen: (string | null)[] = [];
    for (const end = t + 3000; t < end; t += 33) {
      const l = m.update(frame(t, "front", { uneven: 5 }));
      assert.ok(l.hold >= 0 && l.hold <= 1);
      if (seen.at(-1) !== l.setup) seen.push(l.setup);
    }
    assert.deepEqual(seen, ["shoulders", "head", null]);
  });
  test("M6: an arm past vertical reads above 180", () => {
    near(run({ joint: "shoulder", side: "left" }, { peak: 205 }).m.best("left"), 205, 2, "past vertical");
  });
  test("nobody in view: nothing is measured, and a long absence needs a fresh start", () => {
    const m = new mobility.MobilityMeasurer({ joint: "neck", side: null });
    assert.equal(m.update(null, 0).block, "no-person");
    for (let i = 0; i < 80; i++) m.update(frame(i * 33, "front", {}));
    assert.equal(m.snapshot().phase, "ready");
    m.update(null, 2700);
    assert.equal(m.update(null, 7000).phase, "placing");
    assert.equal(m.snapshot().setup, "shoulders", "the shoulder line is learned again too");
  });
  test("the forward bend is in the list only when allowed", () => {
    assert.ok(!mobility.mobilitySteps(false).some((s) => s.joint === "hip"));
    assert.equal(mobility.mobilitySteps(true).filter((s) => s.joint === "hip").length, 1);
  });
});
