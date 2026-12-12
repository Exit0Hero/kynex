# Confident-error detection (P3.2): evaluation, 10 Dec 2026

Question: which primary-only signals reliably find landmarks MediaPipe misplaces while reporting HIGH confidence (the
case Phase 2's low-confidence trigger missed), so they can trigger secondary verification?

Evidence: SYNTHETIC (same 96 sequences and injected errors as bench/multimodel/sim.ts) and REAL development video
(clean MediaPipe Full output on Google's tfjs-models test videos, bench/results/2026-12-10-models; false alarms only).
Frame-level rates in `confident-error.md` (`bench/multimodel/detector.ts`).

| Signal | Error frames found (synthetic) | Onsets found | False-flag frames, synthetic clean | False flags, real pose_1 (30 fps) | real squats (5 fps) |
|---|---|---|---|---|---|
| **Adaptive jump guard (P3.1)** | **95.9%** | **99.0%** | **0.00%** | 1.67% (2/120) | 0/65 (not judged: frames 200 ms apart) |
| Segment-length / bilateral detector, attempt 1 | 73.4% | 75.0% | 0.99% | 55.0% | 96.9% |
| Segment-length / bilateral detector, attempt 2 | 48.1% | 56.3% | 0.00% | 22.5% | 0/65 (not judged) |
| Guard + detector (attempt 2) | 95.9% | 99.0% | 0.00% | 22.5% | 0/65 |

**Decision: the guard's jump flags are the confident-error trigger; segment-length and bilateral signals are REJECTED
as triggers** (no added detection, many false alarms on real output: real 2D segment lengths change abruptly, p99
frame-to-frame 0.26 at 30 fps). `ConfidentErrorDetector` stays in lib/motion-experimental for reproducibility, unwired.
The guard's 2 real flags (pose_1 frames 118-119, left wrist): frame 118 is a fast real movement on which MediaPipe
Lite and MoveNet Thunder agree with Full (likely false alarm); frame 119 Full disagrees with both by ~0.25 torso
(possibly a real Full error). Synthetic rates depend on the injected-error model (sim.ts header).
Not investigated (no defensible measurement possible without annotated data): unexpected movement direction and
exercise-specific geometry triggers.
