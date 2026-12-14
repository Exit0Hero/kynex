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
