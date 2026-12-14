/**
 * Frozen criteria RQ1-RQ16: docs/camera-evidence/2026-12-13_person-reacquisition-criteria.md (SIMULATED frames).
 * Spatial continuity + body-size plausibility only: no identity recognition is involved or claimed.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { SubjectContinuity } from "./subject-continuity.ts";
import { ExerciseTracker, getExercise } from "@kynex/motion-experimental";
import { makeFrame, wave } from "../../../../lib/motion-experimental/test/synthetic.ts";

type P = { x: number; y: number; z: number; visibility: number; presence: number };
type F = { t: number; aspect: number; image: P[]; world: { x: number; y: number; z: number; visibility: number }[]; who?: string };
/** A person: image centre (cx, cy), image torso length `scale`; `body` = real body size (1 = patient), `lying` rotates. */
function person(t: number, cx: number, cy: number, scale: number, who: string, body = 1, lying = false): F {
  const image: P[] = Array.from({ length: 33 }, () => ({ x: cx, y: cy, z: 0, visibility: 0.9, presence: 0.9 }));
  const world = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, visibility: 0.9 }));
  const hw = scale * 0.34, hh = scale * 0.24; // shoulder / hip half-widths in torso lengths
  const pts = [[11, -hw, -scale / 2], [12, hw, -scale / 2], [23, -hh, scale / 2], [24, hh, scale / 2]] as const;
  for (const [i, dx, dy] of pts) {
    const [ix, iy] = lying ? [dy, dx] : [dx, dy];
    image[i] = { x: cx + ix, y: cy + iy, z: 0, visibility: 0.9, presence: 0.9 };
    const m = 0.48 * body / scale; // metres per image unit for this body
    const [wx, wy] = lying ? [dy * m, dx * m] : [dx * m, dy * m];
    world[i] = { x: wx, y: wy, z: 0, visibility: 0.9 };
  }
  return { t, aspect: 1, image, world, who };
}
const STEP = 66; // ~15 poses per second
function runSeq(g: SubjectContinuity, seq: (t: number) => F[], from: number, to: number) {
  const out: { t: number; who: string | null }[] = [];
  for (let t = from; t < to; t += STEP) { const sel = g.select(seq(t) as never) as F | null; out.push({ t, who: sel ? sel.who ?? "?" : null }); }
  return out;
}
const lockPatient = (g: SubjectContinuity, until = 3000) => runSeq(g, (t) => [person(t, 0.5, 0.5, 0.3, "patient")], 0, until);
const firstAt = (o: { t: number; who: string | null }[], who: string) => o.find((x) => x.who === who)?.t ?? null;
const cont = () => new SubjectContinuity({ multiple: "continuity" });

function reacquireCase(name: string, after: (t: number) => F) {
  test(name, () => {
    const g = cont(); lockPatient(g);
    const o = runSeq(g, (t) => (t < 3600 ? [] : [after(t)]), 3000, 7000);
    const first = firstAt(o, "patient");
    assert.ok(first !== null, "re-acquired");
    assert.ok(first! - 3600 >= 1000 && first! - 3600 <= 1500, `delay ${first! - 3600} ms`);
    assert.equal(o.filter((x) => x.who && x.who !== "patient").length, 0);
  });
}
reacquireCase("RQ1 patient steps back after guidance (smaller, lower)", (t) => person(t, 0.5, 0.62, 0.12, "patient"));
reacquireCase("RQ2 patient moves closer (2.3x larger)", (t) => person(t, 0.5, 0.45, 0.69, "patient"));
reacquireCase("RQ3 patient moves sideways out of the gate", (t) => person(t, 0.88, 0.5, 0.3, "patient"));
test("RQ4 patient leaves 5 s and returns elsewhere", () => {
  const g = cont(); lockPatient(g);
  const o = runSeq(g, (t) => (t < 8000 ? [] : [person(t, 0.12, 0.55, 0.22, "patient")]), 3000, 11000);
  const first = firstAt(o, "patient"); assert.ok(first !== null && first - 8000 >= 1000 && first - 8000 <= 1500, `${first}`);
});
reacquireCase("RQ5 patient changes position (standing to lying)", (t) => person(t, 0.5, 0.88, 0.3, "patient", 1, true));

test("RQ6 second person enters the background: patient continues, intruder never delivered", () => {
  const g = cont(); lockPatient(g);
  const o = runSeq(g, (t) => [person(t, 0.5, 0.5, 0.3, "patient"), person(t, 0.08 + (t - 3000) / 60000, 0.4, 0.15, "intruder")], 3000, 9000);
  assert.equal(o.filter((x) => x.who === "intruder").length, 0);
  assert.ok(o.filter((x) => x.who === "patient").length / o.length >= 0.95, `${o.filter((x) => x.who === "patient").length}/${o.length}`);
});
test("RQ7 patient leaves; a clearly different body (0.6x) alone is never delivered", () => {
  const g = cont(); lockPatient(g);
  const o = runSeq(g, (t) => (t < 4000 ? [] : [person(t, 0.3, 0.5, 0.2, "other", 0.6)]), 3000, 10000);
  assert.equal(o.filter((x) => x.who).length, 0);
});
test("RQ8 ghost detections never delivered; patient unaffected when present", () => {
  let s = 7; const r = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const g = cont(); lockPatient(g);
  const o1 = runSeq(g, (t) => (Math.floor(t / STEP) % 4 === 0 ? [person(t, r(), r(), 0.1 + 0.3 * r(), "ghost")] : []), 3000, 9000);
  assert.equal(o1.filter((x) => x.who === "ghost").length, 0);
  const g2 = cont(); lockPatient(g2);
  const o2 = runSeq(g2, (t) => [person(t, 0.5, 0.5, 0.3, "patient"), ...(Math.floor(t / STEP) % 5 === 0 ? [person(t, 0.12 + 0.1 * r(), 0.2 + 0.6 * r(), 0.2, "ghost")] : [])], 3000, 9000);
  assert.equal(o2.filter((x) => x.who === "ghost").length, 0);
  assert.ok(o2.filter((x) => x.who === "patient").length / o2.length >= 0.95);
});
test("RQ9 temporary occlusion: existing 3-frame recovery, no re-acquisition", () => {
  const g = cont(); lockPatient(g);
  const o = runSeq(g, (t) => (t < 3400 ? [] : [person(t, 0.5, 0.5, 0.3, "patient")]), 3000, 4000);
  assert.equal(firstAt(o, "patient"), 3000 + 9 * STEP); // 3rd frame after return (frames at 3432, 3498, 3564 -> first at ~3564)
  assert.notEqual(g.lastReason, "reacquired");
});
test("RQ10 repeated loss and recovery (5 cycles, new places)", () => {
  const g = cont(); lockPatient(g);
  const places = [[0.3, 0.5], [0.75, 0.55], [0.4, 0.6], [0.8, 0.45], [0.5, 0.5]];
  places.forEach(([cx, cy], k) => {
    const t0 = 3000 + k * 4000;
    const o = runSeq(g, (t) => (t < t0 + 600 ? [] : [person(t, cx!, cy!, 0.28, "patient")]), t0, t0 + 4000);
    assert.ok(firstAt(o, "patient") !== null, `cycle ${k}`);
    assert.equal(o.filter((x) => x.who && x.who !== "patient").length, 0, `cycle ${k}: other person delivered`);
  });
});
test("RQ11 static poster: patient re-acquired elsewhere; poster never delivered, also when alone", () => {
  const g = cont(); const poster = (t: number) => person(t, 0.85, 0.35, 0.2, "poster");
  runSeq(g, (t) => [person(t, 0.4, 0.5, 0.3, "patient"), ...(t >= 1500 ? [poster(t)] : [])], 0, 4000);
  const o = runSeq(g, (t) => (t < 4600 ? [poster(t)] : [person(t, 0.25, 0.6, 0.18, "patient"), poster(t)]), 4000, 8000);
  assert.equal(o.filter((x) => x.who === "poster").length, 0);
  assert.ok(firstAt(o, "patient") !== null);
  const alone = runSeq(g, (t) => [poster(t)], 8000, 14000);
  assert.equal(alone.filter((x) => x.who).length, 0);
});
test("RQ12 TV person moving within a screen area: never delivered; patient continues and is re-acquired", () => {
  const g = cont(); const tv = (t: number) => person(t, 0.15 + 0.05 * Math.sin(t / 300), 0.3 + 0.03 * Math.cos(t / 200), 0.12, "tv");
  const before = runSeq(g, (t) => [person(t, 0.55, 0.5, 0.3, "patient"), ...(t >= 1500 ? [tv(t)] : [])], 0, 4000);
  const o = runSeq(g, (t) => (t < 4600 ? [tv(t)] : [person(t, 0.7, 0.62, 0.2, "patient"), tv(t)]), 4000, 8000);
  assert.equal([...before, ...o].filter((x) => x.who && x.who !== "patient").length, 0);
  assert.ok(firstAt(o, "patient") !== null);
});
test("RQ13 mirror reflection moving with the patient: never delivered; reflection alone never acquired", () => {
  const g = cont(); const pos = (t: number) => 0.4 + 0.05 * Math.sin(t / 500);
  const refl = (t: number) => person(t, 1.25 - pos(t), 0.48, 0.18, "reflection");
  const o = runSeq(g, (t) => [person(t, pos(t), 0.5, 0.3, "patient"), ...(t >= 1500 ? [refl(t)] : [])], 0, 6000);
  assert.equal(o.filter((x) => x.who === "reflection").length, 0);
  assert.ok(o.filter((x) => x.t >= 1500 && x.who === "patient").length / o.filter((x) => x.t >= 1500).length >= 0.95);
  const alone = runSeq(g, (t) => [refl(t)], 6000, 12000);
  assert.equal(alone.filter((x) => x.who).length, 0);
});
test("RQ14 a rep under way before the loss is not counted after re-acquisition", () => {
  const def = getExercise("shoulder-abduction")!; const tr = new ExerciseTracker(def); const g = cont();
  const arm = (t: number) => (t < 2000 ? 20 : t < 2700 ? 20 + 140 * (t - 2000) / 1000 : 20); // rising when lost at 2.7 s
  const shift = (f: ReturnType<typeof makeFrame>, dx: number) => ({ ...f, image: f.image.map((p) => ({ ...p, x: p.x + dx })) });
  let full = 0, partial = 0;
  for (let t = 0; t < 8000; t += STEP) {
    const cands = t < 2700 ? [makeFrame(t, { abdL: arm(t) })] : t < 3300 ? [] : [shift(makeFrame(t, { abdL: 20 }), 0.35)];
    const sel = g.select(cands as never);
    if (sel) for (const e of tr.update(sel as never)) { if (e.type === "rep") (e.rep.full ? full++ : partial++); if (e.type === "partial") partial++; }
  }
  assert.equal(g.lastReason !== null, true);
  assert.equal(full, 0, "the interrupted rep is not counted");
});
test("RQ15 every decision has a reason; candidate summary holds only count, centre, scale, visibility", () => {
  const g = cont(); lockPatient(g, 500);
  g.select([] as never); assert.ok(g.lastReason);
  g.select([person(600, 0.5, 0.5, 0.3, "patient"), person(600, 0.1, 0.4, 0.15, "x")] as never);
  assert.ok(g.lastReason);
  const c = g.lastCandidates;
  assert.equal(c.length, 2);
  for (const x of c) assert.deepEqual(Object.keys(x).sort(), ["scale", "vis", "x", "y"]);
});

test("RQ8b/RQ13b protection kept: a detection overlapping the patient is never delivered, and frames are withheld rather than risk a swap", () => {
  const pos = (t: number) => 0.4 + 0.05 * Math.sin(t / 500);
  const g = cont();
  const o = runSeq(g, (t) => [person(t, pos(t), 0.5, 0.3, "patient"), ...(t >= 1500 ? [person(t, 1 - pos(t), 0.48, 0.18, "reflection")] : [])], 0, 9000);
  assert.equal(o.filter((x) => x.who === "reflection").length, 0);
  assert.ok(o.some((x) => x.t >= 1500 && x.who === null), "some frames withheld while overlapping");
  assert.ok(!o.some((x, i) => i > 0 && g.lastReason === "reacquired" && x.who === "reflection"));
});

// QA round 1 regressions (criteria doc, "QA defects").
test("QA-D1 patient walks past a stationary poster (3 speeds): poster never delivered; patient delivered again", () => {
  for (const speed of [0.75, 0.4, 0.2]) {
    const g = cont(); const poster = (t: number) => person(t, 0.6, 0.5, 0.2, "poster");
    runSeq(g, (t) => [person(t, 0.2, 0.5, 0.3, "patient"), ...(t >= 1500 ? [poster(t)] : [])], 0, 4000);
    const o = runSeq(g, (t) => [person(t, Math.min(0.95, 0.2 + speed * (t - 4000) / 3000), 0.5, 0.3, "patient"), poster(t)], 4000, 14000);
    assert.equal(o.filter((x) => x.who === "poster").length, 0, `speed ${speed}: poster delivered`);
    // QA round 2: delivered again AFTER the pass (the patient clear of the poster), not just before the overlap.
    const clearT = 4000 + 3000 * (0.6 + 0.5 * (0.3 + 0.2) - 0.2) / speed; // patient centre >= one combined half-size past the poster
    assert.ok(o.some((x) => x.who === "patient" && x.t >= clearT), `speed ${speed}: patient not delivered after the pass`);
  }
});
test("QA-R2 liveness: poster gone, patient stays in view after a walk-past: patient delivered again", () => {
  const g = cont(); const poster = (t: number) => person(t, 0.6, 0.5, 0.2, "poster");
  runSeq(g, (t) => [person(t, 0.2, 0.5, 0.3, "patient"), ...(t >= 1500 ? [poster(t)] : [])], 0, 4000);
  const o = runSeq(g, (t) => [person(t, Math.min(0.8, 0.2 + 0.6 * (t - 4000) / 3000), 0.5, 0.3, "patient"), ...(t < 10000 ? [poster(t)] : [])], 4000, 16000);
  assert.equal(o.filter((x) => x.who === "poster").length, 0);
  assert.ok(o.some((x) => x.who === "patient" && x.t >= 7000), "patient delivered after the walk-past");
});
test("QA-R2 liveness: poster gone, patient returns to the poster's former spot: re-acquired, poster never delivered", () => {
  for (const scale of [0.3, 0.2]) {
    const g = cont(); const poster = (t: number) => person(t, 0.6, 0.5, 0.2, "poster");
    runSeq(g, (t) => [person(t, 0.2, 0.5, 0.3, "patient"), ...(t >= 1500 ? [poster(t)] : [])], 0, 4000);
    const o = runSeq(g, (t) => (t < 6000 ? [poster(t)] : t < 8000 ? [] : [person(t, 0.6, 0.5, scale, "patient")]), 4000, 14000);
    assert.equal(o.filter((x) => x.who === "poster").length, 0);
    const first = firstAt(o, "patient");
    assert.ok(first !== null && first - 8000 >= 1000 && first - 8000 <= 1500, `scale ${scale}: re-acquired at ${first}`);
  }
});
/** Side-on: one shoulder/hip pair hidden (visibility 0.1), so shoulder width cannot be measured. */
const sideOn = (f: F): F => { for (const i of [12, 24]) { f.image[i]!.visibility = 0.1; f.world[i]!.visibility = 0.1; } return f; };
test("QA-D2 side-on (shoulder width unmeasurable): recovery in place and re-acquisition elsewhere both succeed", () => {
  const g = cont(); lockPatient(g);
  const inPlace = runSeq(g, (t) => (t < 4200 ? [] : [sideOn(person(t, 0.5, 0.5, 0.3, "patient"))]), 3000, 6000);
  assert.ok(firstAt(inPlace, "patient") !== null, "recovery in place");
  const away = runSeq(g, (t) => (t < 6600 ? [] : [sideOn(person(t, 0.85, 0.5, 0.3, "patient"))]), 6000, 10000);
  const first = firstAt(away, "patient");
  assert.ok(first !== null && first - 6600 >= 1000 && first - 6600 <= 1500, `re-acquired at ${first}`);
  assert.ok(g.lastRatios === null || g.lastRatios.sh === null, "shoulder ratio reported as unmeasurable");
});
test("QA-D2 side-on throughout: a clearly different body is still refused on the measurable torso", () => {
  const g = cont(); runSeq(g, (t) => [sideOn(person(t, 0.5, 0.5, 0.3, "patient"))], 0, 3000);
  const o = runSeq(g, (t) => (t < 3600 ? [] : [sideOn(person(t, 0.85, 0.5, 0.3, "other", 0.6))]), 3000, 7000);
  assert.equal(o.filter((x) => x.who === "other").length, 0);
});
