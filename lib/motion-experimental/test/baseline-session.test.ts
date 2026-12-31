/**
 * Sprint 3 Day 6 (criteria bench/results/2026-12-31-sprint3-day6/CRITERIA.md), row S3-9: the personal baseline
 * controller. UNIT, on synthetic poses (test/synthetic.ts). Nothing here is a clinical accuracy or a clinical limit.
 * S3-9d's frozen check on seed 501 is bench/sprint-3/baseline-session.ts; the restricted case here is a unit check.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import * as assessmentModule from "../src/assessment/index.ts";
import {
  BASELINE_PROMPTS, BaselineSession, makeRecord, verifyChain, type AssessmentRecord, type PrescribedLimits,
} from "../src/assessment/index.ts";
import { getExercise } from "../src/exercises/index.ts";
import { ExerciseTracker } from "../src/tracker.ts";
import type { ExerciseDefinition, PoseFrame } from "../src/types.ts";
import { makeFrame, type PoseParams } from "./synthetic.ts";

const squat = getExercise("squat")!;
const abduction = getExercise("shoulder-abduction")!;
const DT = 1000 / 30;
const FORBIDDEN = /\b(further|more|deeper|push|harder|beyond)\b/i;
const REP_COUNT = /\d+\s*(x\b|times|reps?\b|repetitions)/i;

/** One movement every 3.5 s: 2 s cosine out and back, then 1.5 s still. */
function params(def: ExerciseDefinition, peak: number, k: number, u: number): PoseParams {
  const v = peak * (0.5 - 0.5 * Math.cos(2 * Math.PI * u));
  if (def.id === "squat") return { kneeFlex: v };
  return k % 2 === 0 ? { abdL: v } : { abdR: v };
}

interface Run { s: BaselineSession; prompts: Set<string>; record: AssessmentRecord | null; frames: PoseFrame[] }

async function runSession(def: ExerciseDefinition, o: { limits: PrescribedLimits | null; peak: number; moves?: number; painBefore?: number | null; painAfter?: number | null; stopAtMs?: number }): Promise<Run> {
  const s = new BaselineSession(def, { limits: o.limits, engineVersion: "s3d6-test" });
  const prompts = new Set<string>([s.prompt]);
  const frames: PoseFrame[] = [];
  let t = 0;
  s.cameraQuality(t, { ok: true });
  prompts.add(s.prompt);
  const feed = (p: PoseParams) => {
    const f = makeFrame(t, p); frames.push(f);
    s.frame(f); prompts.add(s.prompt); t += DT;
  };
  while (s.step === "neutral" && t < 10_000) feed({});
  assert.equal(s.step, "pain-before", "neutral captured");
  s.painBefore(t, o.painBefore === undefined ? 2 : o.painBefore);
  prompts.add(s.prompt);
  for (const end = t + 1500; t < end;) feed({});
  const moves = o.moves ?? 4;
  for (let k = 0; k < moves; k++) {
    const start = t;
    while (t < start + 2000) { feed(params(def, o.peak, k, (t - start) / 2000)); if (o.stopAtMs !== undefined && t >= o.stopAtMs) { s.stop(t); prompts.add(s.prompt); return { s, prompts, record: null, frames }; } }
    for (const end = t + 1500; t < end;) feed({});
  }
  s.finishMovements(t);
  prompts.add(s.prompt);
  if (o.painAfter !== undefined) s.painAfter(t, o.painAfter);
  const record = await s.makeBaseline("2026-12-31T12:00:00Z");
  prompts.add(s.prompt);
  return { s, prompts, record, frames };
}

const limits = (safetyMax: number | null, side: PrescribedLimits["side"] = "both"): PrescribedLimits => ({
  versionId: "lim-v1", metric: "test", unit: "deg", side, workingMin: null, workingMax: null, safetyMax,
});

test("S3-9a no prompt asks for more or gives a repetition count; tracker cues never reach the prompts; no target in state or record", async () => {
  for (const p of Object.values(BASELINE_PROMPTS)) {
    assert.doesNotMatch(p, FORBIDDEN, p);
    assert.doesNotMatch(p, REP_COUNT, p);
  }
  assert.doesNotMatch(BASELINE_PROMPTS.movements, /\d/, "the movement prompt has no number at all");
  // A partial arm raise: the bare tracker gives its own coaching cue on it ...
  const bare = new ExerciseTracker(abduction, {});
  const cues: string[] = [];
  const r = await runSession(abduction, { limits: null, peak: 100 });
  for (const f of r.frames) for (const e of bare.update(f)) if (e.type === "partial") cues.push(JSON.stringify(e.cue));
  assert.ok(cues.length > 0, "control: the tracker itself produced partial cues on these frames");
  // ... and none of it reaches the baseline session's prompts.
  const allowed = new Set<string>(Object.values(BASELINE_PROMPTS));
  for (const p of r.prompts) assert.ok(allowed.has(p), `unexpected prompt: ${p}`);
  assert.equal(r.s.step, "done");
  const keys = (v: unknown, out: string[] = []): string[] => {
    if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) { out.push(k); keys(x, out); }
    return out;
  };
  for (const k of [...keys(r.s.state()), ...keys(r.record)]) assert.doesNotMatch(k, /target|goal|repsToDo|remaining/i, `key ${k}`);
});

test("S3-9b prescribed limits are read only: the engine keeps its own copy and never returns or writes one", async () => {
  const given = limits(120);
  const s = new BaselineSession(abduction, { limits: given, engineVersion: "t" });
  given.safetyMax = 1000; // the caller changes its own object afterwards
  assert.ok(!Object.isFrozen(given), "the caller's object is not touched");
  assert.equal(s.limitVersionId, "lim-v1");
  // Nothing on the session writes or returns a limit: the only limit member is the read-only version id.
  const members = Object.getOwnPropertyNames(Object.getPrototypeOf(s)).filter((n) => n !== "constructor");
  assert.deepEqual(members.filter((n) => /limit/i.test(n)), ["limitVersionId"]);
  const desc = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(s), "limitVersionId")!;
  assert.equal(desc.set, undefined, "no setter");
  assert.deepEqual(Object.keys(s), [], "no public fields");
  for (const name of Object.keys(assessmentModule)) assert.doesNotMatch(name, /^(set|write|update|raise|propose|save)/i, `exported ${name}`);
  // The engine still uses 120 (its copy), not the caller's 1000.
  const r = await runSession(abduction, { limits: given, peak: 145 });
  assert.ok(r.s.safetyEvents().some((e) => e.kind === "beyond-prescribed-limit" && e.limit === 1000) === false);
  const fresh = await runSession(abduction, { limits: limits(120), peak: 145 });
  const ev = fresh.s.safetyEvents().filter((e) => e.kind === "beyond-prescribed-limit");
  assert.ok(ev.length > 0 && ev.every((e) => e.limit === 120 && e.limitVersionId === "lim-v1"));
  const json = JSON.stringify([fresh.s.state(), fresh.record, fresh.s.timeline()]);
  assert.doesNotMatch(json, /safetyMax|workingMin|workingMax/, "limit values are never returned in state, record or timeline");
});

test("S3-9b a limit copied on entry: changing the caller's object does not change the engine's events", async () => {
  const given = limits(120);
  const s = new BaselineSession(abduction, { limits: given, engineVersion: "t" });
  given.safetyMax = 1000;
  given.versionId = "tampered";
  let t = 0;
  s.cameraQuality(t, { ok: true });
  while (s.step === "neutral") { s.frame(makeFrame(t, {})); t += DT; }
  s.painBefore(t, 1);
  for (let k = 0; k < 2; k++) { const st = t; while (t < st + 2000) { s.frame(makeFrame(t, params(abduction, 145, k, (t - st) / 2000))); t += DT; } for (const e = t + 1500; t < e;) { s.frame(makeFrame(t, {})); t += DT; } }
  const ev = s.safetyEvents().filter((e) => e.kind === "beyond-prescribed-limit");
  assert.equal(ev.length, 2);
  assert.ok(ev.every((e) => e.limit === 120 && e.limitVersionId === "lim-v1"));
  assert.equal(s.limitVersionId, "lim-v1");
});

test('S3-9c "no limit set" gives no limit event; a set safety limit gives one event per movement', async () => {
  assert.throws(() => new BaselineSession(abduction, { limits: undefined as unknown as null, engineVersion: "t" }), /no limit set/);
  const none = await runSession(abduction, { limits: null, peak: 160, moves: 6 });
  assert.equal(none.s.safetyEvents().filter((e) => e.kind === "beyond-prescribed-limit").length, 0);
  assert.equal(none.s.timeline().filter((e) => e.kind === "safety-event").length, 0);
  assert.equal(none.record!.limitVersionId, null);
  assert.equal(none.s.limitVersionId, null);
  // A set safety maximum with no value past it: also no event.
  const below = await runSession(abduction, { limits: limits(170), peak: 145, moves: 4 });
  assert.equal(below.s.safetyEvents().length, 0);
  // Arm raise (metric rises): 6 movements to 145 past a 120 limit -> 6 events, sides alternate.
  const arm = await runSession(abduction, { limits: limits(120), peak: 145, moves: 6 });
  const ev = arm.s.safetyEvents().filter((e) => e.kind === "beyond-prescribed-limit");
  assert.equal(ev.length, 6);
  assert.deepEqual(ev.map((e) => e.side), ["left", "right", "left", "right", "left", "right"]);
  for (const e of ev) {
    assert.equal(e.shownLive, false);
    assert.equal(e.value!.unit, "deg");
    assert.equal(e.value!.uncertainty, 7.5);
    assert.equal(typeof e.beyondWithUncertainty, "boolean");
  }
  assert.equal(arm.record!.limitVersionId, "lim-v1");
  // Limit on one side only.
  const left = await runSession(abduction, { limits: limits(120, "left"), peak: 145, moves: 6 });
  assert.deepEqual(left.s.safetyEvents().map((e) => e.side), ["left", "left", "left"]);
  // Squat (knee angle falls as the person goes down): past = below the limit. 4 movements of 80 deg knee bend
  // (angle about 100) past a limit of 130 -> 4 events.
  const sq = await runSession(squat, { limits: limits(130), peak: 80, moves: 4 });
  const sev = sq.s.safetyEvents().filter((e) => e.kind === "beyond-prescribed-limit");
  assert.equal(sev.length, 4);
  assert.ok(sev.every((e) => e.side === null && e.value!.value! < 130));
});

test("S3-9d (unit) a restricted movement makes a baseline: squat 30 deg and arm raise 50 deg", async () => {
  for (const [def, peak] of [[squat, 30], [abduction, 50]] as const) {
    const r = await runSession(def, { limits: null, peak, moves: 6 });
    assert.equal(r.record!.kind, "baseline");
    assert.ok(r.record!.summaries.length > 0, `${def.id}: has summaries`);
    for (const sm of r.record!.summaries) {
      assert.ok(sm.usable, `${def.id} ${sm.side}: usable (${sm.reasons.join("; ")})`);
      assert.ok(sm.trials >= 3, `${def.id} ${sm.side}: ${sm.trials} trials`);
      assert.ok(sm.activeRange !== null);
    }
  }
});

test("S3-9e pain before is required, stored as given (0 is 0, not answered is null); pain after stored", async () => {
  const s = new BaselineSession(squat, { limits: null, engineVersion: "t" });
  s.cameraQuality(0, { ok: true });
  assert.throws(() => s.finishMovements(0), /not "movements"/, "no movement step before pain before");
  let t = 0;
  while (s.step === "neutral") { s.frame(makeFrame(t, {})); t += DT; }
  assert.throws(() => s.finishMovements(t), /pain-before/);
  assert.throws(() => s.painBefore(t, 11), RangeError);
  assert.throws(() => s.painBefore(t, 2.5), RangeError);
  assert.throws(() => s.painBefore(t, -1), RangeError);
  const zero = await runSession(squat, { limits: null, peak: 30, painBefore: 0, painAfter: 3 });
  assert.deepEqual(zero.record!.pain, { before: 0, after: 3 });
  const unanswered = await runSession(squat, { limits: null, peak: 30, painBefore: null });
  assert.deepEqual(unanswered.record!.pain, { before: null, after: null });
  const tl = zero.s.timeline().filter((e) => e.kind === "pain-report");
  assert.deepEqual(tl.map((e) => [e.ref, e.detail]), [["before", "0"], ["after", "3"]]);
});

test("S3-9e the camera check must pass first; stopping makes no record and logs the stop", async () => {
  const s = new BaselineSession(squat, { limits: null, engineVersion: "t" });
  s.cameraQuality(0, { ok: false, reasons: ["feet out of the picture"] });
  assert.equal(s.step, "camera-quality");
  assert.throws(() => s.painBefore(0, 1));
  const r = await runSession(abduction, { limits: limits(120), peak: 145, stopAtMs: 6500 });
  assert.equal(r.s.step, "stopped");
  assert.equal(r.s.prompt, BASELINE_PROMPTS.stopped);
  assert.ok(r.s.safetyEvents().some((e) => e.kind === "stopped-by-patient" && e.shownLive === false));
  await assert.rejects(r.s.makeBaseline("2026-12-31T00:00:00Z"));
  assert.equal(r.s.timeline().at(-1)!.kind, "exercise-end");
});

test("S3-9f the baseline record chains with a weekly record and verifies; changing the stored pain breaks it", async () => {
  const r = await runSession(squat, { limits: limits(130), peak: 30, painBefore: 4, painAfter: 4 });
  const base = r.record!;
  const { hash: _h, schema: _s, previousHash: _p, ...content } = base;
  const week1 = await makeRecord({ ...content, kind: "weekly", week: 1, createdAt: "2027-01-07T12:00:00Z" }, base);
  assert.deepEqual(await verifyChain([base, week1]), { ok: true });
  const tampered = structuredClone(base) as AssessmentRecord & { pain: { before: number | null } };
  tampered.pain.before = 1;
  assert.equal((await verifyChain([tampered, week1])).ok, false);
  assert.ok(Object.isFrozen(base) && Object.isFrozen(base.pain!), "records stay immutable");
});
