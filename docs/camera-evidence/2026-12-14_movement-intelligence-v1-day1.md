# Movement Intelligence V1, Day 1: multi-model foundation

Branch `feat/movement-intelligence-v1`, from accepted `dev/kynex-integrated` 4ee1422. Experimental, Movement Lab only
(test accounts). The exercise camera and the original engine (`lib/motion`) do not use or change anything here.

## What was built (reusing existing integrations; no new models or dependencies)
- `lib/motion-experimental/src/models/registry.ts`: common observation contract (source model, frame id, capture time,
  coordinate space, native landmark names and indices, model-specific confidence kind) and `ModelRegistry`: one active
  model at a time (select disposes the previous one), serialised inference, sequential `compare()` on identical frames,
  diagnostics (start time, latency p50/p95, detection rate, landmarks per frame, coverage, heap), unavailable models
  listed but never selectable. Empty results stay empty: no placeholder landmarks.
- `artifacts/web/src/lib/models/adapters.ts`: adapters onto the existing code. MediaPipe Pose Full (PoseLandmarker,
  IMAGE mode), MoveNet Lightning/Thunder (existing secondary worker + `decodeMoveNetRoi`, native COCO-17), MediaPipe
  Hand/Face (existing regional worker, full frame), RTMW3D listed as unavailable (Phase 9 paused at A5).
- Movement Lab: new "Model comparison" tab (`ModelComparePanel.tsx`). The Live tab unmounts while it is open, so the
  live camera never runs at the same time.
- Dev-only pages (not in the production build): `dev/model-registry.html`, `dev/model-compare.html`;
  driver `bench/models/registry-demo.mjs`.

## Evidence (desktop Chrome, headless; development participant subject_001, Multi-View CC BY 4.0, squat front, 12 frames)
| Model | Start ms | Frames | Failures | Latency p50 / p95 ms | Detected | Landmarks/frame |
|---|---|---|---|---|---|---|
| MediaPipe Pose Full | 433 | 12 | 0 | 71 / 5003 | 100 % | 66 (33 image + 33 world) |
| MoveNet Lightning | 7199 | 12 | 0 | 64 / 78 | 100 % | 17 |
| MoveNet Thunder | 6222 | 12 | 0 | 77 / 88 | 100 % | 17 |
| MediaPipe Hand | 292 | 12 | 0 | 72 / 1972 | 100 % | 84 (2 hands, image + world) |
| MediaPipe Face | 263 | 12 | 0 | 61 / 1603 | 50 % | 239 avg (478 when found) |
| RTMW3D-x | - | skipped | - | - | - | unavailable (A5) |

The registry reported exactly one active model while each frame ran, and none after the comparison.
- The p95 values of the MediaPipe models are dominated by the first call (GPU shader compilation). Steady-state
  latency is near p50. The MoveNet start times include TF.js backend start-up in the worker.
- These are desktop figures, not phone figures. Detection and agreement are not accuracy: no ground truth was used.
- The first full run on a cold browser stalled with no output and was not reproduced on any later run; the cause is not
  established.

## Regression
- Experimental engine: 904/904 (897 + 7 new registry tests).
- Original engine: 41/41, with no changes in `lib/motion`.
- Web: 313 passed, 3 todo, 0 failed.
- Type-check: clean in both packages.
- 288 replays: identical to 4ee1422.
- Production build succeeds, and the dev pages are not in it.

## Not done / limitations
- No phone run yet.
- The latency column includes worker transfer for the worker-based models.
- The hand and face models run on the full frame here; the app normally crops, so detection of small hands and faces
  is understated.

# Day 2: unified anatomical interface

## What changed
- `lib/motion-experimental/src/models/anatomy.ts` (exported as `modelAnatomy`):
  - `toAnatomical()` maps each model's native points onto the existing Phase 6 schema identifiers, through explicit
    tables built from the schema itself. The COCO-17 and whole-body tables reuse the reuse-pilot `coreMap` and
    `footIndices`.
  - Correspondence is `native` (the schema's own definition) or `approximate`. Approximate covers COCO, RTMW3D, and
    BlazePose finger points against the hand model's knuckles.
  - Native points without an entry stay unmapped and are kept: the RTMW3D small toe, its 68-point face, and the
    face-mesh points the schema doesn't use.
  - Status is `observed`, `uncertain` or `derived`, plus an `unavailable` list:
    - MediaPipe visibility below the existing `RELIABLE_VISIBILITY` (0.5) is uncertain.
    - MoveNet points already passed the decoder's floor.
    - RTMW3D is always uncertain: no validated floor.
    - Two hands with the same handedness are uncertain.
    - Derived points use the schema's mean rules, only from observed points of one model in one coordinate space.
    - Estimated points are never produced.
  - `disagreements()` gives pairwise image-plane distances in aspect-correct pixels, per identifier and frame. Uncertain
    points are excluded, a definition difference is flagged, nothing is averaged, and different image sizes are refused.
  - `cropSetToFrame()` reuses `extended.cropToFrame`. Hand and Face accept an optional crop (`ModelInput.roi`), and
    their image landmarks are mapped back to the full frame; world coordinates are untouched.
- The Model comparison tab shows per-model status counts and the disagreement table for the current frame.
- `DEFECT-REGISTER.md` is the master register, D-01 to D-30. It includes day 1's start-up delays and the unexplained
  stall.

## Evidence (same video and 12 frames as day 1; real inference; all five models)
- No inference failures.
- RTMW3D was skipped as unavailable.
- 0 unmapped points for the pose and hand models; the face keeps 450 unmapped mesh points per detected frame.
- Hand crop check: a 242 px crop around frame 1's hand mapped the wrist back to within 1.1 px of the full-frame result.
- Median disagreement, as % of the image diagonal (not accuracy):

| Model pair | Median |
|---|---|
| Pose and MoveNet | 0.7–0.75 |
| Lightning and Thunder | 0.5 |
| Pose and Hand | 0.9 |
| Pose and Face | 0.4 |

## Tests and regression
- Anatomy tests: 11 (mapping, status, spaces, crop transform, disagreement, no fabrication).
- Experimental engine: 914/914.
- Original engine: 41/41, with no changes in `lib/motion`.
- Web: 313 passed, 3 todo.
- Type-check: clean in both packages.
- 288 replays: identical to 4ee1422.

# Day 3: exercise-aware orchestration (experimental, Movement Lab only)

## What changed
- `lib/motion-experimental/src/models/orchestrator.ts` (exported as `orchestration`):
  - `POLICIES`: an explicit policy for each of the 25 exercises (regional needs, foot detail, rationale). Required
    anatomy comes from each exercise definition's own `required` landmarks.
  - `planFor()`: deterministic selection with a reason for every decision. Roles:
    - primary: MediaPipe Pose; MoveNet Thunder only as fallback, with its gaps stated;
    - regional: Hand or Face by policy, if the remaining compute budget allows;
    - verification: MoveNet Lightning, run only when triggered, and not at all when the viewpoint mismatches the
      exercise;
    - unavailable: RTMW3D, with its reason, and a note when the exercise reads heel or toe.
  - `Orchestrator`: at most one frame in flight and one pending (older pending frames superseded and closed). Models run
    one after another. A generation counter cancels work on exercise change or stop; results from an older generation
    or an older frame are stale and never delivered.
  - Regional crops are placed from the same frame's primary pose using the existing `handRoi`/`faceRoi` rules. With no
    primary pose, the crop is skipped with a reason.
  - Verification runs only when the primary leaves required points uncertain or missing. It records what the secondary
    saw (`observed`, `missing`, or `not-run` with the reason) and the distance between the two. There is no verified
    state, and no measurement is replaced or averaged.
  - Each model's first call is kept out of its cost estimate as warm-up (D-27).
- Movement Lab has an "Orchestration" tab showing:
  - the plan with reasons, model start-up time and execution order;
  - latency per model;
  - skipped frames and skipped calls, with reasons;
  - the verification table.
- Dev page `dev/orchestration.html`; driver `bench/models/orchestration-demo.mjs`.

## Evidence (real inference, desktop Chrome; 40 frames over 10 s, offered at the recording's pace; budget 250 ms)
| Recording | Exercise | Models run | Delivered / superseded / stale | p50 latency (ms) | Verification |
|---|---|---|---|---|---|
| Multi-View s001 squat front | squat | pose | 23 / 17 / 0 | pose 32 | not triggered: every required point observed |
| Multi-View s001 squat side | squat | pose, then MoveNet when triggered | 23 / 17 / 0 | pose 33, Lightning 19 | triggered on 15 frames (37 uncertain or missing required point-frames); 120 secondary observations recorded |
| Multi-View s001 bicep curl front | elbow-flexion | pose, hand left + right crops | 16 / 24 / 0 | pose 32, hand 25 | not triggered |
| Commons neck rotation (dev split) | neck-rotation | pose, face crop | 15 / 25 / 0 | pose 33, face 20 | not triggered |

- Most models running at once was always 1, and there were 0 errors.
- The superseded frames fall in the first-call warm-up (pose about 4.6 s; hand 1.7 s; face 2.0 s).
- These are desktop figures, not phone figures, and not accuracy.
- Before the warm-up fix, regional models were excluded after their first (warm-up) call; this was caught by the demo.

## Tests and regression
- Orchestrator tests: 10, covering:
  - policies for all 25 exercises and determinism;
  - budget and viewpoint rules, and the fallback primary;
  - the bounded queue and superseding, stale rejection on exercise change, stop and frame order;
  - cleanup;
  - every verification outcome, with no "verified" state;
  - crop placement;
  - warm-up exclusion.
- Experimental engine: 924/924 (run with `--test-concurrency=2`, D-32).
- Original engine: 41/41, with no changes in `lib/motion`, `ExerciseRun.tsx` or `pose.ts`.
- Web: 313 passed, 3 todo.
- Type-check: clean in both packages.
- 288 replays: identical to 4ee1422.
