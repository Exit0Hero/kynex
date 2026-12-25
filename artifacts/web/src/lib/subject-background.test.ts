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
// 25 Dec 2026: the stricter re-acquisition (72837eb) is a test-account switch (hardenedReacquisition); off = previous behaviour.
const hard = () => new SubjectContinuity({ multiple: "continuity", hardenedRecovery: true });

test("a missing or distractor-only observation breaks the patient camera's one-second reacquisition", () => {
  for (const poster of [false, true]) {
    const g = hard();
    const background = (t: number) => person(t, .09, .5, .15, "poster");
    const here = (t: number) => person(t, .88, .5, .3, "patient");
    lockPatient(g);
    g.select([person(3000, .5, .5, .3, "patient"), background(3000)]);
    for (const t of [3100, 3500]) assert.equal(g.select([here(t)]), null);
    assert.equal(g.select(poster ? [background(3600)] : []), null);
    for (const t of [4100, 4500, 5000]) assert.equal(g.select([here(t)]), null);
    const returned = here(5100);
    assert.equal(g.select([returned]), returned);
    assert.ok(g.needsReadiness);
  }
});

test("withheld candidates cannot walk the quick recovery lock onto a stranger", () => {
  const g = hard(); lockPatient(g);
  g.select([]); g.select([]);
  for (const [t, x] of [[3100, .64], [3166, .78], [3232, .92]] as const) {
    assert.equal(g.select([person(t, x, .5, .3, "other")]), null);
  }
  const back = runSeq(g, t => [person(t, .5, .5, .3, "patient")], 3300, 3600);
  assert.equal(firstAt(back, "patient"), 3432);
});

test("a sudden scale break during a loss or centre jump keeps the original patient reference", () => {
  // .86 puts the centre outside the continuity gate with both shoulders still visible.
  for (const x of [.5, .73, .86]) {
    const loss = x === .5;
    const g = hard(); lockPatient(g);
    if (loss) { g.select([]); g.select([]); }
    const start = loss ? 3170 : 3010;
    const other = (t: number) => person(t, x, .5, .36, "other");
    for (let t = start; t < 5700; t += STEP) assert.equal(g.select([other(t)]), null);
    for (const t of [5800, 5866]) assert.equal(g.select([person(t,.5,.5,.3,"patient")]), null);
    const back = person(5932,.5,.5,.3,"patient");
    assert.equal(g.select([back]), back);
    assert.ok(g.needsReadiness);
  }
});

test("turning off candidate diagnostics preserves selection and does not retain summaries", () => {
  const g = new SubjectContinuity({ multiple: "continuity", collectDiagnostics: false });
  const normal = cont();
  for (let t = 0; t <= 3000; t += STEP) {
    const frames = [person(t, .4, .5, .3, "patient")];
    if (t > 1500) frames.push(person(t, .9, .5, .15, "poster"));
    assert.equal(g.select(frames), normal.select(frames));
    assert.deepEqual(g.lastCandidates, []);
    assert.equal(normal.lastCandidates.length, frames.length);
  }
});

test("a shoulder turn after a missing frame and a gradual approach are still continuous", () => {
  const g = cont(); lockPatient(g);
  g.select([]);
  const turn = person(3100, .5, .5, .3, "patient");
  for (const i of [11,12]) turn.image[i]!.x = .5 + (turn.image[i]!.x - .5) / 2;
  assert.equal(g.select([turn]), turn);
  for (let i = 1; i <= 8; i++) {
    const f = person(3100 + i * STEP, .5, .5, .3 + i * .01, "patient");
    assert.equal(g.select([f]), f);
  }
});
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

// ---- Amendment BG-M (isolated missing frame), frozen before implementation ----
type Ev = { who: string | null; present: boolean; t: number; needs: boolean };
function play(g: SubjectContinuity, seq: { t: number; fr: F[] }[]): Ev[] {
  return seq.map(({ t, fr }) => { const s = g.select(fr as never) as F | null; return { t, who: s ? s.who ?? "?" : null, present: fr.some((f) => f.who === "patient"), needs: needs(g) }; });
}
/** Lock the patient for 3 s at `dt` ms per frame, then follow `pattern` (P = patient, M = nothing, A = patient + overlapping person, X = newcomer). */
function pattern(pat: string, dt: number, jitter = 0): { t: number; fr: F[] }[] {
  const out: { t: number; fr: F[] }[] = []; let t = 0, k = 0;
  const step = () => { k++; return dt * (1 + (jitter ? jitter * Math.sin(k * 2.3) : 0)); };
  for (; t < 3000; t += step()) out.push({ t, fr: [person(t, 0.5, 0.5, 0.3, "patient")] });
  for (const c of pat) {
    const fr = c === "P" ? [person(t, 0.5, 0.5, 0.3, "patient")] : c === "A" ? [person(t, 0.5, 0.5, 0.3, "patient"), person(t, 0.56, 0.5, 0.3, "other")] : c === "X" ? [person(t, 0.5, 0.5, 0.3, "newcomer", 0.6)] : [];
    out.push({ t, fr }); t += step();
  }
  return out;
}
const tail = (e: Ev[], n: number) => e.slice(-n);
test("BG10 P P P M P P resumes immediately at 10/15/30/60 fps and with irregular intervals; nothing during M", () => {
  for (const [dt, j] of [[100, 0], [66, 0], [33, 0], [16.7, 0], [66, 0.3], [33, 0.3]] as const) {
    const e = tail(play(cont(), pattern("PPPMPP", dt, j)), 6);
    assert.equal(e[3]!.who, null, `dt ${dt}: nothing during M`);
    for (const i of [0, 1, 2, 4, 5]) assert.equal(e[i]!.who, "patient", `dt ${dt} jitter ${j}: P#${i} delivered`);
  }
});
test("BG11 P P M M P P keeps the 3-frame recovery", () => {
  const e = tail(play(cont(), pattern("PPMMPPP", 66)), 7);
  assert.equal(e[4]!.who, null); assert.equal(e[5]!.who, null); assert.equal(e[6]!.who, "patient");
});
test("BG12 P P A P P: no isolated-miss resume after an ambiguous frame; the other person never delivered", () => {
  const e = tail(play(cont(), pattern("PPAPPP", 66)), 6);
  assert.notEqual(e[2]!.who, "other"); assert.equal(e[3]!.who, null, "P after A withheld (recovery)");
  assert.equal(e.filter((x) => x.who === "other").length, 0);
});
test("BG13 P P M then a different-bodied newcomer at the patient's place: never delivered without readiness", () => {
  const e = tail(play(cont(), pattern("PPMXXXXXXXX", 66)), 9);
  const first = e.find((x) => x.who === "newcomer");
  assert.ok(!first || first.needs, "first delivered newcomer frame must need readiness");
});
test("BG14 a returning frame more than 250 ms after the last delivered frame does not use the isolated-miss resume", () => {
  const g = cont(); const s = pattern("", 66); play(g, s); const t0 = s.at(-1)!.t;
  const e = play(g, [{ t: t0 + 66, fr: [] }, { t: t0 + 320, fr: [person(t0 + 320, 0.5, 0.5, 0.3, "patient")] }]);
  assert.equal(e[1]!.who, null);
});
test("BG15 the BG1 ghost pattern also passes at 10, 30 and 60 fps", () => {
  for (const dt of [100, 33, 16.7]) {
    const g = cont(); for (let t = 0; t < 3000; t += dt) g.select([person(t, 0.5, 0.5, 0.3, "patient")] as never);
    const ghost = (t: number) => person(t, 0.5, 0.72, 0.16, "ghost", 0.5), pat = (t: number) => person(t, 0.5 + 0.02 * Math.sin(t / 700), 0.5, 0.3, "patient");
    let i = 0, ghosts = 0, pres = 0, got = 0;
    for (let t = 3000; t < 15000; t += dt, i++) {
      const fr = t < 4000 ? [pat(t), ghost(t)] : i % 5 === 0 ? [ghost(t)] : i % 5 === 3 ? [pat(t), ghost(t)] : [pat(t)];
      const s = g.select(fr as never) as F | null;
      if (s?.who === "ghost") ghosts++;
      if (t >= 5000 && fr.some((f) => f.who === "patient")) { pres++; if (s?.who === "patient") got++; }
    }
    assert.equal(ghosts, 0, `dt ${dt}`); assert.ok(got / pres >= 0.8, `dt ${dt}: ${(100 * got / pres).toFixed(0)} %`);
  }
});
