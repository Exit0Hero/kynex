/**
 * Runtime check (upstream sync 12 Dec 2026): the experimental engine is only ever chosen for test accounts, whatever is
 * saved on the device. Real patients always get the original engine.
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

test("engine gate: a saved 'experimental' choice is ignored unless the account is a test account", () => {
  store.set("kynex-motion-engine", "experimental");
  const real = motionEngine(false);
  const test1 = motionEngine(true);
  assert.equal(real.choice, "original");
  assert.equal(motionEngine(undefined).choice, "original");
  assert.equal(test1.choice, "experimental");
  // The tracker really is a different implementation, and the real patient gets the original one.
  assert.notEqual(real.ExerciseTracker, test1.ExerciseTracker);
  assert.equal(real.framingText, null);
  store.set("kynex-motion-engine", "original");
  assert.equal(motionEngine(true).ExerciseTracker, real.ExerciseTracker);
});
