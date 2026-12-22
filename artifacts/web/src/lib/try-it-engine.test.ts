/** R5 (camera reconciliation 19 Dec 2026): Try it uses the same engine gate as a prescribed session. */
import assert from "node:assert/strict";
import { test } from "node:test";
import * as original from "@kynex/motion";
import * as experimental from "@kynex/motion-experimental";

Object.assign(globalThis, { __KYNEX_APP_BUILD__: "test", __KYNEX_ENGINE_VERSION_ORIGINAL__: "test", __KYNEX_ENGINE_VERSION_EXPERIMENTAL__: "test" });
const store = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
};
const { motionEngine } = await import("./engine.ts");
const { tryItEngine } = await import("./try-it-engine.ts");

const squat = original.getExercise("squat")!;

test("TI3: while the account is loading there is no engine, so Try it cannot start", () => {
  assert.equal(tryItEngine(null, squat), null);
});

// Rewritten 19 Dec 2026 (owner decision "one engine for every patient", U1/U2): TI1 asserted that real patients and staff
// keep the original engine in Try it. Now every account gets the one engine there, as in prescribed sessions.
test("TI1 (U2): real patients and staff get the same engine as test accounts in Try it", () => {
  store.set("kynex-motion-engine", "original"); // a choice saved by an older build changes nothing
  for (const account of [false, undefined, true]) {
    const engine = motionEngine(account);
    const t = tryItEngine(engine, squat)!;
    assert.equal(t.routed, true, String(account));
    assert.equal(t.def, experimental.getExercise("squat"));
    assert.ok(t.makeTracker({}) instanceof experimental.ExerciseTracker);
    assert.ok(t.makeCoach() instanceof experimental.VoiceCoach);
    assert.equal(t.camera, engine);
  }
});

test("TI2: a test account on the experimental engine gets its tracker, definition, coach and camera switches", () => {
  store.set("kynex-motion-engine", "experimental");
  const engine = motionEngine(true);
  const t = tryItEngine(engine, squat)!;
  assert.equal(t.routed, true);
  assert.equal(t.def, experimental.getExercise("squat"));
  assert.notEqual(t.def, squat);
  assert.ok(t.makeTracker({}) instanceof experimental.ExerciseTracker);
  assert.ok(t.makeCoach() instanceof experimental.VoiceCoach);
  assert.equal(t.camera, engine);
  assert.equal(t.camera?.switches.subjectContinuity, true);
});

test("TI2: every exercise in the original library resolves in the experimental engine (no silent fallback)", () => {
  store.set("kynex-motion-engine", "experimental");
  const engine = motionEngine(true);
  const defs = (Array.isArray(original.EXERCISES) ? original.EXERCISES : Object.values(original.EXERCISES)) as original.ExerciseDefinition[];
  for (const d of defs) assert.equal(tryItEngine(engine, d)!.routed, true, d.id);
});

test("fail closed: an experimental engine without the exercise falls back to the original path", () => {
  store.set("kynex-motion-engine", "experimental");
  const engine = { ...motionEngine(true), getExercise: () => undefined };
  const t = tryItEngine(engine, squat)!;
  assert.equal(t.routed, false);
  assert.ok(t.makeTracker({}) instanceof original.ExerciseTracker);
});


test("practice receives the same reviewed peak refinement as prescribed sessions; research stays gated", () => {
  const opts = (account: boolean) => {
    const tracker = tryItEngine(motionEngine(account), squat)!.makeTracker({});
    return (tracker as unknown as { opts: { resetCycleOnReacquisition?: boolean; peakRefinement?: boolean; sideContinuity?: boolean; suspectGraceMs?: number } }).opts;
  };
  store.set("kynex-camera-switches", JSON.stringify({ repPeakRefinement: false, measurementSideContinuity: true, jointJumpAdaptive: true }));
  try {
    assert.equal(opts(false).resetCycleOnReacquisition, true);
    assert.equal(opts(false).peakRefinement, true);
    assert.equal(opts(false).sideContinuity, undefined);
    assert.equal(opts(false).suspectGraceMs, undefined);
    assert.equal(opts(true).peakRefinement, undefined);
    assert.equal(opts(true).sideContinuity, true);
    assert.equal(opts(true).suspectGraceMs, experimental.HOLD_MS);
  } finally { store.delete("kynex-camera-switches"); }
});
