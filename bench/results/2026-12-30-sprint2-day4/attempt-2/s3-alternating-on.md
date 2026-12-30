# Synthetic benchmark: a2-s3-alternating-on

- Evidence: **SYNTHETIC** (generator labels; not real-world accuracy)
- Commit: `cab02ca2+dirty` · engine: experimental · pipeline: engine=experimental filter=experimental-refined
- Device: win32-x64 · browser/runtime: node v22.24.0 · model: none (synthetic landmarks) · backend: none (synthetic) · resolution: n/a
- Switches: `{"measurementSmoothing":true,"repPeakRefinement":true,"limbSwapGuard":false,"limbSwapRestore":true,"wholeRep":false,"sides":"alternating"}`
- Dataset: synthetic seeds 101-108 · created 2026-12-30T08:46:02.046Z

| rows | seq | precision % (95% CI) | recall % (95% CI) | FP | missed | partial ok % | full ok % | side err % | peak abs err med / p95 | peak bias (95% CI) | lag med / p95 ms | still metric SD | still landmark % BH | interruptions |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ALL | 96 | 100.0 (99.4–100.0) | 99.1 (98.0–99.6) | 0 | 6 | 100.0 | 99.8 | 0.0 | 1.4 / 4.3 | 0.6 (0.4–0.8) | 110 / 120 | 1.14 | 1.01 | 8 |
| shoulder-abduction swaps slow 15fps | 8 | 100.0 (93.6–100.0) | 100.0 (93.6–100.0) | 0 | 0 | 100.0 | 100.0 | 0.0 | 1.6 / 3.7 | 0.7 (0.0–1.5) | 120 / 123 | 1.47 | 1.29 | 6 |
| shoulder-abduction swaps slow 24fps | 8 | 100.0 (93.6–100.0) | 100.0 (93.6–100.0) | 0 | 0 | 100.0 | 100.0 | 0.0 | 1.8 / 4.6 | 1.6 (1.1–2.0) | 120 / 120 | 1.40 | 1.13 | 0 |
| shoulder-abduction swaps slow 30fps | 8 | 100.0 (92.9–100.0) | 100.0 (92.9–100.0) | 0 | 0 | 100.0 | 100.0 | 0.0 | 1.8 / 4.6 | 1.6 (1.2–1.9) | 120 / 120 | 1.21 | 1.08 | 0 |
| shoulder-abduction swaps slow 60fps | 8 | 100.0 (92.6–100.0) | 100.0 (92.6–100.0) | 0 | 0 | 100.0 | 100.0 | 0.0 | 1.0 / 3.2 | 1.2 (0.9–1.7) | 115 / 118 | 0.97 | 0.85 | 0 |
| shoulder-abduction swaps normal 15fps | 8 | 100.0 (94.0–100.0) | 100.0 (94.0–100.0) | 0 | 0 | 100.0 | 100.0 | 0.0 | 2.0 / 4.4 | 0.4 (-0.1–0.9) | 110 / 118 | 1.16 | 1.24 | 2 |
| shoulder-abduction swaps normal 24fps | 8 | 100.0 (93.9–100.0) | 100.0 (93.9–100.0) | 0 | 0 | 100.0 | 100.0 | 0.0 | 1.7 / 4.4 | 1.1 (0.5–1.6) | 115 / 115 | 1.17 | 0.99 | 0 |
| shoulder-abduction swaps normal 30fps | 8 | 100.0 (93.2–100.0) | 100.0 (93.2–100.0) | 0 | 0 | 100.0 | 100.0 | 0.0 | 1.3 / 4.3 | 1.0 (0.6–1.5) | 115 / 115 | 1.11 | 0.85 | 0 |
| shoulder-abduction swaps normal 60fps | 8 | 100.0 (93.4–100.0) | 100.0 (93.4–100.0) | 0 | 0 | 100.0 | 100.0 | 0.0 | 1.4 / 3.4 | 0.7 (0.3–1.0) | 110 / 110 | 0.98 | 0.75 | 0 |
| shoulder-abduction swaps fast 15fps | 8 | 100.0 (92.7–100.0) | 92.5 (82.1–97.0) | 0 | 4 | 100.0 | 100.0 | 0.0 | 1.4 / 5.3 | -0.6 (-1.0–-0.2) | 100 / 103 | 1.21 | 1.07 | 0 |
| shoulder-abduction swaps fast 24fps | 8 | 100.0 (93.2–100.0) | 96.4 (87.7–99.0) | 0 | 2 | 100.0 | 100.0 | 0.0 | 1.1 / 4.1 | -0.1 (-1.0–0.4) | 100 / 105 | 1.08 | 0.87 | 0 |
| shoulder-abduction swaps fast 30fps | 8 | 100.0 (93.1–100.0) | 100.0 (93.1–100.0) | 0 | 0 | 100.0 | 97.4 | 0.0 | 1.6 / 4.2 | -0.2 (-0.5–0.2) | 105 / 105 | 1.04 | 1.09 | 0 |
| shoulder-abduction swaps fast 60fps | 8 | 100.0 (93.1–100.0) | 100.0 (93.1–100.0) | 0 | 0 | 100.0 | 100.0 | 0.0 | 1.0 / 3.7 | -0.0 (-0.4–0.4) | 100 / 100 | 0.86 | 0.92 | 0 |
