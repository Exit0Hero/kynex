# Measurement filter study: evaluation

- Evidence: **SYNTHETIC** (generator labels; not real-world accuracy)
- Commit: `8517471+dirty` · engine: experimental · pipeline: filter study (6 filters)
- Device: linux-x64 · browser/runtime: node v22.23.5 · model: none (synthetic landmarks) · backend: none (synthetic) · resolution: n/a
- Switches: `{}`
- Dataset: synthetic eval seeds 101-108 · created 2026-12-09T11:31:07.139Z

Parameters chosen on tuning seeds 1-4 only (see study.ts header).

## Overall

| rows | seq | precision % (95% CI) | recall % (95% CI) | FP | missed | partial ok % | full ok % | side err % | peak abs err med / p95 | peak bias (95% CI) | lag med / p95 ms | still metric SD | still landmark % BH | interruptions |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Kalman CV (kf q8 r0.04 g4) | 1728 | 100.0 (99.9–100.0) | 95.6 (95.2–96.0) | 2 | 509 | 99.7 | 99.6 | 0.0 | 2.5 / 8.0 | 0.2 (-0.1–0.3) | 5 / 15 | 1.79 | 0.66 | 1 |

## By perturbation

| rows | seq | precision % (95% CI) | recall % (95% CI) | FP | missed | partial ok % | full ok % | side err % | peak abs err med / p95 | peak bias (95% CI) | lag med / p95 ms | still metric SD | still landmark % BH | interruptions |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| clean · Kalman CV (kf q8 r0.04 g4) | 288 | 100.0 (99.8–100.0) | 95.9 (94.9–96.7) | 0 | 79 | 100.0 | 100.0 | 0.0 | 0.8 / 3.7 | 0.5 (0.2–0.6) | 0 / 10 | 0.01 | 0.01 | 0 |
| noise · Kalman CV (kf q8 r0.04 g4) | 288 | 100.0 (99.8–100.0) | 96.0 (95.1–96.8) | 0 | 77 | 100.0 | 99.7 | 0.0 | 2.7 / 6.8 | -0.1 (-0.5–0.2) | 5 / 15 | 2.01 | 0.76 | 0 |
| spikes · Kalman CV (kf q8 r0.04 g4) | 288 | 100.0 (99.8–100.0) | 95.8 (94.8–96.6) | 0 | 82 | 100.0 | 99.6 | 0.0 | 2.7 / 7.0 | -0.2 (-0.6–0.1) | 5 / 15 | 2.02 | 0.76 | 0 |
| irregular · Kalman CV (kf q8 r0.04 g4) | 288 | 100.0 (99.8–100.0) | 95.1 (94.1–96.0) | 0 | 94 | 100.0 | 99.5 | 0.0 | 2.7 / 6.9 | -0.1 (-0.5–0.1) | 5 / 15 | 2.05 | 0.76 | 0 |
| occlusion · Kalman CV (kf q8 r0.04 g4) | 288 | 100.0 (99.8–100.0) | 95.7 (94.7–96.5) | 0 | 83 | 100.0 | 99.4 | 0.0 | 3.0 / 16.2 | 0.6 (0.1–1.0) | 5 / 15 | 2.00 | 0.76 | 0 |
| combined · Kalman CV (kf q8 r0.04 g4) | 288 | 99.9 (99.6–100.0) | 95.1 (94.1–96.0) | 2 | 94 | 98.4 | 99.2 | 0.0 | 3.5 / 18.0 | 0.4 (-0.2–0.9) | 5 / 15 | 2.65 | 0.94 | 1 |

## By speed

| rows | seq | precision % (95% CI) | recall % (95% CI) | FP | missed | partial ok % | full ok % | side err % | peak abs err med / p95 | peak bias (95% CI) | lag med / p95 ms | still metric SD | still landmark % BH | interruptions |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| slow · Kalman CV (kf q8 r0.04 g4) | 576 | 99.9 (99.8–100.0) | 99.9 (99.8–100.0) | 2 | 2 | 99.8 | 99.9 | 0.0 | 2.3 / 7.5 | -0.1 (-0.4–0.2) | 0 / 10 | 1.85 | 0.69 | 0 |
| normal · Kalman CV (kf q8 r0.04 g4) | 576 | 100.0 (99.9–100.0) | 99.8 (99.6–99.9) | 0 | 7 | 99.8 | 99.6 | 0.0 | 2.2 / 7.5 | 0.0 (-0.2–0.3) | 5 / 10 | 1.78 | 0.65 | 0 |
| fast · Kalman CV (kf q8 r0.04 g4) | 576 | 100.0 (99.9–100.0) | 87.2 (86.1–88.2) | 0 | 500 | 99.5 | 99.2 | 0.0 | 3.0 / 9.1 | 0.7 (0.1–0.7) | 10 / 15 | 1.75 | 0.64 | 1 |

## By frame rate

| rows | seq | precision % (95% CI) | recall % (95% CI) | FP | missed | partial ok % | full ok % | side err % | peak abs err med / p95 | peak bias (95% CI) | lag med / p95 ms | still metric SD | still landmark % BH | interruptions |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 10 fps · Kalman CV (kf q8 r0.04 g4) | 288 | 99.9 (99.7–100.0) | 96.4 (95.5–97.2) | 1 | 70 | 99.6 | 98.3 | 0.0 | 1.9 / 9.6 | -0.5 (-0.9–-0.2) | 5 / 15 | 2.10 | 0.72 | 1 |
| 15 fps · Kalman CV (kf q8 r0.04 g4) | 288 | 100.0 (99.8–100.0) | 95.1 (94.0–95.9) | 0 | 99 | 99.2 | 99.8 | 0.0 | 2.1 / 7.8 | 0.1 (-0.3–0.4) | 5 / 15 | 1.87 | 0.69 | 0 |
| 20 fps · Kalman CV (kf q8 r0.04 g4) | 288 | 100.0 (99.8–100.0) | 96.6 (95.7–97.3) | 0 | 65 | 100.0 | 99.6 | 0.0 | 2.3 / 7.5 | 0.2 (-0.2–0.6) | 5 / 15 | 1.82 | 0.68 | 0 |
| 25 fps · Kalman CV (kf q8 r0.04 g4) | 288 | 99.9 (99.7–100.0) | 95.2 (94.2–96.1) | 1 | 93 | 99.8 | 99.9 | 0.0 | 2.6 / 7.9 | 0.3 (-0.2–0.6) | 5 / 10 | 1.76 | 0.67 | 0 |
| 30 fps · Kalman CV (kf q8 r0.04 g4) | 288 | 100.0 (99.8–100.0) | 94.7 (93.6–95.6) | 0 | 101 | 100.0 | 99.9 | 0.0 | 2.9 / 8.0 | 0.3 (-0.2–0.7) | 5 / 15 | 1.72 | 0.66 | 0 |
| 60 fps · Kalman CV (kf q8 r0.04 g4) | 288 | 100.0 (99.8–100.0) | 95.7 (94.7–96.5) | 0 | 81 | 99.8 | 100.0 | 0.0 | 3.1 / 7.6 | 0.6 (0.0–1.0) | 5 / 15 | 1.47 | 0.56 | 0 |

## By exercise

| rows | seq | precision % (95% CI) | recall % (95% CI) | FP | missed | partial ok % | full ok % | side err % | peak abs err med / p95 | peak bias (95% CI) | lag med / p95 ms | still metric SD | still landmark % BH | interruptions |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| squat · Kalman CV (kf q8 r0.04 g4) | 864 | 100.0 (99.9–100.0) | 91.4 (90.7–92.1) | 2 | 505 | 99.8 | 99.8 | – | 2.5 / 6.9 | -2.6 (-2.7–-2.5) | 5 / 15 | 1.69 | 0.66 | 0 |
| shoulder-abduction · Kalman CV (kf q8 r0.04 g4) | 864 | 100.0 (99.9–100.0) | 99.9 (99.8–100.0) | 0 | 4 | 99.7 | 99.3 | 0.0 | 2.5 / 11.2 | 2.7 (2.6–2.9) | 5 / 15 | 1.89 | 0.66 | 1 |
