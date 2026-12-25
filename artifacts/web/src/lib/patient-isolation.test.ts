/**
 * 25 Dec 2026 audit: nothing stored on a device or put in a link can switch on a test-only camera feature for a real
 * patient. Every known test key is planted at once ("all on"), then each patient-facing gate is checked.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

Object.assign(globalThis, { __KYNEX_APP_BUILD__: "test", __KYNEX_ENGINE_VERSION_ORIGINAL__: "test", __KYNEX_ENGINE_VERSION_EXPERIMENTAL__: "test" });
const local = new Map<string, string>(), session = new Map<string, string>();
const fake = (m: Map<string, string>) => ({ getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) });
Object.assign(globalThis, { localStorage: fake(local), sessionStorage: fake(session) });
const { motionEngine } = await import("./engine.ts");
const { EXPERIMENTAL_SWITCHES, SWITCH_KEYS } = await import("./camera-switches.ts");
const { cameraTestLink } = await import("./camera-test-link.ts");
const { phase2Motion } = await import("./phase2-motion.ts");
const { squatView } = await import("./squat-view.ts");
const experimental = await import("@kynex/motion-experimental");

function plantEverything(): void {
  local.set("kynex-camera-switches", JSON.stringify(Object.fromEntries(SWITCH_KEYS.map((k) => [k, true]))));
  local.set("kynex-pose-worker", "on");
  local.set("kynex-phase2-motion", "both");
  local.set("kynex-stepping-rule", "on");
  local.set("kynex-camera-diag", "1");
  local.set("kynex-motion-engine", "original");
  session.set("kynex-squat-view", "side");
}

test("a real patient's camera ignores every planted test switch", () => {
  plantEverything();
  for (const account of [false, undefined]) {
    const e = motionEngine(account);
    assert.deepEqual(e.switches, EXPERIMENTAL_SWITCHES, `switches (${account})`);
    assert.equal(e.workerInference, false, "background worker never for patients");
    assert.equal(e.framingFor, experimental.framingFor, "head framing never for patients");
    assert.equal(e.choice, "experimental");
  }
  // The test-account defaults (leg identity, async quality, stricter re-acquisition) stay off for patients.
  const p = motionEngine(false).switches;
  for (const k of ["displayLegIdentity", "asyncQuality", "hardenedReacquisition", "eagerFrames", "hybridDetector", "cameraFps30", "displayStabiliser"] as const) assert.equal(p[k], false, k);
  // The workerInference switch is on in the shared set; the worker starts only if engine.workerInference (test accounts) is
  // also on (pose.ts useCamera), which is asserted false above.
  assert.equal(p.workerInference, EXPERIMENTAL_SWITCHES.workerInference);
});

test("test links do nothing for a real patient and leave the device untouched", () => {
  local.clear();
  const href = "https://app.example/session?camdiag=1&camstab=1&camlegs=1&camfps=30&camaq=1&camhr=1&camef=1&camhy=1&camworker=1&x=2";
  assert.equal(cameraTestLink(href, false), null);
  assert.equal(local.size, 0, "nothing was written");
});

test("session-only research options are off unless the server says test account", () => {
  plantEverything();
  // ExerciseRun passes routed && allowResearch, where allowResearch = me.role === "patient" && me.testAccount === true.
  assert.deepEqual(phase2Motion(false, "squat", true), { adaptiveMeasurement: false, squatOnset: false });
  const def = { id: "squat", view: "front", faults: [{}] };
  assert.equal(squatView(def, false), def, "prescribed squat view kept");
  // The same planted values do take effect for a test account (the gate is the only thing in between).
  assert.equal(phase2Motion(true, "squat", true).adaptiveMeasurement, true);
  assert.equal(squatView(def, true).view, "side");
});
