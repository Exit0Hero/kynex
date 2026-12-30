# Synthetic benchmark: a2-s3-left-off

- Evidence: **SYNTHETIC** (generator labels; not real-world accuracy)
- Commit: `cab02ca2+dirty` · engine: experimental · pipeline: engine=experimental filter=experimental-refined
- Device: win32-x64 · browser/runtime: node v22.24.0 · model: none (synthetic landmarks) · backend: none (synthetic) · resolution: n/a
- Switches: `{"measurementSmoothing":true,"repPeakRefinement":true,"limbSwapGuard":false,"limbSwapRestore":false,"wholeRep":false,"sides":"left"}`
- Dataset: synthetic seeds 101-108 · created 2026-12-30T08:46:17.331Z

| rows | seq | precision % (95% CI) | recall % (95% CI) | FP | missed | partial ok % | full ok % | side err % | peak abs err med / p95 | peak bias (95% CI) | lag med / p95 ms | still metric SD | still landmark % BH | interruptions |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ALL | 96 | 93.2 (91.1–94.9) | 97.8 (96.4–98.7) | 46 | 14 | 100.0 | 95.7 | 3.3 | 1.7 / 7.4 | 0.3 (-0.1–0.8) | 108 / 125 | 3.11 | 1.04 | 0 |
| shoulder-abduction swaps slow 15fps | 8 | 71.8 (61.0–80.6) | 100.0 (93.6–100.0) | 22 | 0 | 100.0 | 90.2 | 10.7 | 2.2 / 20.0 | -0.7 (-2.6–1.1) | 113 / 133 | 4.66 | 1.54 | 0 |
| shoulder-abduction swaps slow 24fps | 8 | 90.3 (80.5–95.5) | 100.0 (93.6–100.0) | 6 | 0 | 100.0 | 95.3 | 3.6 | 1.9 / 6.1 | 0.8 (-0.6–2.1) | 118 / 128 | 3.29 | 1.29 | 0 |
| shoulder-abduction swaps slow 30fps | 8 | 96.2 (87.0–98.9) | 100.0 (92.9–100.0) | 2 | 0 | 100.0 | 97.4 | 0.0 | 1.9 / 6.9 | 1.9 (1.2–2.6) | 115 / 127 | 3.64 | 1.23 | 0 |
| shoulder-abduction swaps slow 60fps | 8 | 92.3 (81.8–97.0) | 100.0 (92.6–100.0) | 4 | 0 | 100.0 | 100.0 | 0.0 | 1.4 / 5.6 | 1.6 (0.9–2.7) | 118 / 120 | 2.46 | 0.72 | 0 |
| shoulder-abduction swaps normal 15fps | 8 | 85.7 (75.7–92.1) | 100.0 (94.0–100.0) | 10 | 0 | 100.0 | 81.0 | 15.0 | 1.9 / 27.5 | -3.4 (-4.8–-1.8) | 108 / 118 | 3.49 | 1.21 | 0 |
| shoulder-abduction swaps normal 24fps | 8 | 98.3 (91.0–99.7) | 98.3 (91.0–99.7) | 1 | 1 | 100.0 | 97.1 | 1.7 | 2.7 / 7.1 | 1.5 (0.8–2.2) | 110 / 117 | 2.77 | 0.96 | 0 |
| shoulder-abduction swaps normal 30fps | 8 | 100.0 (93.2–100.0) | 100.0 (93.2–100.0) | 0 | 0 | 100.0 | 100.0 | 0.0 | 1.3 / 8.0 | 1.3 (0.3–2.5) | 110 / 118 | 2.75 | 0.92 | 0 |
| shoulder-abduction swaps normal 60fps | 8 | 100.0 (93.4–100.0) | 100.0 (93.4–100.0) | 0 | 0 | 100.0 | 100.0 | 0.0 | 1.4 / 4.4 | 1.3 (0.8–1.9) | 108 / 113 | 2.38 | 0.62 | 0 |
| shoulder-abduction swaps fast 15fps | 8 | 97.9 (89.1–99.6) | 88.7 (77.4–94.7) | 1 | 6 | 100.0 | 89.5 | 6.4 | 1.5 / 15.4 | -2.7 (-4.4–-0.7) | 100 / 107 | 3.45 | 1.28 | 0 |
| shoulder-abduction swaps fast 24fps | 8 | 100.0 (93.0–100.0) | 92.7 (82.7–97.1) | 0 | 4 | 100.0 | 100.0 | 0.0 | 1.6 / 5.1 | 0.7 (0.0–1.1) | 100 / 105 | 2.95 | 1.13 | 0 |
| shoulder-abduction swaps fast 30fps | 8 | 100.0 (92.9–100.0) | 96.2 (87.0–98.9) | 0 | 2 | 100.0 | 100.0 | 0.0 | 1.6 / 5.3 | 0.4 (-0.0–1.0) | 95 / 108 | 3.21 | 0.95 | 0 |
| shoulder-abduction swaps fast 60fps | 8 | 100.0 (93.0–100.0) | 98.1 (89.9–99.7) | 0 | 1 | 100.0 | 100.0 | 0.0 | 1.4 / 3.8 | 0.8 (0.1–1.2) | 100 / 103 | 2.30 | 0.62 | 0 |
