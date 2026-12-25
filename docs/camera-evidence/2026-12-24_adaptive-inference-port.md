# Adaptive single-person inference: port to the current camera (24 Dec 2026)

Owner request (24 Dec): port the useful parts of `feat/adaptive-person-inference` (b6a6564, 14 Dec) into the current
patient camera, fix its earlier wrong-person and rep-count problems, and only then consider turning it on.

## What it is

The phone spends about 54 ms per frame looking for up to two people, and about 31 ms looking for one (14 Dec, PHYSICAL,
quoted). Adaptive inference runs the cheaper one-person model while the patient is firmly tracked, and does a two-person
check at least every V ms and whenever anything is in doubt. A one-person result can only continue a firm lock: it
cannot pick up, recover or re-identify anyone, and it cannot teach the tracker the patient's size.

## Frozen criteria (unchanged from 14 Dec, `2026-12-14_adaptive-person-inference-criteria.md`, S3-1..S3-4)

- **S3-1** All person-tracking (BG, RQ) tests pass unchanged. The web suite and typecheck pass.
- **S3-2** Real inference on composited two-person scenarios with identity known by construction: alone, a person in
  the background, crossing in front, substitution, larger/closer newcomer, overlap, brief disappearance, reflection.
- **S3-3** Against two-person-every-frame (the current camera): wrong-person frames must be 0 wherever the baseline
  has 0; availability within 2 percentage points; rep counts unchanged.
- **S3-4** Model time −25 % or better.

Laptop bench (RECORDED VIDEO with real MediaPipe Full on the laptop GPU, no phone timing):
`bench/camera/adaptive-composite.mjs` composes the scenarios from development ("seen") Drive clips and runs BOTH models
on every frame. `bench/camera/adaptive-replay.ts` then replays person selection through the app's chain
(SubjectContinuity, readiness, PoseIntegrity, PoseSmoother, ExerciseTracker) for each check interval V. Model time is
estimated from the 14 Dec phone figures (54 ms two-person, 31 ms one-person, +11 ms on the first one-person frame after
a two-person one). Pairing A: patient squat (4), newcomer shoulder abduction (2); newcomer entering at three different
frames for background and substitution. Pairing B: patient squat (8), newcomer shoulder abduction (3).
Limitation: in the bench the one-person model sees every frame; live, it skips the two-person frames, so its own
tracking can differ slightly.

## Attempt 1: straight port (FAILS)

`SubjectContinuity.selectPrimaryOnly` / `needsVerification` ported onto the current tracker, plus one change: a
one-person result with nobody in it counts as a miss (the patient really is not there), so a vanishing patient is
noticed as quickly as with the two-person model.

| Check | V = 200 ms | V = 300 ms |
|---|---|---|
| Wrong-person frames where baseline has 0 | 0 in all scenarios | **B crossing: 18** (baseline 0): FAIL |
| Availability within 2 pp | **overlap A 87 vs 94, B 89 vs 98**: FAIL | same: FAIL |
| Rep counts | unchanged | **B overlap 3 vs 2**: FAIL |
| Model time | **−21 %** (alone 42.5 vs 54 ms): FAIL | −29 % |
| Substitution (baseline itself follows the substitute ~103 frames) | +0..3 frames | +1..3 frames |

Cause of the crossing failure (frame trace): while one-person inference ran, the newcomer walked in front of the
side-on patient and the one-person model's own tracking slid onto the newcomer within two frames. The newcomer's picture
shoulder width jumped from 0.03 to 0.16 of the picture in two frames (side-on patient, front-on newcomer), and position
moved within the continuity gate, so it was accepted. The next two-person check saw only the newcomer (the patient was
hidden behind them) and continued the lock on the wrong person. The baseline had noticed two people one frame earlier.

Overlap availability: the adaptive path withholds more frames during overlap. Part of the baseline's higher
availability is wrong-person frames (A: 108 wrong of 180), so this is not a loss of correct frames, but by the frozen
measure it fails and is reported as such.

## Attempt 2 (frozen before building)

Two changes to one-person frames only. Two-person frames are untouched.
1. **Picture-shape gate.** A one-person result is only accepted if, compared with the last delivered frame, its
   picture torso length changes by less than 15 % and its picture shoulder width changes by less than 0.25 torso
   lengths. A turning patient changes shape over many frames; a different body changes it at once.
2. **A body that fails the position, shape or size check interrupts the lock**, exactly as the same single body would
   when seen by the two-person model (which rejects it as outside the gate). "Nobody" and "several" are unchanged.

Same S3-1..S3-4 gates, same scenarios and V values, nothing re-tuned between them. If attempt 2 fails, adaptive
inference stays off (anti-loop rule) and the result is recorded here.

## Attempt 2 result (24 Dec 2026): FAILS; adaptive inference stays off

| Check | V = 200 ms | V = 300 ms |
|---|---|---|
| Wrong-person frames where baseline has 0 | 0 everywhere: pass | 0 everywhere: pass (crossing fixed, 18 → 0) |
| Substitution (baseline ~103) | +0..1: no longer worse | +0..1 |
| Availability within 2 pp | **overlap A 86 vs 94, B 86 vs 98**: FAIL | **overlap A 88, B 86; B crossing 74 vs 87**: FAIL |
| Rep counts unchanged | **B reflection 3 vs 4**: FAIL | **B reflection 3 vs 4, B crossing 2 vs 3**: FAIL |
| Model time −25 % | **−21 %**: FAIL | −29 % |

The picture-shape gate fixed the wrong-person problem: one-person frames never followed someone else in any scenario.
But withholding the doubtful frames costs availability during overlap and crossing, and at both intervals one rep is
lost in the reflection scenario. Anti-loop rule: no third attempt.

**What stays in the repo:** `SubjectContinuity.selectPrimaryOnly` / `needsVerification` (with the attempt 2 gates)
and tests AP1–AP7, unused by the camera; the two bench scripts. The patient camera does not load a second model and
never calls the one-person path. The two-person path (`select`) behaves exactly as before: all BG/RQ tests pass and
the V = 0 bench rows are identical before and after the port.

**What would need to change for a future attempt (owner's decision):** the remaining cost is the time between
two-person checks. A newcomer is only seen at the next check, and the tracker then has to recover. Options are a
cheaper detector-only check of the whole picture between full runs, or the GPU/worker gains (P-criteria) making
two-person inference itself fast enough.

## Attempt 3 (owner-approved 25 Dec 2026): separate person-detector check, licence and feasibility

The candidate was MediaPipe Object Detector **EfficientDet-Lite0**, as the cheap whole-picture check between full runs.
Nothing was downloaded.

| | Finding | Source |
|---|---|---|
| Licence | Apache 2.0 ("Distributed under Apache License, Version 2.0 alongside the MediaPipe release artifacts") | Hugging Face mirror model card (litert-community), byte-identical to Google's storage. Google's own page states no licence. |
| Training data | COCO; dataset licence not stated | model card |
| Intended use | "Not intended for safety-critical perception" without domain-specific evaluation (medical imaging and surveillance given as examples) | model card |
| Size | 4.6 MB (int8), 7.3 MB (float16), from the storage headers | storage.googleapis.com |
| Speed | **29 ms (int8, Pixel 6 CPU)**, 28 ms (float16, GPU) | model card |

**Not feasible: it is not cheaper than what it would replace.**
- On the Kynex test phone, two-person mode costs about 22 ms a frame more than single-person mode (55 against 33 ms).
  That extra is the built-in person detector re-running every frame.
- The separate detector costs about 29 ms per check on a similar phone. So per check it is dearer than the detector
  already inside the landmarker.
- Any saving would come only from checking less often, as in attempts 1–2. A two-person check every 4th frame costs
  about 38.5 ms on average; this detector every 4th frame costs about 40 ms.
- The blind time between checks, which made attempts 1–2 fail, would be the same.

The model card's own caution against safety-critical use without domain evaluation also argues against making it the
identity safety check.

Decision: the download was not made, and attempt 3 was not built.
