/**
 * Runtime check of the engine gate. Since 19 Dec 2026 (owner decision, criteria U1): one engine for every account; the
 * original engine is a frozen offline baseline and is never used live.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

// Vite replaces this at build time; tests define it.
Object.assign(globalThis, { __KYNEX_APP_BUILD__: "test", __KYNEX_ENGINE_VERSION_ORIGINAL__: "test", __KYNEX_ENGINE_VERSION_EXPERIMENTAL__: "test" });
const store = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
};
const { motionEngine } = await import("./engine.ts");
const { EXPERIMENTAL_SWITCHES } = await import("./camera-switches.ts");
const original = await import("@kynex/motion");
const experimental = await import("@kynex/motion-experimental");

// Rewritten 19 Dec 2026 (owner decision "one engine for every patient", criteria U1): this test asserted that real
// patients get the original engine. It now asserts the new rule: everyone gets the one engine, a saved choice from an
// older build changes nothing, and research overrides reach test accounts only.
test("engine gate (U1): every account gets the one engine; a saved 'original' choice is ignored", () => {
  for (const saved of ["original", "experimental", null]) {
    if (saved === null) store.delete("kynex-motion-engine"); else store.set("kynex-motion-engine", saved);
    for (const account of [false, true, undefined]) {
      const e = motionEngine(account);
      assert.equal(e.choice, "experimental", `${saved} / ${account}`);
      assert.equal(e.ExerciseTracker, experimental.ExerciseTracker);
      assert.notEqual(e.ExerciseTracker, original.ExerciseTracker, "the original engine is never used live");
      assert.equal(e.framingText, experimental.framingText);
    }
  }
});

test("engine gate (U1/U3): camera-switch overrides apply to test accounts only; real patients get the reviewed defaults", () => {
  store.set("kynex-camera-switches", JSON.stringify({ secondaryVerification: true, secondaryLightning: true, twoPersonDetection: false }));
  const real = motionEngine(false), test1 = motionEngine(true);
  assert.equal(test1.switches.secondaryVerification, true);
  assert.equal(test1.switches.twoPersonDetection, false);
  assert.deepEqual(real.switches, EXPERIMENTAL_SWITCHES);
  assert.equal(real.switches.displayLegIdentity, false, "stage 1: real patients unchanged");
  assert.equal(test1.switches.displayLegIdentity, true, "stage 1: leg identity on by default for test accounts");
  assert.deepEqual(motionEngine(undefined).switches, EXPERIMENTAL_SWITCHES);
  store.delete("kynex-camera-switches");
});

// PR-3 (20 Dec 2026, docs/camera-evidence/2026-12-20_peak-refinement-criteria.md): rep peak refinement is on for every
// patient; a test account can still switch it off for research.
test("PR-3: real patients get rep peak refinement; a test override can switch it off", () => {
  store.delete("kynex-camera-switches");
  for (const account of [false, undefined, true]) assert.equal(motionEngine(account).switches.repPeakRefinement, true, String(account));
  store.set("kynex-camera-switches", JSON.stringify({ repPeakRefinement: false }));
  assert.equal(motionEngine(false).switches.repPeakRefinement, true, "a real patient ignores overrides");
  assert.equal(motionEngine(true).switches.repPeakRefinement, false, "a test account may turn it off");
  store.delete("kynex-camera-switches");
});


test("worker device research setting cannot be activated by a real patient on a shared device", () => {
  store.set("kynex-pose-worker", "on");
  assert.equal(motionEngine(false).workerInference, false);
  assert.equal(motionEngine(undefined).workerInference, false);
  assert.equal(motionEngine(true).workerInference, true);
  store.delete("kynex-pose-worker");
});

// Owner decision 23 Dec 2026 (bench/results/2026-12-23-neck-false-reps): head-and-shoulders framing for neck rotation and
// side bend, test accounts only. Real patients keep the reviewed framing.
test("neck head-and-shoulders framing: test accounts only, neck rotation and side bend only", () => {
  const real = motionEngine(false), unknown = motionEngine(undefined), test1 = motionEngine(true);
  for (const id of ["neck-rotation", "neck-side-bend"]) {
    const def = experimental.getExercise(id)!;
    assert.equal(test1.framingFor(def), "head", id);
    assert.equal(real.framingFor(def), experimental.framingFor(def), `${id}: real patient unchanged`);
    assert.equal(unknown.framingFor(def), experimental.framingFor(def), `${id}: account not known yet`);
    assert.notEqual(real.framingFor(def), "head");
  }
  for (const id of ["chin-tuck", "shoulder-shrug", "squat", "shoulder-abduction"]) {
    const def = experimental.getExercise(id)!;
    assert.equal(test1.framingFor(def), experimental.framingFor(def), `${id}: unchanged for test accounts`);
  }
});
