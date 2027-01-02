import { test } from "node:test";
import assert from "node:assert/strict";
import { bindDiagnostics, diagOn, diagStart, diagDownload, diagRunCount, DIAG_KEY, watchVideoFrames } from "./camera-diag.ts";
import { cameraTestLink } from "./camera-test-link.ts";
import { savedOverrides } from "./camera-switches.ts";

const storage = new Map<string, string>();
const tester = { id: "one", role: "patient", testAccount: true };
Object.assign(globalThis, {
  window: {},
  localStorage: {
    setItem: (k: string, v: string) => storage.set(k,v),
    getItem: (k: string) => storage.get(k) ?? null,
    removeItem: (k: string) => storage.delete(k),
  },
});

test("camera links consume every recognised key once, including camaq, without changing other routing", () => {
  const url = "https://localhost/session?camdiag=1&camlegs=1&camworker=0&camfps=30&camaq=0&camstab=0&camhr=1&camef=1&camhy=1&cam1p=1&camcr=1&camrr=1&camsu=1&camlr=1&camwr=1&camlu=1&cammo=1&camrm=1&camei=1&camia=1&lang=hi#start";
  assert.equal(cameraTestLink(url, false), null);
  assert.equal(storage.size, 0);
  const next = cameraTestLink(url, true);
  assert.equal(next, "https://localhost/session?lang=hi#start");
  assert.equal(cameraTestLink(next!, true), null);
  assert.equal(savedOverrides().asyncQuality, false);
  assert.equal(savedOverrides().hardenedReacquisition, true, "camhr=1 is the explicit research opt-in");
  assert.equal(savedOverrides().eagerFrames, true, "camef=1 turns eager frames on");
  assert.equal(savedOverrides().hybridDetector, true, "camhy=1 turns the hybrid detector on");
  assert.equal(savedOverrides().twoPersonDetection, false, "cam1p=1 runs the model for one person");
  assert.equal(savedOverrides().calfStandingReference, true, "camcr=1 turns the calf standing reference on");
  assert.equal(savedOverrides().reacquiredReference, true, "camrr=1 turns the re-acquired reference on");
  assert.equal(savedOverrides().sideModeUnassessed, true, "camsu=1 turns the D-FORM-2 fix on");
  assert.equal(savedOverrides().limbSwapRestore, true, "camlr=1 turns the H13 left/right restore on");
  assert.equal(savedOverrides().lungeAnyView, true, "camlu=1");
  assert.equal(savedOverrides().marchOneLeg, true, "cammo=1");
  assert.equal(savedOverrides().rightMovement, true, "camrm=1");
  assert.equal(savedOverrides().exerciseIdentity, true, "camei=1");
  assert.equal(savedOverrides().wholeRepIdentity, true, "camwr=1 turns the whole-rep identity check on");
  assert.equal(savedOverrides().identityAnchor, true, "camia=1 turns the Sprint 2 identity anchor on");
  assert.equal(savedOverrides().displayLegIdentity, true);
  assert.equal(storage.get(DIAG_KEY), "1");
  assert.equal(diagOn, false);
});

test("local opt-in alone cannot record, expose or export another account's landmarks", async () => {
  storage.set(DIAG_KEY, "1");
  for (const user of [null, { ...tester, testAccount:false }, { ...tester, role:"clinician" }]) {
    bindDiagnostics(user);
    diagStart("experimental");
    assert.equal(diagOn, false);
    assert.equal(diagRunCount(), 0);
    assert.equal("__kynexDiag" in window, false);
    assert.equal(await diagDownload("blocked"), false);
  }
  bindDiagnostics(tester);
  diagStart("experimental");
  assert.equal(diagRunCount(), 1);
  let queued: VideoFrameRequestCallback | undefined;
  const video = { requestVideoFrameCallback(fn: VideoFrameRequestCallback) { queued = fn; } };
  watchVideoFrames(video as unknown as HTMLVideoElement, () => true);
  bindDiagnostics({ ...tester, id: "two" });
  assert.equal("__kynexDiag" in window, false);
  diagStart("experimental");
  const old = queued!;
  queued = undefined;
  old(100, { mediaTime: 0, presentedFrames: 1 } as VideoFrameCallbackMetadata);
  assert.equal(queued, undefined, "old account callback stops");
  assert.equal(diagRunCount(), 1, "only the new run");
  bindDiagnostics(null);
  assert.equal("__kynexDiag" in window, false);
  assert.equal(await diagDownload("signed-out"), false);
});

test("storage denial leaves diagnostics off and still cleans the URL", () => {
  Object.assign(globalThis, { localStorage: { getItem() { throw new Error("denied"); } } });
  bindDiagnostics(tester);
  assert.equal(diagOn, false);
  assert.equal(cameraTestLink("https://localhost/?camaq=1", true), "https://localhost/");
});

test("diagnostics record the phone motion sensor only while on, and stop on sign-out", () => {
  const listeners = new Map<string, (e: unknown) => void>();
  const store = new Map<string, string>([[DIAG_KEY, "1"]]);
  Object.assign(globalThis, {
    window: { DeviceMotionEvent: class {}, addEventListener: (k: string, fn: (e: unknown) => void) => listeners.set(k, fn), removeEventListener: (k: string) => listeners.delete(k) },
    localStorage: { getItem: (k: string) => store.get(k) ?? null },
  });
  bindDiagnostics(null);
  bindDiagnostics({ ...tester, id: "motion" });
  diagStart("experimental");
  const fire = listeners.get("devicemotion");
  assert.ok(fire, "listening while diagnostics are on");
  fire!({ accelerationIncludingGravity: { x: 0.123, y: 9.81, z: 0.5 }, acceleration: { x: 0, y: 0.01, z: null }, rotationRate: { alpha: 1.234, beta: null, gamma: 0 } });
  fire!({ accelerationIncludingGravity: { x: 1, y: 1, z: 1 }, acceleration: null, rotationRate: null }); // under 30 ms later: skipped
  const run = (window as unknown as { __kynexDiag: { runs: { motion?: (number | null)[][] }[] } }).__kynexDiag.runs[0]!;
  assert.equal(run.motion?.length, 1);
  assert.deepEqual(run.motion![0]!.slice(1), [0.12, 9.81, 0.5, 0, 0.01, null, 1.23, null, 0]);
  bindDiagnostics(null);
  assert.equal(listeners.has("devicemotion"), false, "stops when signed out");
});
