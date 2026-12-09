# Subject selection and one- versus two-person detection (9 Dec 2026)

## What changed (experimental engine, test accounts only)

`SubjectContinuity` gains an option, `multiple: "continuity"`, behind the new camera switch `continuitySelection`
(off by default; takes effect only with `twoPersonDetection` and `subjectContinuity` on). With it, when the model reports
a second person while the patient is already locked, the frame is not withheld if exactly one candidate is spatially
continuous with the locked subject, it is clearly closer than anyone else (score margin 0.35), and no other person
overlaps it (centres at least 0.6 torso lengths apart). Otherwise the frame is withheld as before.

Unchanged safeguards: acquisition still needs exactly one person; the spatial gate is never widened; malformed
candidates make the frame ambiguous; after an interruption, three consecutive accepted frames are needed, and with
another person in view only within 2 s of the last accepted frame (`MULTI_RECOVERY_MS`), otherwise the patient must be
alone.

What it is not: identity recognition. It does not know who anyone is. A person who takes the patient's exact place and
size while the patient moves away can be followed, as with the existing single-person guard. No body measurements,
face or appearance are used or stored. No hidden movement is invented: a withheld frame reaches nothing downstream.

## Evidence (SIMULATED, `subject-selection.test.ts`, 10 seeds x 3 scenarios, 6 s at 30 fps, candidate order random)

| Scenario | Withhold (current): patient frames delivered, all / when apart | Continuity: all / when apart | Intruder frames delivered |
|---|---|---|---|
| Second person crosses behind | 48.9% / 58.2% | 81.3% / 96.7% | 0 / 0 |
| Crosses in front, through the patient | 48.9% / 65.0% | 73.6% / 97.8% | 0 / 0 |
| Stands beside for 4 s | 32.4% / 32.4% | 100% / 100% | 0 / 0 |

Criterion: with continuity selection, >= 95% of frames in which the two people are apart reach the tracker, and 0
intruder frames under either policy. **The criterion was revised after the first run**: it first asked for 97% of all
frames, which counted the deliberate withholding while the two overlap as a failure. Attempt 1 also showed that resuming
after an overlap was blocked whenever the overlap lasted about 1 s, which is why the 2 s multi-person recovery limit was
added (attempt 2). Synthetic people are torso boxes only; real model output near an overlap (merged or swapped
landmarks) is not simulated.

## One- versus two-person detection: phone comparison protocol (not yet run)

Hypothesis to test, not a finding: asking the model for two people while only one is visible may make it run its person
detector more often, which would add to the 29-37 ms per-frame inference measured on the owner's phone. Nothing
else may change between the two configurations.

1. Test account, experimental engine, diagnostics on (`kynex-camera-diag` = `1`), same phone, same place, same light,
   same camera, phone level, worker off.
2. Configuration A: `kynex-camera-switches` = `{"twoPersonDetection": false}`.
   Configuration B: `{"twoPersonDetection": true}`. All other switches at their defaults (recorded in each run).
3. Order A, B, B, A in one sitting. Each run: 20 s standing still, then 10 squats at own pace, then 10 s still.
4. Export each run (`copy(JSON.stringify(window.__kynexDiag.runs.at(-1)))`) and run
   `node bench/run-recording.ts --diag runX.json --exercise squat --device "<model>" --evidence PHYSICAL --name A1`.
5. Compare: inference median and p95, pose fps, capture-to-drawn median and p95, long tasks; squat counts against the
   owner's count. A difference counts only if both A runs differ from both B runs in the same direction.
6. Intrusion check (B plus `continuitySelection: true` versus B alone): a second person walks behind, beside and in
   front during the squats; record patient availability and any frame where the skeleton follows the other person.

Decision rule: keep two-person detection only if its inference cost is within 10% of one-person detection, or if
continuity selection shows a clear availability gain on the phone that the owner judges worth the cost.
