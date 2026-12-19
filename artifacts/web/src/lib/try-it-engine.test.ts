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

test("TI1: real patients and staff keep the original tracker, coach, definition and camera path", () => {
  store.set("kynex-motion-engine", "experimental"); // a saved choice must not leak to a non-test account
  for (const account of [false, undefined]) {
    const t = tryItEngine(motionEngine(account), squat)!;
    assert.equal(t.routed, false);
    assert.equal(t.def, squat);
    assert.ok(t.makeTracker({}) instanceof original.ExerciseTracker);
    assert.ok(t.makeCoach() instanceof original.VoiceCoach);
    assert.equal(t.camera, undefined, "useCamera gets no engine, exactly as before");
  }
});

test("TI1: a test account that chose the original engine also keeps the original path", () => {
  store.set("kynex-motion-engine", "original");
  const t = tryItEngine(motionEngine(true), squat)!;
  assert.equal(t.routed, false);
  assert.ok(t.makeTracker({}) instanceof original.ExerciseTracker);
  assert.equal(t.camera, undefined);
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
