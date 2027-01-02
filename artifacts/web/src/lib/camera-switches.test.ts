import assert from "node:assert/strict";
import { test } from "node:test";
import { EXPERIMENTAL_SWITCHES, ORIGINAL_SWITCHES, parseOverrides, resolveSwitches, SWITCH_KEYS, switchesLabel } from "./camera-switches.ts";

test("defaults reproduce the previous bundles exactly", () => {
  assert.deepEqual(resolveSwitches("original"), {
    subjectContinuity: false, twoPersonDetection: false, outlierRejection: false, measurementSmoothing: true,
    displaySmoothing: false, cameraFrameScheduling: false, workerInference: false, captureTimestamps: false, continuitySelection: false, repPeakRefinement: false, limbSwapGuard: false, jointJumpGuard: false, measurementSideContinuity: false, jointJumpAdaptive: false, secondaryVerification: false, secondaryLightning: false, secondaryThunder: false, secondaryAudit: false, secondaryRelativeBudgets: false, secondaryRobustIdentity: false, jointJumpSecondaryAssisted: false, displayStabiliser: false, displayLegIdentity: false, cameraFps30: false, asyncQuality: false, hardenedReacquisition: false, eagerFrames: false, hybridDetector: false, calfStandingReference: false, reacquiredReference: false, sideModeUnassessed: false, limbSwapRestore: false, wholeRepIdentity: false, lungeAnyView: false, marchOneLeg: false, rightMovement: false, exerciseIdentity: false, identityAnchor: false, measurementEpisodes: false,
  });
  assert.deepEqual(resolveSwitches("experimental"), {
    subjectContinuity: true, twoPersonDetection: false, outlierRejection: true, measurementSmoothing: true,
    displaySmoothing: true, cameraFrameScheduling: true, workerInference: true, captureTimestamps: false, continuitySelection: true, repPeakRefinement: true, limbSwapGuard: false, jointJumpGuard: false, measurementSideContinuity: false, jointJumpAdaptive: false, secondaryVerification: false, secondaryLightning: false, secondaryThunder: false, secondaryAudit: false, secondaryRelativeBudgets: false, secondaryRobustIdentity: false, jointJumpSecondaryAssisted: false, displayStabiliser: false, displayLegIdentity: false, cameraFps30: false, asyncQuality: false, hardenedReacquisition: false, eagerFrames: false, hybridDetector: false, calfStandingReference: false, reacquiredReference: false, sideModeUnassessed: false, limbSwapRestore: false, wholeRepIdentity: false, lungeAnyView: false, marchOneLeg: false, rightMovement: false, exerciseIdentity: false, identityAnchor: false, measurementEpisodes: false,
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
  assert.equal(switchesLabel(resolveSwitches("experimental")), "SC1 2P0 OR1 MS1 DS1 CF1 WI1 CT0 CS1 PR1 LS0 JJ0 MC0 JA0 SV0 SL0 ST0 SA0 SR0 SI0 JS0 DT0 LI0 F30 AQ0 HR0 EF0 HY0 CR0 RR0 SU0 LR0 WR0 LU0 MO0 RM0 EI0 IA0 ME0");
  assert.equal(switchesLabel(resolveSwitches("original")), "SC0 2P0 OR0 MS1 DS0 CF0 WI0 CT0 CS0 PR0 LS0 JJ0 MC0 JA0 SV0 SL0 ST0 SA0 SR0 SI0 JS0 DT0 LI0 F30 AQ0 HR0 EF0 HY0 CR0 RR0 SU0 LR0 WR0 LU0 MO0 RM0 EI0 IA0 ME0");
});

test("stage 1 (24 Dec 2026): leg identity is on by default for test accounts only; a device 'off' still wins", async () => {
  const { TEST_ACCOUNT_DEFAULTS, testAccountOverrides } = await import("./camera-switches.ts");
  assert.equal(EXPERIMENTAL_SWITCHES.displayLegIdentity, false, "real patients unchanged");
  assert.equal(TEST_ACCOUNT_DEFAULTS.displayLegIdentity, true);
  assert.equal(resolveSwitches("experimental", testAccountOverrides({})).displayLegIdentity, true);
  assert.equal(resolveSwitches("experimental", testAccountOverrides({ displayLegIdentity: false })).displayLegIdentity, false);
  // Only leg identity, the async quality check and the whole-rep identity check differ from the patient defaults.
  const t = resolveSwitches("experimental", testAccountOverrides({}));
  for (const k of SWITCH_KEYS) if (k !== "displayLegIdentity" && k !== "asyncQuality" && k !== "wholeRepIdentity" && k !== "lungeAnyView" && k !== "marchOneLeg" && k !== "rightMovement" && k !== "exerciseIdentity") assert.equal(t[k], EXPERIMENTAL_SWITCHES[k], k);
  assert.equal(EXPERIMENTAL_SWITCHES.wholeRepIdentity, false, "29 Dec: whole-rep identity check, patients unchanged");
  assert.equal(ORIGINAL_SWITCHES.wholeRepIdentity, false);
  assert.equal(t.wholeRepIdentity, true, "29 Dec: whole-rep identity check on for test accounts");
  assert.equal(resolveSwitches("experimental", testAccountOverrides({ wholeRepIdentity: false })).wholeRepIdentity, false, "?camwr=0 still wins");
  for (const k of ["lungeAnyView", "marchOneLeg", "rightMovement", "exerciseIdentity"] as const) {
    assert.equal(EXPERIMENTAL_SWITCHES[k], false, `2 Jan 2027: ${k}, patients unchanged`);
    assert.equal(ORIGINAL_SWITCHES[k], false);
    assert.equal(t[k], true, `2 Jan 2027: ${k} on for test accounts`);
    assert.equal(resolveSwitches("experimental", testAccountOverrides({ [k]: false }))[k], false, "the off link still wins");
  }
  assert.equal(EXPERIMENTAL_SWITCHES.asyncQuality, false, "25 Dec: async quality check, patients unchanged");
  assert.equal(t.asyncQuality, true, "25 Dec: async quality check on for test accounts");
  assert.equal(EXPERIMENTAL_SWITCHES.hardenedReacquisition, false, "25 Dec: stricter re-acquisition failed its release gate, patients unchanged");
  assert.equal(t.eagerFrames, false, "25 Dec: eager frames, test link only");
  assert.equal(t.hybridDetector, false, "25 Dec: hybrid detector, test link only");
  assert.equal(t.hardenedReacquisition, false, "25 Dec owner decision: stricter re-acquisition off for every account, research opt-in only");
});

test("calf standing reference is off for everyone by default and maps to the steadiest-stretch tracker option", async () => {
  const { trackerCameraOptions } = await import("./tracker-camera-options.ts");
  assert.equal(resolveSwitches("experimental").calfStandingReference, false);
  assert.equal(trackerCameraOptions(resolveSwitches("experimental")).repLocalReference, undefined);
  assert.equal(trackerCameraOptions({ ...resolveSwitches("experimental"), calfStandingReference: true }).repLocalReference, "steadiest");
  assert.equal(resolveSwitches("experimental").reacquiredReference, false, "re-acquired reference is off for everyone");
  assert.equal(trackerCameraOptions(resolveSwitches("experimental")).reacquiredReference, undefined);
  assert.equal(trackerCameraOptions({ ...resolveSwitches("experimental"), reacquiredReference: true }).reacquiredReference, true);
  assert.equal(resolveSwitches("experimental").sideModeUnassessed, false, "D-FORM-2 fix is off for everyone");
  assert.equal(resolveSwitches("experimental").limbSwapRestore, false, "H13 left/right restore is off for everyone");
  assert.equal(resolveSwitches("experimental").wholeRepIdentity, false, "whole-rep identity check is off for everyone");
  assert.equal(trackerCameraOptions(resolveSwitches("experimental")).wholeRepIdentity, undefined);
  assert.equal(trackerCameraOptions({ ...resolveSwitches("experimental"), wholeRepIdentity: true }).wholeRepIdentity, true);
  assert.equal(trackerCameraOptions(resolveSwitches("experimental")).sideModeUnassessed, undefined);
  assert.equal(trackerCameraOptions({ ...resolveSwitches("experimental"), sideModeUnassessed: true }).sideModeUnassessed, true);
});

test("30 Dec 2026 Sprint 2 identity anchor: off for patients, for test accounts and in every bundle", async () => {
  const { TEST_ACCOUNT_DEFAULTS, testAccountOverrides } = await import("./camera-switches.ts");
  assert.equal(EXPERIMENTAL_SWITCHES.identityAnchor, false);
  assert.equal(ORIGINAL_SWITCHES.identityAnchor, false);
  assert.equal(resolveSwitches("experimental", testAccountOverrides({})).identityAnchor, false, "test accounts: off unless the test link turns it on");
  assert.equal(TEST_ACCOUNT_DEFAULTS.identityAnchor, undefined);
});

test("31 Dec 2026 Sprint 3 Day 4 measurement episodes: off for patients, for test accounts and in every bundle; test link only", async () => {
  const { TEST_ACCOUNT_DEFAULTS, testAccountOverrides } = await import("./camera-switches.ts");
  const { trackerCameraOptions } = await import("./tracker-camera-options.ts");
  assert.equal(EXPERIMENTAL_SWITCHES.measurementEpisodes, false);
  assert.equal(ORIGINAL_SWITCHES.measurementEpisodes, false);
  assert.equal(resolveSwitches("experimental", testAccountOverrides({})).measurementEpisodes, false);
  assert.equal(TEST_ACCOUNT_DEFAULTS.measurementEpisodes, undefined);
  assert.equal(trackerCameraOptions(resolveSwitches("experimental")).measurementEpisodes, undefined);
  assert.equal(trackerCameraOptions({ ...resolveSwitches("experimental"), measurementEpisodes: true }).measurementEpisodes, true);
});
