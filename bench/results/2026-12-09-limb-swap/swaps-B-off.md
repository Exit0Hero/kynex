# Synthetic benchmark: swaps-B-off

- Evidence: **SYNTHETIC** (generator labels; not real-world accuracy)
- Commit: `unknown` · engine: experimental · pipeline: engine=experimental filter=experimental
- Device: linux-x64 · browser/runtime: node v22.23.5 · model: none (synthetic landmarks) · backend: none (synthetic) · resolution: n/a
- Switches: `{"measurementSmoothing":true,"repPeakRefinement":false,"limbSwapGuard":false}`
- Dataset: synthetic seeds 101-108 · created 2026-12-09T13:05:36.582Z

| rows | seq | precision % (95% CI) | recall % (95% CI) | FP | missed | partial ok % | full ok % | side err % | peak abs err med / p95 | peak bias (95% CI) | lag med / p95 ms | still metric SD | still landmark % BH | interruptions |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ALL | 96 | 97.9 (96.4–98.8) | 93.2 (91.0–94.9) | 13 | 44 | 100.0 | 91.3 | 1.9 | 2.9 / 13.0 | -1.1 (-2.0–-0.1) | 115 / 130 | 2.75 | 1.24 | 0 |
| squat swaps slow 15fps | 8 | 100.0 (93.1–100.0) | 100.0 (93.1–100.0) | 0 | 0 | 100.0 | 94.1 | – | 1.5 / 4.1 | -0.2 (-1.0–0.4) | 125 / 130 | 2.80 | 2.03 | 0 |
| squat swaps slow 30fps | 8 | 100.0 (93.0–100.0) | 100.0 (93.0–100.0) | 0 | 0 | 100.0 | 100.0 | – | 1.1 / 4.0 | -0.7 (-1.2–-0.3) | 125 / 135 | 2.20 | 1.37 | 0 |
| squat swaps normal 15fps | 8 | 100.0 (93.6–100.0) | 100.0 (93.6–100.0) | 0 | 0 | 100.0 | 100.0 | – | 1.7 / 4.5 | 1.4 (0.9–2.1) | 120 / 123 | 1.88 | 1.09 | 0 |
| squat swaps normal 30fps | 8 | 100.0 (93.2–100.0) | 100.0 (93.2–100.0) | 0 | 0 | 100.0 | 100.0 | – | 1.3 / 3.6 | 0.7 (0.1–1.3) | 120 / 132 | 1.78 | 1.06 | 0 |
| squat swaps fast 15fps | 8 | 100.0 (91.6–100.0) | 73.7 (61.0–83.4) | 0 | 15 | 100.0 | 90.0 | – | 5.5 / 9.4 | 5.3 (4.4–6.0) | 113 / 120 | 1.76 | 1.35 | 0 |
| squat swaps fast 30fps | 8 | 100.0 (91.4–100.0) | 70.7 (58.0–80.8) | 0 | 17 | 100.0 | 91.2 | – | 3.9 / 6.7 | 3.6 (3.2–4.2) | 115 / 120 | 1.28 | 0.81 | 0 |
| shoulder-abduction swaps slow 15fps | 8 | 87.3 (76.9–93.4) | 98.2 (90.6–99.7) | 8 | 1 | 100.0 | 97.6 | 1.8 | 2.3 / 19.1 | -0.1 (-2.5–1.9) | 110 / 138 | 4.66 | 1.54 | 0 |
| shoulder-abduction swaps slow 30fps | 8 | 96.2 (87.0–98.9) | 100.0 (92.9–100.0) | 2 | 0 | 100.0 | 100.0 | 0.0 | 1.6 / 26.6 | 2.2 (0.2–4.6) | 115 / 127 | 3.64 | 1.23 | 0 |
| shoulder-abduction swaps normal 15fps | 8 | 95.2 (86.9–98.4) | 100.0 (94.0–100.0) | 3 | 0 | 100.0 | 78.6 | 6.7 | 4.6 / 29.6 | -5.1 (-7.6–-2.0) | 105 / 123 | 3.50 | 1.21 | 0 |
| shoulder-abduction swaps normal 30fps | 8 | 100.0 (93.1–100.0) | 98.1 (90.1–99.7) | 0 | 1 | 100.0 | 94.4 | 0.0 | 3.8 / 11.5 | -1.6 (-3.2–0.4) | 108 / 118 | 2.78 | 0.92 | 0 |
| shoulder-abduction swaps fast 15fps | 8 | 100.0 (92.3–100.0) | 86.8 (75.2–93.5) | 0 | 7 | 100.0 | 75.7 | 2.2 | 10.7 / 15.4 | -10.5 (-11.3–-9.9) | 100 / 108 | 3.46 | 1.29 | 0 |
| shoulder-abduction swaps fast 30fps | 8 | 100.0 (92.7–100.0) | 94.2 (84.4–98.0) | 0 | 3 | 100.0 | 76.3 | 0.0 | 8.6 / 12.5 | -7.2 (-8.8–-5.6) | 98 / 108 | 3.23 | 0.95 | 0 |
