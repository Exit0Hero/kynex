# Synthetic benchmark: d4-s1-off-wr

- Evidence: **SYNTHETIC** (generator labels; not real-world accuracy)
- Commit: `76c3cef9+dirty` · engine: experimental · pipeline: engine=experimental filter=experimental-refined
- Device: win32-x64 · browser/runtime: node v22.24.0 · model: none (synthetic landmarks) · backend: none (synthetic) · resolution: n/a
- Switches: `{"measurementSmoothing":true,"repPeakRefinement":true,"limbSwapGuard":false,"limbSwapRestore":false,"wholeRep":true,"sides":"alternating"}`
- Dataset: synthetic seeds 101-108 · created 2026-12-30T08:38:35.617Z

| rows | seq | precision % (95% CI) | recall % (95% CI) | FP | missed | partial ok % | full ok % | side err % | peak abs err med / p95 | peak bias (95% CI) | lag med / p95 ms | still metric SD | still landmark % BH | interruptions |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ALL | 96 | 95.5 (93.7–96.8) | 98.3 (97.0–99.1) | 30 | 11 | 100.0 | 96.7 | 5.1 | 2.0 / 7.0 | -1.2 (-1.6–-0.6) | 115 / 130 | 2.75 | 1.24 | 0 |
| squat swaps slow 15fps | 8 | 100.0 (93.1–100.0) | 100.0 (93.1–100.0) | 0 | 0 | 100.0 | 100.0 | – | 2.2 / 5.8 | -2.4 (-3.1–-1.8) | 125 / 130 | 2.80 | 2.03 | 0 |
| squat swaps slow 30fps | 8 | 100.0 (93.0–100.0) | 100.0 (93.0–100.0) | 0 | 0 | 100.0 | 100.0 | – | 3.2 / 7.9 | -3.4 (-4.0–-2.9) | 125 / 135 | 2.20 | 1.37 | 0 |
| squat swaps normal 15fps | 8 | 100.0 (93.6–100.0) | 100.0 (93.6–100.0) | 0 | 0 | 100.0 | 100.0 | – | 2.0 / 5.5 | -1.8 (-2.3–-1.1) | 120 / 123 | 1.88 | 1.09 | 0 |
| squat swaps normal 30fps | 8 | 100.0 (93.2–100.0) | 100.0 (93.2–100.0) | 0 | 0 | 100.0 | 100.0 | – | 2.3 / 7.2 | -2.7 (-3.4–-1.9) | 120 / 132 | 1.78 | 1.06 | 0 |
| squat swaps fast 15fps | 8 | 100.0 (93.7–100.0) | 100.0 (93.7–100.0) | 0 | 0 | 100.0 | 100.0 | – | 1.7 / 4.8 | -0.6 (-1.4–0.1) | 113 / 120 | 1.76 | 1.35 | 0 |
| squat swaps fast 30fps | 8 | 100.0 (93.6–100.0) | 96.6 (88.3–99.0) | 0 | 2 | 100.0 | 100.0 | – | 1.6 / 4.6 | -1.4 (-1.8–-1.1) | 115 / 120 | 1.28 | 0.81 | 0 |
| shoulder-abduction swaps slow 15fps | 8 | 75.7 (64.8–84.0) | 100.0 (93.6–100.0) | 18 | 0 | 100.0 | 92.7 | 7.1 | 2.2 / 12.0 | -0.2 (-1.7–1.6) | 110 / 138 | 4.66 | 1.54 | 0 |
| shoulder-abduction swaps slow 30fps | 8 | 98.0 (89.7–99.7) | 100.0 (92.9–100.0) | 1 | 0 | 100.0 | 100.0 | 0.0 | 1.9 / 6.7 | 2.4 (1.7–3.2) | 115 / 127 | 3.64 | 1.23 | 0 |
| shoulder-abduction swaps normal 15fps | 8 | 85.7 (75.7–92.1) | 100.0 (94.0–100.0) | 10 | 0 | 100.0 | 81.0 | 15.0 | 2.2 / 27.5 | -3.0 (-4.6–-1.5) | 105 / 123 | 3.50 | 1.21 | 0 |
| shoulder-abduction swaps normal 30fps | 8 | 100.0 (93.1–100.0) | 98.1 (90.1–99.7) | 0 | 1 | 100.0 | 100.0 | 0.0 | 1.5 / 6.3 | 1.6 (0.8–2.6) | 108 / 118 | 2.78 | 0.92 | 0 |
| shoulder-abduction swaps fast 15fps | 8 | 97.9 (89.1–99.6) | 88.7 (77.4–94.7) | 1 | 6 | 100.0 | 92.1 | 6.4 | 1.6 / 15.2 | -2.4 (-4.2–-0.5) | 100 / 108 | 3.46 | 1.29 | 0 |
| shoulder-abduction swaps fast 30fps | 8 | 100.0 (92.9–100.0) | 96.2 (87.0–98.9) | 0 | 2 | 100.0 | 97.4 | 0.0 | 1.9 / 4.4 | 0.0 (-0.5–0.5) | 98 / 108 | 3.23 | 0.95 | 0 |
