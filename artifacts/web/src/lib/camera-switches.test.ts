import assert from "node:assert/strict";
import { test } from "node:test";
import { EXPERIMENTAL_SWITCHES, ORIGINAL_SWITCHES, parseOverrides, resolveSwitches, SWITCH_KEYS, switchesLabel } from "./camera-switches.ts";

test("defaults reproduce the previous bundles exactly", () => {
  assert.deepEqual(resolveSwitches("original"), {
    subjectContinuity: false, twoPersonDetection: false, outlierRejection: false, measurementSmoothing: true,
    displaySmoothing: false, cameraFrameScheduling: false, workerInference: false, captureTimestamps: false, continuitySelection: false, repPeakRefinement: false, limbSwapGuard: false, jointJumpGuard: false, measurementSideContinuity: false, jointJumpAdaptive: false, secondaryVerification: false, secondaryLightning: false, secondaryThunder: false, secondaryAudit: false, secondaryRelativeBudgets: false, secondaryRobustIdentity: false, jointJumpSecondaryAssisted: false, displayStabiliser: false, displayLegIdentity: false, cameraFps30: false,
  });
  assert.deepEqual(resolveSwitches("experimental"), {
    subjectContinuity: true, twoPersonDetection: true, outlierRejection: true, measurementSmoothing: true,
    displaySmoothing: true, cameraFrameScheduling: true, workerInference: true, captureTimestamps: false, continuitySelection: true, repPeakRefinement: true, limbSwapGuard: false, jointJumpGuard: false, measurementSideContinuity: false, jointJumpAdaptive: false, secondaryVerification: false, secondaryLightning: false, secondaryThunder: false, secondaryAudit: false, secondaryRelativeBudgets: false, secondaryRobustIdentity: false, jointJumpSecondaryAssisted: false, displayStabiliser: false, displayLegIdentity: false, cameraFps30: false,
  });
});

test("overrides never reach the original engine (patients)", () => {
  assert.deepEqual(resolveSwitches("original", { twoPersonDetection: true, measurementSmoothing: false }), { ...ORIGINAL_SWITCHES });
});

test("one override changes exactly one switch", () => {
  for (const k of SWITCH_KEYS) {
    const s = resolveSwitches("experimental", { [k]: !EXPERIMENTAL_SWITCHES[k] });
    const changed = SWITCH_KEYS.filter((j) => s[j] !== EXPERIMENTAL_SWITCHES[j]);
    assert.deepEqual(changed, [k]);
  }
});

test("malformed overrides are ignored, never thrown", () => {
  for (const bad of [null, "", "not json", "[]", "42", '"x"', '{"twoPersonDetection":"no"}', '{"unknown":true}']) assert.deepEqual(parseOverrides(bad), {});
  assert.deepEqual(parseOverrides('{"twoPersonDetection":false,"x":1}'), { twoPersonDetection: false });
});

test("label is stable and complete", () => {
  assert.equal(switchesLabel(resolveSwitches("experimental")), "SC1 2P1 OR1 MS1 DS1 CF1 WI1 CT0 CS1 PR1 LS0 JJ0 MC0 JA0 SV0 SL0 ST0 SA0 SR0 SI0 JS0 DT0 LI0 F30");
  assert.equal(switchesLabel(resolveSwitches("original")), "SC0 2P0 OR0 MS1 DS0 CF0 WI0 CT0 CS0 PR0 LS0 JJ0 MC0 JA0 SV0 SL0 ST0 SA0 SR0 SI0 JS0 DT0 LI0 F30");
});
