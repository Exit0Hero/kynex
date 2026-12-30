# Synthetic benchmark: d4-s1-on-wr

- Evidence: **SYNTHETIC** (generator labels; not real-world accuracy)
- Commit: `76c3cef9+dirty` · engine: experimental · pipeline: engine=experimental filter=experimental-refined
- Device: win32-x64 · browser/runtime: node v22.24.0 · model: none (synthetic landmarks) · backend: none (synthetic) · resolution: n/a
- Switches: `{"measurementSmoothing":true,"repPeakRefinement":true,"limbSwapGuard":false,"limbSwapRestore":true,"wholeRep":true,"sides":"alternating"}`
- Dataset: synthetic seeds 101-108 · created 2026-12-30T08:38:39.406Z

| rows | seq | precision % (95% CI) | recall % (95% CI) | FP | missed | partial ok % | full ok % | side err % | peak abs err med / p95 | peak bias (95% CI) | lag med / p95 ms | still metric SD | still landmark % BH | interruptions |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ALL | 96 | 100.0 (99.4–100.0) | 99.1 (98.0–99.6) | 0 | 6 | 100.0 | 99.8 | 0.0 | 1.8 / 5.4 | -0.8 (-1.1–-0.4) | 115 / 130 | 1.58 | 1.19 | 8 |
| squat swaps slow 15fps | 8 | 100.0 (93.1–100.0) | 100.0 (93.1–100.0) | 0 | 0 | 100.0 | 100.0 | – | 2.2 / 5.8 | -2.4 (-3.1–-1.8) | 125 / 130 | 2.80 | 2.03 | 0 |
| squat swaps slow 30fps | 8 | 100.0 (93.0–100.0) | 100.0 (93.0–100.0) | 0 | 0 | 100.0 | 100.0 | – | 3.2 / 7.9 | -3.4 (-4.0–-2.9) | 125 / 135 | 2.20 | 1.37 | 0 |
| squat swaps normal 15fps | 8 | 100.0 (93.6–100.0) | 100.0 (93.6–100.0) | 0 | 0 | 100.0 | 100.0 | – | 2.0 / 5.5 | -1.8 (-2.3–-1.1) | 120 / 123 | 1.88 | 1.09 | 0 |
| squat swaps normal 30fps | 8 | 100.0 (93.2–100.0) | 100.0 (93.2–100.0) | 0 | 0 | 100.0 | 100.0 | – | 2.3 / 7.2 | -2.7 (-3.4–-1.9) | 120 / 132 | 1.78 | 1.06 | 0 |
| squat swaps fast 15fps | 8 | 100.0 (93.7–100.0) | 100.0 (93.7–100.0) | 0 | 0 | 100.0 | 100.0 | – | 1.7 / 4.8 | -0.6 (-1.4–0.1) | 113 / 120 | 1.76 | 1.35 | 0 |
| squat swaps fast 30fps | 8 | 100.0 (93.6–100.0) | 96.6 (88.3–99.0) | 0 | 2 | 100.0 | 100.0 | – | 1.6 / 4.6 | -1.4 (-1.8–-1.1) | 115 / 120 | 1.28 | 0.81 | 0 |
| shoulder-abduction swaps slow 15fps | 8 | 100.0 (93.6–100.0) | 100.0 (93.6–100.0) | 0 | 0 | 100.0 | 100.0 | 0.0 | 1.6 / 3.7 | 0.7 (0.0–1.5) | 120 / 123 | 1.47 | 1.29 | 6 |
| shoulder-abduction swaps slow 30fps | 8 | 100.0 (92.9–100.0) | 100.0 (92.9–100.0) | 0 | 0 | 100.0 | 100.0 | 0.0 | 1.8 / 4.6 | 1.6 (1.2–1.9) | 120 / 120 | 1.21 | 1.08 | 0 |
| shoulder-abduction swaps normal 15fps | 8 | 100.0 (94.0–100.0) | 100.0 (94.0–100.0) | 0 | 0 | 100.0 | 100.0 | 0.0 | 2.0 / 4.4 | 0.4 (-0.1–0.9) | 110 / 118 | 1.16 | 1.24 | 2 |
| shoulder-abduction swaps normal 30fps | 8 | 100.0 (93.2–100.0) | 100.0 (93.2–100.0) | 0 | 0 | 100.0 | 100.0 | 0.0 | 1.3 / 4.3 | 1.0 (0.6–1.5) | 115 / 115 | 1.11 | 0.85 | 0 |
| shoulder-abduction swaps fast 15fps | 8 | 100.0 (92.7–100.0) | 92.5 (82.1–97.0) | 0 | 4 | 100.0 | 100.0 | 0.0 | 1.4 / 5.3 | -0.6 (-1.0–-0.2) | 100 / 103 | 1.21 | 1.07 | 0 |
| shoulder-abduction swaps fast 30fps | 8 | 100.0 (93.1–100.0) | 100.0 (93.1–100.0) | 0 | 0 | 100.0 | 97.4 | 0.0 | 1.6 / 4.2 | -0.2 (-0.5–0.2) | 105 / 105 | 1.04 | 1.09 | 0 |
