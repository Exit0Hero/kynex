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

## Stage 1 results (iQOO Neo 9, Chrome, 2026-12-14; phone 35.7–37.2 °C)

Model: official `ssd_mobilenet_v2.tflite` float32 v1, 11 316 189 bytes, MD5 matches Google `x-goog-hash`, SHA-256 `b8ccb1a25d45455ba52e85f26531948e1cb75efeb94c7c3d456d54fd4d6fbdd2`. L3 licence: **unconfirmed** (no official Google licence statement; only a community card claims Apache-2.0); user approved internal feasibility use only. Stored at `D:/dev/models/`, not committed.

### D-1 live camera (45 s runs, person in view)

| Run | p50 ms | p95 ms | analysed fps | long tasks/min | Chrome PSS MB |
|---|---|---|---|---|---|
| Detector GPU thr 0.5 (a / b) | 50.8 / 52.6 | 58.4 / 58.6 | 18.5 / 18.2 | 626 / 763 | 3319 / 3525 |
| Detector GPU thr 0.3 | 50.3 | 58.5 | 18.4 | 582 | 3418 |
| Detector CPU thr 0.5 (a / b, diagnostic) | 114.7 / 115.5 | 125.2 / 126.7 | 8.9 / 8.6 | 534 / 515 | 3360 / 3291 |
| Two-person pose baseline (b) | 52.7 | 59.8 | 17.2 | 679 | 3360 |

Baseline run (a) is excluded: person present in only 22 % of frames, so its 27.7 ms p50 is not comparable. Detector model load 509–545 ms.

### D-2 composited scenarios (development subjects 1–2 only)

Detector p50 52.8–54.6 ms (two runs 40.6–41.9 ms). Patient covered by a detector box in 100 % of patient frames in every scenario.

| Scenario | Two-person pose saw other person | Detector covered other person (thr 0.3 / 0.5) | Mean boxes (0.3 / 0.5) |
|---|---|---|---|
| alone | – | – | 2.02 / 1.72 |
| background | 0 % | 100 / 96 % | 3.02 / 2.44 |
| crossing | 40 % | 75 / 75 % | 2.22 / 1.79 |
| substitution | 8 % | 100 / 95 % | 2.05 / 1.52 |
| larger | 100 % | 100 / 100 % | 2.30 / 1.93 |
| overlap | 9 % | 100 / 100 % | 2.43 / 1.98 |
| disappear | – | – | 1.88 / 1.58 |
| reflection | 100 % | 100 / 100 % | 2.82 / 2.24 |

The detector sees competing people more often than two-person pose, but emits spurious or duplicate person boxes even with one person (mean 1.7–2.0 boxes when alone). Box coverage is not identity evidence.

### D-3 budget verdict: **FAIL**

Detector p50 ≈ 50–55 ms on GPU (≈ 115 ms on CPU) against the 8.7 ms budget, about 6× over. Sequential detector + one-person pose ≈ 83–88 ms, slower than the current two-person pose (≈ 53–56 ms). No performance advantage; Stage 2 not started and no integration built.

### D-4 parallel diagnostic: not run

With the detector alone costing about as much as two-person pose on the same GPU, a parallel run cannot reach the 25 % target; omitted to save phone time and tokens.

Raw runs: `D:/dev/kynex-fixtures/phone-2026-12-14-detector/` (not committed).
