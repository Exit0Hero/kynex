/**
 * Replays of the owner's phone session (11 Dec 2026), one test per confirmed defect. The recordings are personal data and
 * are NEVER in the repository: they are read from a local folder (KYNEX_PHONE_FIXTURES, default
 * D:/dev/kynex-fixtures/phone-2026-12-11, see its README) and every test here is skipped when it is absent.
 * Engine: the experimental engine of this checkout. Labels: PHYSICAL replay (recorded phone frames, engine re-run offline).
 * "todo" tests are confirmed open defects: they run and report, and do not fail the suite until fixed.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";
import { ExerciseTracker, framingFor, getExercise, PoseSmoother, unpackDiagFrame, viewOf } from "@kynex/motion-experimental";
import { markOf, NO_MARK, repFeedback, setCountOf, acceptedRepsOf, type CountMark } from "./rep-feedback.ts";
import { holdInProgress, shownHoldSeconds, StartGate } from "./start-gate.ts";
import { roomIssueOf } from "./step-room.ts";

const DIR = process.env.KYNEX_PHONE_FIXTURES ?? "D:/dev/kynex-fixtures/phone-2026-12-11";
const FILE = `${DIR}/diag.json.gz`;
const have = existsSync(FILE);
const skip = have ? false : `NOT RUN: local phone fixtures not found (${FILE}); this is NOT physical regression verification`;

/**
 * Says, in every run, whether the physical replays actually ran. Without the fixtures it is reported as skipped (never as
 * passed); with KYNEX_REQUIRE_PHONE_FIXTURES=1 a missing fixture fails the run (use this when claiming physical regression).
 */
test("phone fixtures: present and replayed (PHYSICAL replay regression)", { skip: have || process.env.KYNEX_REQUIRE_PHONE_FIXTURES === "1" ? false : skip }, (t) => {
  assert.ok(have, `required phone fixtures missing: ${FILE}`);
  const sha = createHash("sha256").update(readFileSync(FILE)).digest("hex");
  t.diagnostic(`PHONE FIXTURES EXECUTED: ${FILE} sha256 ${sha.slice(0, 16)}, ${runs().length} runs`);
  assert.equal(runs().length, 4);
});

type Ev = { kind: string; t: number; value: unknown };
type Run = { startedAt: number; frames: { pf?: number[] | null }[]; events: Ev[] };
let cache: Run[] | null = null;
const runs = (): Run[] => (cache ??= (JSON.parse(gunzipSync(readFileSync(FILE)).toString()) as { runs: Run[] }).runs);

/** Replays a run as the app ran it: smoother over every frame, tracker only inside the recorded counting windows. */
function replayRun(i: number, exerciseId: string) {
  const r = runs()[i]!;
  const def = getExercise(exerciseId)!;
  const tr = new ExerciseTracker(def, { placement: true, framing: framingFor(def) });
  const sm = new PoseSmoother();
  const flips = r.events.filter((e) => e.kind === "counting").map((e) => ({ t: e.t, on: e.value === true }));
  const on = (t: number) => flips.reduce((o, x) => (x.t <= t ? x.on : o), false);
  const out: { at: number; type: string; side: "left" | "right" | null; startMs: number; endMs: number; peak: number; full: boolean }[] = [];
  const frames: { t: number; placed: boolean; view: string; snap: ReturnType<typeof tr.snapshot> }[] = [];
  for (const f of r.frames) {
    if (!f.pf) continue;
    const fr = sm.apply(unpackDiagFrame(f.pf));
    if (!on(fr.t)) continue;
    for (const e of tr.update(fr) as { type: string; rep?: { side: "left" | "right" | null; startMs: number; endMs: number; peak: number; full: boolean } }[])
      if (e.rep && (e.type === "rep" || e.type === "partial" || e.type === "uncertain")) out.push({ at: fr.t, type: e.type, ...e.rep });
    const snap = tr.snapshot();
    frames.push({ t: fr.t, placed: snap.placed, view: viewOf(snap.turn) ?? "unknown", snap });
  }
  return { r, def, events: out, frames };
}
const liveOf = (r: Run) => r.events.filter((e) => e.kind === "rep" || e.kind === "partial" || e.kind === "uncertain");
const goOf = (r: Run) => r.events.find((e) => e.kind === "start" && e.value === "go")!.t;

// Run 2 (forward lunge) is checked event by event below (L-EV): an engine that counts more there must keep every live event.
for (const [i, id] of [[0, "squat"], [1, "calf-raise"]] as const)
  test(`fixture fidelity: run ${i} (${id}) replays to the same engine events as on the phone`, { skip }, () => {
    const { r, events } = replayRun(i, id);
    const live = liveOf(r);
    assert.deepEqual(events.map((e) => e.type), live.map((e) => e.kind));
    for (let k = 0; k < live.length; k++) assert.ok(Math.abs(events[k]!.at - live[k]!.t) < 1000, `event ${k} at ${events[k]!.at} vs live ${live[k]!.t}`);
  });

test("P3 lunge (run 2): the 12 verified lunges (and any extra) all on the left; only 5 accepted, the rest ask for the right side, no success sound", { skip }, () => {
  const { r, def, frames, events } = replayRun(2, "forward-lunge");
  // At least the 12 verified lunges (L-EV checks each one and any extra), all on the left.
  assert.ok(events.filter((e) => e.type === "rep").length >= 12);
  assert.ok(events.every((e) => e.side === "left"));
  const go = goOf(r);
  const perSet = 5;
  let mark: CountMark = NO_MARK;
  let marked = false;
  let before = 0;
  let success = 0;
  const switches: string[] = [];
  for (const f of frames) {
    if (!marked && f.t >= go) {
      mark = markOf(f.snap);
      marked = true;
    }
    const after = marked ? setCountOf(def, f.snap, mark, perSet) : 0;
    const sides = events.filter((e) => e.type === "rep" && e.at === f.t).map((e) => e.side);
    const fb = repFeedback(def, before, after, f.snap, mark, perSet, sides);
    if (fb.success) success += fb.accepted;
    if (fb.switchTo) switches.push(fb.switchTo);
    before = after;
  }
  // Before the fix the "rep" sound played 12 times while the counter stopped at 5 (the owner's report).
  assert.equal(success, 5);
  assert.equal(before, 5);
  assert.ok(switches.length >= 1 && switches.every((s) => s === "right"));
  const saved = acceptedRepsOf(def, events.filter((e) => e.type !== "uncertain"), perSet);
  assert.equal(saved.kept.filter((x) => x.full).length, 5);
});

test("P4 squat (run 0): the start signal waits until the person is back in place", { skip }, () => {
  const { r, frames } = replayRun(0, "squat");
  const liveGo = goOf(r);
  const announcing = r.events.find((e) => e.kind === "start" && e.value === "announcing")!.t;
  const g = new StartGate();
  g.placed(announcing);
  // The instruction was still playing until the old gate fired (it fires only when the voice is free).
  const go = frames.find((f) => f.t >= announcing && g.update(f.t, f.t < liveGo, true, f.placed) === "go");
  assert.ok(go, "no start signal");
  assert.ok(go.placed);
  // On the phone the person stepped out as the old signal came (37.9 s after the camera started) and was back in place at
  // 40.2 s (placement events): the signal comes on the first frame back in place, never while out of place.
  const firstBack = frames.find((f) => f.t >= liveGo && f.placed)!;
  assert.equal(go.t, firstBack.t);
  assert.ok(go.t > liveGo, `start at ${((go.t - r.startedAt) / 1000).toFixed(1)} s`);
});

test("P5 balance (run 3): no hold time before the start signal, and the signal never comes during a hold", { skip }, () => {
  const { r, frames } = replayRun(3, "single-leg-stance");
  const liveGo = goOf(r);
  const announcing = r.events.find((e) => e.kind === "start" && e.value === "announcing")!.t;
  // The recorded defect: the person was already standing on one leg before the beep and the engine's hold time ran.
  const early = frames.filter((f) => f.t < liveGo && f.snap.holdSeconds >= 1);
  assert.ok(early.length > 0, "the fixture holds a pre-start hold");
  // Fixed: the timer shows nothing then.
  assert.ok(early.every((f) => shownHoldSeconds(f.snap, false) === 0));
  // Same frames, same instruction timing: the signal still comes at the live time (the foot was down then).
  const g = new StartGate();
  g.placed(announcing);
  const go = frames.find((f) => f.t >= announcing && g.update(f.t, f.t < liveGo, true, f.placed, holdInProgress(f.snap)) === "go");
  assert.equal(go?.t, frames.find((f) => f.t >= liveGo)!.t);
  // Had the instruction ended during the early hold (15 s), the signal waits for the foot to come down.
  const holdAt = early[0]!.t;
  const g2 = new StartGate();
  g2.placed(announcing);
  let waited = false;
  const go2 = frames.find((f) => {
    if (f.t < announcing) return false;
    const u = g2.update(f.t, f.t < holdAt, true, f.placed, holdInProgress(f.snap));
    waited ||= u === "wait-hold";
    return u === "go";
  });
  assert.ok(waited && go2, "held back, then started");
  assert.ok(!holdInProgress(go2.snap) && go2.t > holdAt, `start at ${((go2.t - r.startedAt) / 1000).toFixed(1)} s`);
});

/**
 * L-EV: run 2 (forward lunge) checked event by event (owner's instruction, 11 Dec 2026: not "exactly 12" and not "14").
 * Ground truth limit: the owner did not report exact counts. VERIFIED_12 are the 12 lunges counted live on the phone,
 * each identified from the landmark trajectories as a complete lunge led by the left leg. Any other counted lunge must be
 * backed by the recording itself (hips and knees seen, hips going down and back up at least as far as the smallest of the
 * verified lunges, left knee in front at the bottom) or the test fails as an invented repetition; if its depth cannot be
 * seen (ankles below the picture at the bottom) it is reported UNCERTAIN, never as verified.
 */
const VERIFIED_12 = [17.07, 22.43, 73.7, 77.26, 80.65, 83.44, 86.6, 89.71, 93.19, 96.48, 99.42, 102.34];
/** The lunge whose feet left the bottom of the picture at about 36.9 s: still missed (open, see the todo test). */
const MISSED_369: [number, number] = [35.9, 38.6];

function lungeEvidence() {
  const r = runs()[2]!;
  const T0 = r.startedAt;
  const def = getExercise("forward-lunge")!;
  const tr = new ExerciseTracker(def, { placement: true, framing: framingFor(def) });
  const sm = new PoseSmoother();
  const flips = r.events.filter((e) => e.kind === "counting").map((e) => ({ t: e.t, on: e.value === true }));
  const on = (t: number) => flips.reduce((o, x) => (x.t <= t ? x.on : o), false);
  type F = ReturnType<typeof unpackDiagFrame>;
  const raw: F[] = [];
  const lost: [number, number][] = [];
  let lostAt: number | null = null;
  const reps: { type: string; side: string | null; startMs: number; endMs: number }[] = [];
  let fedAt = -Infinity;
  for (const f of r.frames) {
    if (!f.pf) continue;
    const u = unpackDiagFrame(f.pf);
    raw.push(u);
    const fr = sm.apply(u);
    if (!on(fr.t)) continue;
    // A gap in the frames fed to the tracker over 1 s is tracking loss too.
    if (fr.t - fedAt > 1000 && Number.isFinite(fedAt)) lost.push([fedAt, fr.t]);
    fedAt = fr.t;
    for (const e of tr.update(fr) as { type: string; rep?: { side: "left" | "right" | null; startMs: number; endMs: number } }[])
      if (e.rep && (e.type === "rep" || e.type === "partial" || e.type === "uncertain")) reps.push({ type: e.type, ...e.rep });
    const sn = tr.snapshot();
    const bad = sn.status === "not-visible" || !sn.placed;
    if (bad && lostAt === null) lostAt = fr.t;
    if (!bad && lostAt !== null) {
      lost.push([lostAt, fr.t]);
      lostAt = null;
    }
  }
  if (lostAt !== null) lost.push([lostAt, Infinity]);
  const sec = (t: number) => (t - T0) / 1000;
  /** Landmark evidence for one counted lunge, from the recorded (unsmoothed) model output only. */
  const evidence = (x: { startMs: number; endMs: number }) => {
    const w = raw.filter((f) => f.t >= x.startMs && f.t <= x.endMs);
    const hipY = w.map((f) => (f.image[23]!.y + f.image[24]!.y) / 2);
    const torso = w.map((f) => Math.abs((f.image[11]!.y + f.image[12]!.y) / 2 - (f.image[23]!.y + f.image[24]!.y) / 2)).sort((a, b) => a - b);
    const torsoMed = torso[Math.floor(torso.length / 2)]!;
    const iBottom = hipY.indexOf(Math.max(...hipY));
    const b = w[iBottom]!;
    const seen = w.filter((f) => [23, 24, 25, 26].every((i) => (f.image[i]!.visibility ?? 0) >= 0.5)).length / w.length;
    return {
      bottomT: b.t,
      // Hips down and back up, in torso lengths (shoulder-to-hip, never needs the feet).
      down: (hipY[iBottom]! - hipY[0]!) / torsoMed,
      up: (hipY[iBottom]! - hipY.at(-1)!) / torsoMed,
      seen,
      // Left knee in front: the same image direction as the verified left-led lunges (person facing +x in this run).
      leftKneeAhead: b.image[25]!.x - b.image[26]!.x,
      anklesInPicture: b.image[27]!.y <= 1 && b.image[28]!.y <= 1,
    };
  };
  return { T0, sec, reps, lost, evidence, raw };
}

test("L-EV lunge (run 2): every verified lunge kept at its time and on the left; any extra is a real movement, never during tracking loss, never a duplicate", { skip }, (t) => {
  const x = lungeEvidence();
  const full = x.reps.filter((p) => p.type === "rep");
  const matched = new Set<(typeof full)[number]>();
  for (const v of VERIFIED_12) {
    const m = full.filter((p) => Math.abs(x.sec(p.endMs) - v) < 1.0);
    assert.equal(m.length, 1, `verified lunge ending ${v} s: counted ${m.length} times`);
    assert.equal(m[0]!.side, "left", `verified lunge ending ${v} s attributed ${m[0]!.side}`);
    matched.add(m[0]!);
  }
  // No duplicates: counted lunges never overlap in time.
  const sorted = [...full].sort((a, b) => a.startMs - b.startMs);
  for (let i = 1; i < sorted.length; i++) assert.ok(sorted[i]!.startMs >= sorted[i - 1]!.endMs, `overlapping lunges at ${x.sec(sorted[i]!.startMs).toFixed(2)} s`);
  // The smallest hip descent and return among the verified lunges is the bar for any extra one (no new threshold).
  const ref = [...matched].map((p) => x.evidence(p));
  const minDown = Math.min(...ref.map((e) => e.down));
  const minUp = Math.min(...ref.map((e) => e.up));
  for (const p of full) {
    const e = x.evidence(p);
    // Nothing counted with its bottom inside tracking loss, verified or not.
    const inLoss = x.lost.find(([a, b]) => e.bottomT >= a && e.bottomT <= b);
    assert.ok(!inLoss, `lunge ending ${x.sec(p.endMs).toFixed(2)} s has its bottom during tracking loss`);
    if (matched.has(p)) continue;
    const at = `extra lunge ${x.sec(p.startMs).toFixed(2)}-${x.sec(p.endMs).toFixed(2)} s`;
    assert.equal(p.side, "left", `${at}: side ${p.side}`);
    assert.ok(e.seen >= 0.5, `${at}: hips and knees seen in only ${(e.seen * 100).toFixed(0)}% of frames: not backed by the recording`);
    assert.ok(e.down >= minDown && e.up >= minUp, `${at}: hips down ${e.down.toFixed(2)} / up ${e.up.toFixed(2)} torso lengths, below the verified lunges (${minDown.toFixed(2)} / ${minUp.toFixed(2)})`);
    assert.ok(e.leftKneeAhead > 0, `${at}: left knee not in front at the bottom`);
    t.diagnostic(`${at}: movement backed by the recording (hips down ${e.down.toFixed(2)}, up ${e.up.toFixed(2)} torso lengths; hips+knees seen ${(e.seen * 100).toFixed(0)}%); depth ${e.anklesInPicture ? "seen" : "UNCERTAIN: ankles below the picture at the bottom"}`);
  }
  t.diagnostic(`counted ${full.length}: ${VERIFIED_12.length} verified, ${full.length - VERIFIED_12.length} extra`);
});

test("L-EV lunge (run 2): the lunge at about 36.9 s is never counted twice or on the wrong side", { skip }, () => {
  const x = lungeEvidence();
  const m = x.reps.filter((p) => p.type === "rep" && x.sec(p.endMs) >= MISSED_369[0] && x.sec(p.endMs) <= MISSED_369[1]);
  assert.ok(m.length <= 1 && m.every((p) => p.side === "left"));
});

test("step-room guidance (run 2): if the engine gives it, the app gets it once, before the first lunge, naming the bottom edge", { skip }, (t) => {
  const r = runs()[2]!;
  const def = getExercise("forward-lunge")!;
  const tr = new ExerciseTracker(def, { placement: true, framing: framingFor(def) });
  const sm = new PoseSmoother();
  const flips = r.events.filter((e) => e.kind === "counting").map((e) => ({ t: e.t, on: e.value === true }));
  const on = (t: number) => flips.reduce((o, x) => (x.t <= t ? x.on : o), false);
  const hints: { at: number; edges: readonly string[] }[] = [];
  let firstRepStart = Infinity;
  for (const f of r.frames) {
    if (!f.pf) continue;
    const fr = sm.apply(unpackDiagFrame(f.pf));
    if (!on(fr.t)) continue;
    const ev = tr.update(fr) as { type: string; rep?: { startMs: number } }[];
    for (const e of ev) if (e.type === "rep" && e.rep) firstRepStart = Math.min(firstRepStart, e.rep.startMs);
    const room = roomIssueOf(ev);
    if (room) hints.push({ at: fr.t, edges: room.edges });
  }
  t.diagnostic(`step-room hints: ${hints.map((h) => `${((h.at - r.startedAt) / 1000).toFixed(1)} s ${h.edges.join("+")}`).join(", ") || "none (engine without step-room guidance)"}`);
  const early = hints.filter((h) => h.at < firstRepStart);
  assert.ok(early.length <= 1, "at most once during the first set-up");
  assert.ok(early.every((h) => h.edges.includes("bottom")));
});

test("OPEN (lunge framing, run 2): the lunge at about 36.9 s (feet below the picture) is counted once, on the left", { skip, todo: "open: feet out of the picture; must not be solved by guessing landmarks" }, () => {
  const x = lungeEvidence();
  const m = x.reps.filter((p) => p.type === "rep" && x.sec(p.endMs) >= MISSED_369[0] && x.sec(p.endMs) <= MISSED_369[1]);
  assert.equal(m.length, 1, "still missed");
});

test("OPEN (Defect A, lunge): the lunge right after re-placement (about 30 s) counts", { skip, todo: "defect A recovery is squat-only in the attempt-3 candidate" }, () => {
  const { r, events } = replayRun(2, "forward-lunge");
  const t = (e: { endMs: number }) => (e.endMs - r.startedAt) / 1000;
  assert.ok(events.some((e) => e.type === "rep" && t(e) > 29.5 && t(e) < 32.5));
});

test("OPEN (calf raise, run 1): no rep is accepted while the engine's own view check says the person is not side-on", { skip, todo: "calf view/visibility: needs frozen criteria and owner approval" }, () => {
  const { events, frames } = replayRun(1, "calf-raise");
  for (const e of events.filter((x) => x.type === "rep")) {
    const w = frames.filter((f) => f.t >= e.startMs && f.t <= e.endMs);
    const side = w.filter((f) => f.view === "side").length / w.length;
    assert.ok(side >= 0.5, `rep ending ${e.endMs}: side-on in ${(side * 100).toFixed(0)}% of its frames, peak ${e.peak.toFixed(1)} cm`);
  }
});
