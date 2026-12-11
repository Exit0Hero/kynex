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

for (const [i, id] of [[0, "squat"], [1, "calf-raise"], [2, "forward-lunge"]] as const)
  test(`fixture fidelity: run ${i} (${id}) replays to the same engine events as on the phone`, { skip }, () => {
    const { r, events } = replayRun(i, id);
    const live = liveOf(r);
    assert.deepEqual(events.map((e) => e.type), live.map((e) => e.kind));
    for (let k = 0; k < live.length; k++) assert.ok(Math.abs(events[k]!.at - live[k]!.t) < 1000, `event ${k} at ${events[k]!.at} vs live ${live[k]!.t}`);
  });

test("P3 lunge (run 2): 12 complete lunges all on the left; only 5 accepted, the rest ask for the right side, no success sound", { skip }, () => {
  const { r, def, frames, events } = replayRun(2, "forward-lunge");
  assert.equal(events.filter((e) => e.type === "rep").length, 12);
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
