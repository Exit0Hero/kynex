# Synthetic benchmark: swaps-B-guard

- Evidence: **SYNTHETIC** (generator labels; not real-world accuracy)
- Commit: `unknown` · engine: experimental · pipeline: engine=experimental filter=experimental
- Device: linux-x64 · browser/runtime: node v22.23.5 · model: none (synthetic landmarks) · backend: none (synthetic) · resolution: n/a
- Switches: `{"measurementSmoothing":true,"repPeakRefinement":false,"limbSwapGuard":true}`
- Dataset: synthetic seeds 101-108 · created 2026-12-09T13:05:36.717Z

| rows | seq | precision % (95% CI) | recall % (95% CI) | FP | missed | partial ok % | full ok % | side err % | peak abs err med / p95 | peak bias (95% CI) | lag med / p95 ms | still metric SD | still landmark % BH | interruptions |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ALL | 96 | 99.0 (97.9–99.5) | 92.8 (90.5–94.5) | 6 | 47 | 100.0 | 89.4 | 1.9 | 2.8 / 12.6 | -2.5 (-3.3–-1.2) | 115 / 125 | 2.27 | 1.63 | 0 |
| squat swaps slow 15fps | 8 | 100.0 (93.1–100.0) | 100.0 (93.1–100.0) | 0 | 0 | 100.0 | 97.1 | – | 1.5 / 4.0 | -0.3 (-1.0–0.1) | 115 / 127 | 2.65 | 2.63 | 0 |
| squat swaps slow 30fps | 8 | 100.0 (93.0–100.0) | 100.0 (93.0–100.0) | 0 | 0 | 100.0 | 100.0 | – | 1.1 / 3.9 | -0.6 (-1.1–-0.2) | 123 / 133 | 1.21 | 1.90 | 0 |
| squat swaps normal 15fps | 8 | 100.0 (93.6–100.0) | 100.0 (93.6–100.0) | 0 | 0 | 100.0 | 97.4 | – | 1.9 / 5.0 | 1.3 (0.6–2.2) | 115 / 122 | 1.62 | 1.42 | 0 |
| squat swaps normal 30fps | 8 | 100.0 (93.2–100.0) | 100.0 (93.2–100.0) | 0 | 0 | 100.0 | 97.1 | – | 1.4 / 4.4 | 0.5 (-0.1–1.2) | 118 / 123 | 1.11 | 1.49 | 0 |
| squat swaps fast 15fps | 8 | 100.0 (90.8–100.0) | 66.7 (53.7–77.5) | 0 | 19 | 100.0 | 89.2 | – | 5.0 / 9.4 | 5.1 (4.3–5.9) | 108 / 120 | 1.16 | 1.96 | 0 |
| squat swaps fast 30fps | 8 | 100.0 (91.0–100.0) | 67.2 (54.4–77.9) | 0 | 19 | 100.0 | 90.6 | – | 3.9 / 6.8 | 3.6 (3.1–4.3) | 113 / 115 | 1.02 | 0.93 | 0 |
| shoulder-abduction swaps slow 15fps | 8 | 93.3 (84.1–97.4) | 100.0 (93.6–100.0) | 4 | 0 | 100.0 | 87.8 | 5.4 | 1.8 / 23.7 | -4.6 (-9.2–-1.7) | 115 / 128 | 4.49 | 1.94 | 0 |
| shoulder-abduction swaps slow 30fps | 8 | 100.0 (92.9–100.0) | 100.0 (92.9–100.0) | 0 | 0 | 100.0 | 100.0 | 0.0 | 1.3 / 3.5 | -0.8 (-1.3–-0.4) | 115 / 120 | 3.32 | 1.75 | 0 |
| shoulder-abduction swaps normal 15fps | 8 | 96.8 (89.0–99.1) | 100.0 (94.0–100.0) | 2 | 0 | 100.0 | 73.8 | 3.3 | 4.6 / 31.1 | -7.7 (-8.7–-6.6) | 105 / 115 | 3.47 | 1.56 | 0 |
| shoulder-abduction swaps normal 30fps | 8 | 100.0 (93.2–100.0) | 100.0 (93.2–100.0) | 0 | 0 | 100.0 | 94.4 | 0.0 | 3.7 / 5.8 | -3.4 (-3.8–-2.6) | 110 / 113 | 2.16 | 1.38 | 0 |
| shoulder-abduction swaps fast 15fps | 8 | 100.0 (92.3–100.0) | 86.8 (75.2–93.5) | 0 | 7 | 100.0 | 73.0 | 2.2 | 10.7 / 15.7 | -11.7 (-13.5–-10.4) | 100 / 103 | 2.16 | 1.42 | 0 |
| shoulder-abduction swaps fast 30fps | 8 | 100.0 (92.9–100.0) | 96.2 (87.0–98.9) | 0 | 2 | 100.0 | 76.9 | 0.0 | 8.6 / 13.1 | -8.4 (-9.1–-7.6) | 100 / 103 | 2.84 | 1.15 | 0 |
