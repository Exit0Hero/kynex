# Synthetic benchmark: a2-s3-alternating-off

- Evidence: **SYNTHETIC** (generator labels; not real-world accuracy)
- Commit: `cab02ca2+dirty` · engine: experimental · pipeline: engine=experimental filter=experimental-refined
- Device: win32-x64 · browser/runtime: node v22.24.0 · model: none (synthetic landmarks) · backend: none (synthetic) · resolution: n/a
- Switches: `{"measurementSmoothing":true,"repPeakRefinement":true,"limbSwapGuard":false,"limbSwapRestore":false,"wholeRep":false,"sides":"alternating"}`
- Dataset: synthetic seeds 101-108 · created 2026-12-30T08:45:56.939Z

| rows | seq | precision % (95% CI) | recall % (95% CI) | FP | missed | partial ok % | full ok % | side err % | peak abs err med / p95 | peak bias (95% CI) | lag med / p95 ms | still metric SD | still landmark % BH | interruptions |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ALL | 96 | 94.1 (92.0–95.6) | 97.7 (96.2–98.6) | 40 | 15 | 100.0 | 96.1 | 3.0 | 1.7 / 7.1 | 0.3 (-0.1–0.8) | 105 / 125 | 3.12 | 1.04 | 0 |
| shoulder-abduction swaps slow 15fps | 8 | 75.7 (64.8–84.0) | 100.0 (93.6–100.0) | 18 | 0 | 100.0 | 92.7 | 7.1 | 2.2 / 12.0 | -0.2 (-1.7–1.6) | 110 / 138 | 4.66 | 1.54 | 0 |
| shoulder-abduction swaps slow 24fps | 8 | 91.8 (82.2–96.4) | 100.0 (93.6–100.0) | 5 | 0 | 100.0 | 95.3 | 3.6 | 2.0 / 8.9 | 0.6 (-1.9–2.0) | 118 / 128 | 3.28 | 1.29 | 0 |
| shoulder-abduction swaps slow 30fps | 8 | 98.0 (89.7–99.7) | 100.0 (92.9–100.0) | 1 | 0 | 100.0 | 100.0 | 0.0 | 1.9 / 6.7 | 2.4 (1.7–3.2) | 115 / 127 | 3.64 | 1.23 | 0 |
| shoulder-abduction swaps slow 60fps | 8 | 92.3 (81.8–97.0) | 100.0 (92.6–100.0) | 4 | 0 | 100.0 | 100.0 | 0.0 | 1.4 / 7.2 | 1.9 (1.3–2.9) | 115 / 120 | 2.46 | 0.72 | 0 |
| shoulder-abduction swaps normal 15fps | 8 | 85.7 (75.7–92.1) | 100.0 (94.0–100.0) | 10 | 0 | 100.0 | 81.0 | 15.0 | 2.2 / 27.5 | -3.0 (-4.6–-1.5) | 105 / 123 | 3.50 | 1.21 | 0 |
| shoulder-abduction swaps normal 24fps | 8 | 98.3 (91.0–99.7) | 98.3 (91.0–99.7) | 1 | 1 | 100.0 | 97.1 | 1.7 | 1.9 / 7.1 | 1.2 (0.3–2.1) | 108 / 118 | 2.75 | 0.96 | 0 |
| shoulder-abduction swaps normal 30fps | 8 | 100.0 (93.1–100.0) | 98.1 (90.1–99.7) | 0 | 1 | 100.0 | 100.0 | 0.0 | 1.5 / 6.3 | 1.6 (0.8–2.6) | 108 / 118 | 2.78 | 0.92 | 0 |
| shoulder-abduction swaps normal 60fps | 8 | 100.0 (93.4–100.0) | 100.0 (93.4–100.0) | 0 | 0 | 100.0 | 100.0 | 0.0 | 1.6 / 5.2 | 1.3 (0.7–1.9) | 108 / 113 | 2.37 | 0.62 | 0 |
| shoulder-abduction swaps fast 15fps | 8 | 97.9 (89.1–99.6) | 88.7 (77.4–94.7) | 1 | 6 | 100.0 | 92.1 | 6.4 | 1.6 / 15.2 | -2.4 (-4.2–-0.5) | 100 / 108 | 3.46 | 1.29 | 0 |
| shoulder-abduction swaps fast 24fps | 8 | 100.0 (93.0–100.0) | 92.7 (82.7–97.1) | 0 | 4 | 100.0 | 100.0 | 0.0 | 1.1 / 4.5 | 0.1 (-0.9–1.0) | 100 / 105 | 3.00 | 1.13 | 0 |
| shoulder-abduction swaps fast 30fps | 8 | 100.0 (92.9–100.0) | 96.2 (87.0–98.9) | 0 | 2 | 100.0 | 97.4 | 0.0 | 1.9 / 4.4 | 0.0 (-0.5–0.5) | 98 / 108 | 3.23 | 0.95 | 0 |
| shoulder-abduction swaps fast 60fps | 8 | 100.0 (93.0–100.0) | 98.1 (89.9–99.7) | 0 | 1 | 100.0 | 100.0 | 0.0 | 1.0 / 3.8 | 0.2 (-0.3–0.6) | 100 / 103 | 2.29 | 0.62 | 0 |
