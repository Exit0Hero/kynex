# Phase 7: lightweight person detector, Stage 1 feasibility. Frozen criteria (2026-12-14)

**Frozen before any model download or code.** Branch `feat/lightweight-person-detector` from `4ee1422`, the accepted integrated branch.
- **Bench tooling:** copied from `feat/adaptive-person-inference`.
- **Scope:** diagnostics only. No app or camera change and no merge.
- **Rejected candidates kept:** the adaptive candidates stay on `d29de3e`.

## Model acquisition gates
Only one model at a time, starting with SSD MobileNetV2.

| ID | Requirement |
|---|---|
| L1 | **Provenance.** An official Google MediaPipe artifact from `storage.googleapis.com/mediapipe-models`, as linked from the MediaPipe Object Detector documentation. |
| L2 | **Integrity.** After download, the MD5 matches Google Cloud Storage's published `x-goog-hash`, and the SHA-256 is recorded. |
| L3 | **Licence.** Confirmed from an official source before download. |
| L4 | **Size.** At most 30 MB, on D: only. |
| L5 | **Runtime.** The existing MediaPipe Tasks Vision 1.2.3 `ObjectDetector` only. No new framework. |

## Stage 1 measurements
Phone bench, detector only, GPU delegate, category "person", score threshold 0.3 and 0.5.

| ID | Requirement |
|---|---|
| D-1 | **Live camera, 45 s runs:** detector p50/p95 ms, analysed fps, person-present rate, long tasks, Chrome PSS, battery temperature. Each condition run at least twice (repeat variation), alternating with the two-person pose baseline. |
| D-2 | **The existing 12 composited identity scenarios** (development subjects 1–2 only). Per frame: number of person boxes, and whether each truth person (patient, newcomer, reflection) is matched by a box (box contains the truth torso centre). Small, background, partial and overlapping cases reported separately. Coverage compared with the two-person pose baseline's candidate count. |
| D-3 | **Budget verdict.** Sequential detector p50 + one-person pose (32.9 ms) must be ≤ 41.6 ms, i.e. a 25 % cut against 55.5 ms, so the detector p50 must be ≤ 8.7 ms. Over budget: report, and do not integrate. |
| D-4 | **Parallel execution** (diagnostic only, if D-3 fails). Measure the actual pose ms with the detector running alongside it, and frame-to-result latency. |
