# Phase 9 pilot: RTMW3D feasibility, frozen criteria (2026-12-14)

**Frozen before any model acquisition.** Base `4ee1422`, branch `feat/rtmw3d-evaluation`. This is isolated research.
- **Protected:** the exercise camera, both engines, `pose.ts` and `ExerciseRun.tsx` are not modified.
- **Included:** the reuse package `kynex-camera-reuse-pilot` (zip SHA-256 `a69863b9…`) is added unchanged under `artifacts/web/src/lib/model-pilot/`.

## Acquisition gates: all must pass before any weights are downloaded

| ID | Requirement |
|---|---|
| A1 | Provenance: the weights come from an official OpenMMLab / mmpose source, or from a conversion whose derivation from an official checkpoint can be verified. |
| A2 | Integrity: a published checksum exists and is verified after download. |
| A3 | Licence: both the code and the checkpoint licence are confirmed, including the training-data terms for commercial development. |
| A4 | Size: at most 2 GB of additional storage, all on D:. Large preferred, Extra Large allowed. |
| A5 | Resources: free RAM is at least 2× the fp32 model size plus 0.5 GB before inference starts. Development servers are closed, and MediaPipe is never run at the same time. |

## Feasibility (only if A1–A5 pass)

| ID | Requirement |
|---|---|
| F1 | Real inference on at least 20 local dev RGB frames (Multi-View dev subjects 1–2). Held-out subjects are never used. |
| F2 | Measured: execution provider, startup time, p50/p95 latency, peak process memory. |
| F3 | The actual output shape (17 vs 133 keypoints, 2D and 3D) is verified against `decodeResearchResult()`. A layout mismatch fails. |
| F4 | Foot points (COCO-WholeBody 17–22) and core points are reported as availability. This is not accuracy. |
| F5 | Movement Lab selection (MediaPipe or RTMW3D, one at a time) is built only after F1–F4 pass. No counting use. |
| F6 | Regression: web suite and typecheck pass; no file under `lib/` changes; the exercise camera is unchanged. |
