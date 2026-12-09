/**
 * Second person entering the picture (SIMULATED). The patient stands near the centre (squatting slightly); an intruder
 * crosses behind, crosses in front through the patient, or stands beside. The model returns both in random order.
 * Measured per policy: patient frames delivered (availability) and intruder frames delivered (must be 0).
 * Spatial continuity only: no identity recognition is involved or claimed.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { SubjectContinuity } from "./subject-continuity.ts";

type F = { t: number; aspect: number; image: { x: number; y: number; z: number; visibility: number; presence: number }[]; world: { x: number; y: number; z: number; visibility: number }[]; who?: string };
function person(t: number, cx: number, cy: number, scale: number, who: string): F {
  const image = Array.from({ length: 33 }, () => ({ x: cx, y: cy, z: 0, visibility: 0.9, presence: 0.9 }));
  const hw = 0.06 * scale / 0.3, th = scale;
  for (const [i, dx, dy] of [[11, -hw, -th / 2], [12, hw, -th / 2], [23, -hw * 0.7, th / 2], [24, hw * 0.7, th / 2]] as const)
    image[i] = { x: cx + dx, y: cy + dy, z: 0, visibility: 0.9, presence: 0.9 };
  return { t, aspect: 1, image, world: image.map((p) => ({ x: p.x, y: p.y, z: p.z, visibility: p.visibility })), who };
}
function rng(seed: number) { let a = seed; return () => ((a = (a * 1103515245 + 12345) % 2147483648) / 2147483648); }

type Scenario = { name: string; intruder: (t: number) => { cx: number; cy: number; scale: number } | null };
const SCENARIOS: Scenario[] = [
  { name: "crosses behind", intruder: (t) => (t >= 1000 && t <= 4000 ? { cx: (t - 1000) / 3000, cy: 0.42, scale: 0.17 } : null) },
  { name: "crosses in front through the patient", intruder: (t) => (t >= 1000 && t <= 4000 ? { cx: (t - 1000) / 3000, cy: 0.55, scale: 0.42 } : null) },
  { name: "stands beside", intruder: (t) => (t >= 1000 && t <= 5000 ? { cx: 0.85, cy: 0.5, scale: 0.28 } : null) },
];

function simulate(sc: Scenario, multiple: "withhold" | "continuity", seed: number) {
  const g = new SubjectContinuity({ multiple });
  const r = rng(seed);
  let patientOut = 0, intruderOut = 0, patientSeparated = 0, intruderFrames = 0, deliveredSeparated = 0;
  for (let t = 0; t <= 6000; t += 33) {
    const p = person(t, 0.5 + 0.01 * Math.sin(t / 400), 0.5 + 0.03 * Math.sin(t / 700), 0.3, "patient");
    const q = sc.intruder(t);
    const cands: F[] = [p];
    if (q) { cands.push(person(t, q.cx, q.cy, q.scale, "intruder")); intruderFrames++; }
    if (r() < 0.5) cands.reverse();
    const sep = q ? Math.hypot(q.cx - 0.5, q.cy - 0.5) / Math.max(q.scale, 0.3) : Infinity;
    if (sep >= 0.6) patientSeparated++;
    const out = g.select(cands as never) as F | null;
    if (out?.who === "patient") { patientOut++; if (sep >= 0.6) deliveredSeparated++; }
    if (out?.who === "intruder") intruderOut++;
  }
  return { patientOut, intruderOut, total: 182, patientSeparated, intruderFrames, deliveredSeparated };
}

test("continuity selection keeps the patient while a second person is in view, and never delivers the intruder", () => {
  for (const sc of SCENARIOS) {
    const rows: string[] = [];
    for (const policy of ["withhold", "continuity"] as const) {
      let po = 0, io = 0, n = 0, sepN = 0, ds = 0;
      for (let seed = 1; seed <= 10; seed++) { const s = simulate(sc, policy, seed); po += s.patientOut; io += s.intruderOut; n += s.total; sepN += s.patientSeparated; ds += s.deliveredSeparated; }
      rows.push(`${policy}: patient delivered ${(100 * po / n).toFixed(1)}% of all frames, ${(100 * ds / sepN).toFixed(1)}% of frames with the two apart; intruder ${io}`);
      assert.equal(io, 0, `${sc.name} / ${policy}: intruder delivered`);
      // Criterion: with continuity selection, >= 95% of frames in which the two people are apart reach the tracker.
      if (policy === "continuity") assert.ok(ds / sepN >= 0.95, `${sc.name}: availability when apart ${ds / sepN}`);
    }
    console.log(`${sc.name}: ${rows.join(" | ")}`);
  }
});

test("acquisition never chooses among people; malformed or ambiguous candidates are withheld", () => {
  const g = new SubjectContinuity({ multiple: "continuity" });
  assert.equal(g.select([person(0, 0.3, 0.5, 0.3, "a"), person(0, 0.7, 0.5, 0.3, "b")] as never), null);
  assert.equal(g.lastDecision, "acquire-multiple");
  const a = person(33, 0.5, 0.5, 0.3, "a");
  assert.equal(g.select([a] as never), a);
  // Two equally continuous candidates (a twin at the same place, slightly offset): ambiguous.
  assert.equal(g.select([person(66, 0.52, 0.5, 0.3, "x"), person(66, 0.48, 0.5, 0.3, "y")] as never), null);
});

test("default policy is unchanged: any frame with two people is withheld", () => {
  const g = new SubjectContinuity();
  const a = person(0, 0.5, 0.5, 0.3, "a");
  assert.equal(g.select([a] as never), a);
  assert.equal(g.select([person(33, 0.5, 0.5, 0.3, "a"), person(33, 0.9, 0.5, 0.2, "b")] as never), null);
});

test("after a withheld stretch, multi-person frames cannot resume tracking: recovery needs the patient alone", () => {
  const g = new SubjectContinuity({ multiple: "continuity" });
  g.select([person(0, 0.5, 0.5, 0.3, "p")] as never);
  g.select([] as never); // patient lost
  assert.equal(g.select([person(66, 0.5, 0.5, 0.3, "p"), person(66, 0.9, 0.5, 0.2, "i")] as never), null);
});
