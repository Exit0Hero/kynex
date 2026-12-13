/**
 * Frozen criteria BG1-BG6: docs/camera-evidence/2026-12-13_background-contamination-criteria.md (SIMULATED, labelled frames).
 * Spatial continuity + body-size plausibility only: no identity recognition is involved or claimed.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { SubjectContinuity } from "./subject-continuity.ts";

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
const needs = (g: SubjectContinuity) => (g as unknown as { needsReadiness?: boolean }).needsReadiness === true;
/** Longest run (ms) of frames containing the patient in which the patient was not delivered. */
function longestWithheld(o: { t: number; who: string | null; present: boolean }[]) {
  let best = 0, start: number | null = null;
  for (const x of o) {
    if (x.present && x.who !== "patient") { start ??= x.t; best = Math.max(best, x.t - start + STEP); }
    else if (x.present) start = null;
  }
  return best;
}

test("BG1 a partial ghost on the patient's lower body does not lock the patient out", () => {
  const g = cont(); lockPatient(g);
  const ghost = (t: number) => person(t, 0.5, 0.72, 0.16, "ghost", 0.5);
  const pat = (t: number) => person(t, 0.5 + 0.02 * Math.sin(t / 700), 0.5, 0.3, "patient");
  const o: { t: number; who: string | null; present: boolean }[] = [];
  let i = 0;
  for (let t = 3000; t < 15000; t += STEP, i++) {
    const fr = t < 4000 ? [pat(t), ghost(t)] : i % 5 === 0 ? [ghost(t)] : i % 5 === 3 ? [pat(t), ghost(t)] : [pat(t)];
    const sel = g.select(fr as never) as F | null;
    o.push({ t, who: sel ? sel.who ?? "?" : null, present: fr.some((f) => f.who === "patient") });
  }
  assert.equal(o.filter((x) => x.who === "ghost").length, 0, "ghost never delivered");
  const later = o.filter((x) => x.t >= 5000 && x.present);
  const share = later.filter((x) => x.who === "patient").length / later.length;
  assert.ok(share >= 0.8, `patient delivered in ${(share * 100).toFixed(0)} % of patient-present frames`);
  assert.ok(longestWithheld(o) <= 2000, `longest withheld run ${longestWithheld(o)} ms`);
});

test("BG2 a similar-sized newcomer at the patient's last position after >= 1 s needs readiness (quick path too)", () => {
  for (const gap of [1100, 1600, 3000]) {
    const g = cont(); lockPatient(g);
    let first: boolean | null = null;
    for (let t = 3000; t < 9000; t += STEP) {
      const fr = t < 3000 + gap ? [] : [person(t, 0.5, 0.5, 0.3, "newcomer", 1.05)];
      const sel = g.select(fr as never) as F | null;
      if (sel && first === null) first = needs(g);
    }
    assert.equal(first, true, `gap ${gap} ms: first delivered frame must need readiness`);
  }
});

test("BG3 a brief occlusion (< 1 s) does not need readiness; a gap >= 1 s does", () => {
  const run = (gap: number) => {
    const g = cont(); lockPatient(g);
    for (let t = 3000; t < 8000; t += STEP) {
      const fr = t < 3000 + gap ? [] : [person(t, 0.5, 0.5, 0.3, "patient")];
      if (g.select(fr as never)) return needs(g);
    }
    return null;
  };
  assert.equal(run(500), false);
  assert.equal(run(1200), true);
});

test("BG4 a TV figure apart from the patient is never delivered and the patient is kept", () => {
  const g = cont(); lockPatient(g);
  const o = runSeq(g, (t) => [person(t, 0.3, 0.5, 0.3, "patient"), person(t, 0.8, 0.45, 0.22, "tv")], 3000, 13000);
  assert.equal(o.filter((x) => x.who === "tv").length, 0);
  assert.ok(o.filter((x) => x.who === "patient").length / o.length >= 0.95);
});

test("BG5 an overlapping reflection is never delivered", () => {
  const g = cont(); lockPatient(g);
  const o = runSeq(g, (t) => [person(t, 0.5, 0.5, 0.3, "patient"), person(t, 0.58, 0.5, 0.3, "reflection")], 3000, 9000);
  assert.equal(o.filter((x) => x.who === "reflection").length, 0);
});

test("BG6 with the patient gone, a ghost-sized detection alone is never delivered", () => {
  const g = cont(); lockPatient(g);
  runSeq(g, (t) => [person(t, 0.5, 0.5, 0.3, "patient"), person(t, 0.5, 0.72, 0.16, "ghost", 0.5)], 3000, 4500);
  const o = runSeq(g, (t) => [person(t, 0.5, 0.72, 0.16, "ghost", 0.5)], 4500, 14500);
  assert.equal(o.filter((x) => x.who === "ghost").length, 0);
});
