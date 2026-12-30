/**
 * Weekly assessment engine foundations (Sprint 2 Day 6, criteria bench/results/2026-12-30-sprint2-day6/CRITERIA.md,
 * rules D6-1 and D6-3 to D6-6). SIMULATED: synthetic poses only; nothing here is a clinical accuracy.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  calibrate, compareToBaseline, makeRecord, protocolFor, protocolHash, summarise, trialsFrom, verifyChain,
  type AssessmentRecord, type RecordContent,
} from "../src/assessment/index.ts";
import { getExercise } from "../src/exercises/index.ts";
import { ExerciseTracker } from "../src/tracker.ts";
import type { PoseFrame } from "../src/types.ts";
import { makeFrame, type PoseParams } from "./synthetic.ts";

const squat = getExercise("squat")!;
const abduction = getExercise("shoulder-abduction")!;
const DT = 1000 / 30;

function still(ms: number, p: PoseParams = {}, t0 = 0): PoseFrame[] {
  const out: PoseFrame[] = [];
  for (let t = t0; t < t0 + ms; t += DT) out.push(makeFrame(t, p));
  return out;
}

/** Standing, then `n` reps rising to `peak` (cos cycle of `cycleMs`), each with params from `at(value, k)`. */
function session(n: number, peak: number, at: (v: number, k: number) => PoseParams, cycleMs = 2400, base: PoseParams = {}): PoseFrame[] {
  const frames = still(2500, { ...base, ...at(0, 0) });
  let t = 2500;
  for (let k = 0; k < n; k++) {
    for (const t0 = t; t < t0 + cycleMs; t += DT) frames.push(makeFrame(t, { ...base, ...at(peak * (1 - Math.cos(2 * Math.PI * (t - t0) / cycleMs)) / 2, k) }));
    for (const t1 = t; t < t1 + 1000; t += DT) frames.push(makeFrame(t, { ...base, ...at(0, k) }));
  }
  for (const t1 = t; t < t1 + 1500; t += DT) frames.push(makeFrame(t, { ...base, ...at(0, n) }));
  return frames;
}

function measure(def = squat, frames: PoseFrame[], calFrames = still(2000)) {
  const tr = new ExerciseTracker(def, {});
  for (const f of frames) tr.update(f);
  const cal = calibrate(def, calFrames);
  return { cal, summaries: summarise(def.id, def.metric.unit, trialsFrom(tr.finish().reps, cal), cal) };
}

async function record(def: typeof squat, frames: PoseFrame[], prev: AssessmentRecord | null, o: { view?: "front" | "side"; week?: number; calFrames?: PoseFrame[] } = {}) {
  const { cal, summaries } = measure(def, frames, o.calFrames);
  const protocol = protocolFor(def.id, { view: o.view ?? "front", laterality: def.laterality });
  const content: RecordContent = {
    kind: prev ? "weekly" : "baseline", week: o.week ?? (prev ? prev.week + 1 : 0), createdAt: "2026-12-30T10:00:00Z",
    exerciseId: def.id, protocolId: protocol.id, protocolHash: await protocolHash(protocol), engineVersion: "test",
    calibration: { accepted: cal.accepted, reasons: cal.reasons, sides: cal.sides, turnDeg: cal.turnDeg, view: cal.view, shoulderToTorso: cal.shoulderToTorso },
    summaries, evidence: { tier: "SIMULATED", clinicallyValidated: false },
  };
  return makeRecord(content, prev);
}

const squats = (peak = 90) => session(5, peak, (v) => ({ kneeFlex: v }));
const abductions = () => session(6, 120, (v, k) => (k % 2 ? { abdR: v } : { abdL: v }));

// D6-1
test("D6-1: a still capture is accepted, with its start value and view", () => {
  const c = calibrate(squat, still(2000));
  assert.equal(c.accepted, true, c.reasons.join("; "));
  assert.equal(c.sides.length, 1);
  assert.ok(Math.abs(c.sides[0]!.start - 180) < 8, String(c.sides[0]!.start));
  assert.equal(c.view, "front");
});

test("D6-1: a slow movement held at the top for 80 % of the window is rejected (H11 case)", () => {
  const frames: PoseFrame[] = [];
  for (let t = 0; t < 2000; t += DT) frames.push(makeFrame(t, { kneeFlex: t < 400 ? 30 * t / 400 : 30 }));
  const c = calibrate(squat, frames);
  assert.equal(c.accepted, false);
  assert.match(c.reasons.join(";"), /moved/);
});

test("D6-1: too short a capture is rejected", () => {
  const c = calibrate(squat, still(900));
  assert.equal(c.accepted, false);
  assert.match(c.reasons.join(";"), /needs 1500 ms/);
});

// D6-3
test("D6-3: alternating sessions put every trial on the side that moved", () => {
  const { summaries } = measure(abduction, abductions());
  const sides = summaries.map((s) => s.side).sort();
  assert.deepEqual(sides, ["left", "right"]);
  for (const s of summaries) { assert.ok(s.trials >= 2, `${s.side}: ${s.trials}`); assert.ok(s.peak.median > 90, `${s.side} peak ${s.peak.median}`); }
});

test("D6-3: partial reps are measured (a limited range is still a baseline) and flagged", () => {
  const tr = new ExerciseTracker(abduction, {});
  for (const f of abductions()) tr.update(f);
  const trials = trialsFrom(tr.finish().reps, null);
  assert.ok(trials.length >= 4);
  assert.ok(trials.every((t) => t.reachedTarget === false && t.activeRange !== null && t.activeRange > 100));
});

test("D6-3: a one-sided session gives only that side", () => {
  const { summaries } = measure(abduction, session(4, 120, (v) => ({ abdR: v })));
  assert.deepEqual(summaries.map((s) => s.side), ["right"]);
});

// D6-4
test("D6-4: every summary carries an uncertainty band, reliability, and is never clinically validated", () => {
  const { summaries } = measure(squat, squats());
  assert.equal(summaries.length, 1);
  const s = summaries[0]!;
  assert.ok(s.uncertainty >= 7.5);
  assert.equal(s.clinicallyValidated, false);
  assert.equal(s.reliability.quantity, "relative-range");
  assert.ok(s.activeRange && s.activeRange.median > 60, JSON.stringify(s.activeRange));
  assert.equal(s.usable, true, s.reasons.join("; "));
});

test("D6-4: an image-plane metric in a side view is marked not usable", () => {
  const side = getExercise("side-bend")!;
  const trials = [{ side: "left" as const, startMs: 0, start: 0, startSource: "calibration" as const, peak: 30, activeRange: 30, turnAtPeak: 80, confidence: "ok" as const, reachedTarget: true }];
  const [s] = summarise(side.id, "deg", trials, null);
  assert.equal(s!.usable, false);
});

// D6-5
test("D6-5: records are frozen, hashes deterministic, and hold no landmark or image data", async () => {
  const frames = squats();
  const a = await record(squat, frames, null), b = await record(squat, frames, null);
  assert.equal(a.hash, b.hash);
  assert.ok(Object.isFrozen(a) && Object.isFrozen(a.summaries) && Object.isFrozen(a.summaries[0]));
  assert.throws(() => { (a as { week: number }).week = 3; });
  const json = JSON.stringify(a);
  assert.doesNotMatch(json, /"(image|world|landmarks|visibility|frames?Data)"/);
  assert.equal((await verifyChain([a])).ok, true);
});

test("D6-5: changing any field, or reordering the chain, fails verification", async () => {
  const base = await record(squat, squats(), null);
  const w1 = await record(squat, squats(), base);
  const w2 = await record(squat, squats(), w1);
  assert.equal((await verifyChain([base, w1, w2])).ok, true);
  assert.equal((await verifyChain([base, w2, w1])).ok, false);
  assert.equal((await verifyChain([w1, base])).ok, false);
  const tampered = structuredClone(w1) as AssessmentRecord;
  (tampered.summaries[0]!.peak as { median: number }).median += 1;
  assert.equal((await verifyChain([base, tampered, w2])).ok, false);
  const relinked = { ...structuredClone(w2), previousHash: base.hash } as AssessmentRecord;
  assert.equal((await verifyChain([base, w1, relinked])).ok, false);
  await assert.rejects(makeRecord({ ...structuredClone(w1), kind: "weekly" } as RecordContent, null));
});

// D6-6
test("D6-6: the same synthetic person twice is within measurement uncertainty", async () => {
  const base = await record(squat, squats(90), null);
  const w = await record(squat, squats(90), base);
  const c = compareToBaseline(base, w);
  assert.equal(c.sides[0]!.verdict, "within-uncertainty");
  assert.equal(c.clinicallyValidated, false);
});

test("D6-6: 20 deg more range is beyond measurement uncertainty", async () => {
  const base = await record(squat, squats(70), null);
  const w = await record(squat, squats(90), base);
  const c = compareToBaseline(base, w);
  assert.equal(c.sides[0]!.verdict, "beyond-uncertainty", JSON.stringify(c.sides[0]));
  assert.ok(c.sides[0]!.delta.activeRange! > 10);
});

test("D6-6: a different protocol or a different view is not comparable", async () => {
  const base = await record(squat, squats(), null);
  const otherProtocol = await record(squat, squats(), base, { view: "side" });
  assert.equal(compareToBaseline(base, otherProtocol).sides[0]!.verdict, "not-comparable");
  const turned = await record(squat, session(5, 90, (v) => ({ kneeFlex: v }), 2400, { turn: 80 }), base, { calFrames: still(2000, { turn: 80 }) });
  const c = compareToBaseline(base, turned);
  assert.equal(c.sides[0]!.verdict, "not-comparable");
  assert.match(c.sides[0]!.reasons.join(";"), /different view/);
});

test("D6-6: left/right difference is reported with its uncertainty", async () => {
  const base = await record(abduction, abductions(), null);
  const lr = compareToBaseline(base, await record(abduction, abductions(), base)).leftRight;
  assert.ok(lr.baseline && lr.weekly);
  assert.ok(lr.baseline.uncertainty >= 7.5 * Math.SQRT2 - 1e-9);
  assert.equal(lr.baseline.beyondUncertainty, false);
});

// Day 7, rule L-1 (frozen with a 40 deg squat; that case FAILS, see the limitation test below): a limited range is
// measured, never classified as correct or safe.
test("L-1: limited-range squat (50 deg) and arm raise (90 deg) are measured, flagged short of target, and never called correct or safe", async () => {
  const banned = /^(correct|safe|safety|good|normal|pass|passed|score|ok|quality|verdict)$/i;
  const bannedValue = /\b(correct|safe|good form|normal|healthy|improv|worse|better)\b/i;
  const walk = (v: unknown, path: string): string[] => {
    if (v && typeof v === "object") return Object.entries(v).flatMap(([k, x]) => [...(banned.test(k) && k !== "verdict" ? [`${path}.${k}`] : []), ...walk(x, `${path}.${k}`)]);
    return typeof v === "string" && bannedValue.test(v) ? [`${path}=${v}`] : [];
  };
  for (const [def, frames] of [[squat, squats(50)], [abduction, session(6, 92, (v, k) => (k % 2 ? { abdR: v } : { abdL: v }))]] as const) {
    const tr = new ExerciseTracker(def, {});
    for (const f of frames) tr.update(f);
    const trials = trialsFrom(tr.finish().reps, null);
    assert.ok(trials.length >= 3, `${def.id}: ${trials.length} trials`);
    assert.ok(trials.every((t) => t.reachedTarget === false && t.activeRange !== null && t.activeRange > 20), JSON.stringify(trials.map((t) => [t.reachedTarget, t.activeRange])));
    const base = await record(def, frames, null);
    const cmp = compareToBaseline(base, await record(def, frames, base));
    assert.deepEqual(walk(trials, "trials"), []);
    assert.deepEqual(walk(base, "record"), []);
    assert.deepEqual(walk(cmp, "comparison"), []);
    assert.ok(cmp.sides.every((s) => ["beyond-uncertainty", "within-uncertainty", "not-comparable"].includes(s.verdict)));
  }
});

test("L-1 limitation (Day 7, failed rule, Sprint 3): a squat to 40 deg or an arm raise to 80 deg gives the assessment no trial", () => {
  for (const [def, frames] of [[squat, squats(40)], [abduction, session(6, 80, (v, k) => (k % 2 ? { abdR: v } : { abdL: v }))]] as const) {
    const tr = new ExerciseTracker(def, {});
    for (const f of frames) tr.update(f);
    assert.equal(trialsFrom(tr.finish().reps, null).length, 0, `${def.id}: below half the target range nothing is recorded today`);
  }
});
