# Synthetic benchmark: swaps-B-guard2

- Evidence: **SYNTHETIC** (generator labels; not real-world accuracy)
- Commit: `799adf8+dirty` · engine: experimental · pipeline: engine=experimental filter=experimental
- Device: linux-x64 · browser/runtime: node v22.23.5 · model: none (synthetic landmarks) · backend: none (synthetic) · resolution: n/a
- Switches: `{"measurementSmoothing":true,"repPeakRefinement":false,"limbSwapGuard":true}`
- Dataset: synthetic seeds 101-108 · created 2026-12-09T13:09:44.180Z

| rows | seq | precision % (95% CI) | recall % (95% CI) | FP | missed | partial ok % | full ok % | side err % | peak abs err med / p95 | peak bias (95% CI) | lag med / p95 ms | still metric SD | still landmark % BH | interruptions |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ALL | 96 | 99.7 (98.8–99.9) | 93.2 (91.0–94.9) | 2 | 44 | 100.0 | 91.5 | 0.6 | 2.7 / 11.1 | -1.8 (-2.6–-0.7) | 115 / 130 | 2.41 | 1.41 | 62 |
| squat swaps slow 15fps | 8 | 100.0 (93.1–100.0) | 100.0 (93.1–100.0) | 0 | 0 | 100.0 | 94.1 | – | 1.5 / 4.1 | -0.2 (-1.0–0.4) | 125 / 130 | 2.80 | 2.03 | 0 |
| squat swaps slow 30fps | 8 | 100.0 (93.0–100.0) | 100.0 (93.0–100.0) | 0 | 0 | 100.0 | 100.0 | – | 1.1 / 4.0 | -0.7 (-1.2–-0.3) | 125 / 135 | 2.20 | 1.37 | 0 |
| squat swaps normal 15fps | 8 | 100.0 (93.6–100.0) | 100.0 (93.6–100.0) | 0 | 0 | 100.0 | 100.0 | – | 1.7 / 4.5 | 1.4 (0.9–2.1) | 120 / 123 | 1.88 | 1.09 | 0 |
| squat swaps normal 30fps | 8 | 100.0 (93.2–100.0) | 100.0 (93.2–100.0) | 0 | 0 | 100.0 | 100.0 | – | 1.3 / 3.6 | 0.7 (0.1–1.3) | 120 / 132 | 1.78 | 1.06 | 0 |
| squat swaps fast 15fps | 8 | 100.0 (91.6–100.0) | 73.7 (61.0–83.4) | 0 | 15 | 100.0 | 90.0 | – | 5.5 / 9.4 | 5.3 (4.4–6.0) | 113 / 120 | 1.76 | 1.35 | 0 |
| squat swaps fast 30fps | 8 | 100.0 (91.4–100.0) | 70.7 (58.0–80.8) | 0 | 17 | 100.0 | 91.2 | – | 3.9 / 6.7 | 3.6 (3.2–4.2) | 115 / 120 | 1.28 | 0.81 | 0 |
| shoulder-abduction swaps slow 15fps | 8 | 100.0 (93.6–100.0) | 100.0 (93.6–100.0) | 0 | 0 | 100.0 | 97.6 | 0.0 | 1.8 / 4.6 | -1.7 (-2.2–-1.0) | 113 / 120 | 3.85 | 1.94 | 22 |
| shoulder-abduction swaps slow 30fps | 8 | 98.0 (89.5–99.6) | 98.0 (89.5–99.6) | 1 | 1 | 100.0 | 100.0 | 0.0 | 1.3 / 3.5 | -0.8 (-1.3–-0.4) | 115 / 120 | 3.31 | 1.75 | 5 |
| shoulder-abduction swaps normal 15fps | 8 | 98.3 (90.9–99.7) | 95.0 (86.3–98.3) | 1 | 3 | 100.0 | 80.5 | 0.0 | 4.5 / 8.7 | -4.5 (-5.2–-3.9) | 108 / 115 | 2.88 | 1.57 | 17 |
| shoulder-abduction swaps normal 30fps | 8 | 100.0 (93.1–100.0) | 98.1 (90.1–99.7) | 0 | 1 | 100.0 | 94.3 | 0.0 | 3.7 / 5.8 | -3.4 (-3.7–-2.5) | 110 / 113 | 2.16 | 1.38 | 4 |
| shoulder-abduction swaps fast 15fps | 8 | 100.0 (92.4–100.0) | 88.7 (77.4–94.7) | 0 | 6 | 100.0 | 75.7 | 0.0 | 10.4 / 15.4 | -10.8 (-12.1–-9.1) | 100 / 103 | 2.16 | 1.42 | 8 |
| shoulder-abduction swaps fast 30fps | 8 | 100.0 (93.0–100.0) | 98.1 (89.9–99.7) | 0 | 1 | 100.0 | 76.9 | 3.9 | 8.8 / 14.7 | -9.1 (-10.2–-7.7) | 100 / 103 | 2.84 | 1.15 | 6 |
