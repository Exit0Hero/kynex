# Independent measurement validation (branch feat/independent-movement-validation from 4ee1422)

Status: evaluation criteria FROZEN in this commit, before any new results were computed.
No engine change. No held-out data. No accuracy claim without an independent reference.

## Stage 1: existing-data method comparison (no independent reference)

**Sequences:**
- Multi-View squat (dev subjects 1–2, good/bad × front/side/diagonal: 12 videos).
- Phone retest squat (run 1) and forward lunge (run 3).
- Tracked frames = frames SubjectContinuity accepts (live order).

**Methods, per leg and frame (knee angle hip–knee–ankle, degrees):**
- M1 raw-3D: world landmarks of the selected pose (model output).
- M2 processed-3D: after PoseIntegrity + PoseSmoother at 4ee1422 (the accepted engine).
- M3 flip-3D: after PoseIntegrity + the PoseSmoother of c883a1f (rejected flip candidate; evaluation only).
- M4 2D: aspect-corrected image landmarks of the selected pose (x scaled by aspect), unsmoothed.

**Availability:** an angle is available when hip, knee and ankle have image visibility ≥ 0.5 and finite coordinates.

**Near/far leg:** per frame, the leg with the smaller mean image z (MediaPipe: smaller = nearer the camera). In front views this split is reported but has little meaning.

**View:**
- Multi-View: the dataset label.
- Phone: median engine `bodyTurn`; < 30° front, 30–60° diagonal, > 60° side (existing VIEW_FRONT_MAX / VIEW_SIDE_MIN).

**Metrics per view × leg × method:**
- S1 availability: share of tracked frames with an angle; longest gap (s).
- S2 disagreement with M1: median and p90 |Mx − M1|, and signed mean (Mx − M1). M4 against M1 is also reported, and is NOT evidence of accuracy for either.
- S3 movement range: mean per-sequence p95 − p5.
- S4 peaks:
  - Movement bottoms are found on M1: local minima at least 20° below the sequence p90 and at least 0.9 s apart.
  - Each method's nearest local minimum within ±0.5 s gives a timing offset (ms) and a value difference (°).
  - A bottom with no match within ±0.5 s counts as missed for that method.
- S5 drift: standing angle = p90 per 10 s window; slope in °/min (median \|slope\| per group).

## Stage 2: independent annotation (human, blinded)

**Tool:** `bench/datasets/annotate/annotate.html`.
- Standalone and offline. Loads only a local video file, never algorithm output.
- The annotator marks the visible hip, knee and ankle per sampled frame, with a "not visible" option and an uncertainty radius, plus repetition start, bottom and end.
- About 20 % of sampled frames are re-presented, shuffled and unlabelled, for repeatability.
- Export: JSON.

**Scope:** Multi-View squat (dev subjects only, CC BY 4.0) first, then the phone lunge, with the owner's consent for own recordings.

**Reference metrics (computed only when annotations exist):**
- R1 mean absolute error and signed bias of each method's knee angle against the annotated 2D angle. This is a valid 2D reference. It is a valid 3D reference only in sagittal views, and labelled approximate.
- R2 peak (bottom) angle and timing error per annotated repetition.
- R3 rep-count error, false-positive and missed reps (engine against annotated boundaries).
- R4 availability on annotated frames.
- R5 reference uncertainty: annotator radius, repeat-annotation point difference (px) and angle difference (°).

## Stage 3: bilateral-to-unilateral audit

- The squat metric is `mean(left, right)` and drops a null side.
- Count, on tracked frames where the tracker's required-joint gate passes: frames with exactly one knee angle null. Sources: the Stage 1 sequences, M2, and the 288-replay recordings.
- Report when it occurs and any effect on movement events.
- List every exercise whose metric uses `mean(` over both sides.
- No tracker change.

## Stage 4: physical reference protocol

A document only. No physical test until it is reviewed.
