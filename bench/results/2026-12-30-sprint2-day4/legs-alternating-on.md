# Synthetic benchmark: d4-legs-alternating-on

- Evidence: **SYNTHETIC** (generator labels; not real-world accuracy)
- Commit: `36e2e080+dirty` · engine: experimental · pipeline: engine=experimental filter=experimental-refined
- Device: win32-x64 · browser/runtime: node v22.24.0 · model: none (synthetic landmarks) · backend: none (synthetic) · resolution: n/a
- Switches: `{"measurementSmoothing":true,"repPeakRefinement":true,"limbSwapGuard":false,"limbSwapRestore":true,"wholeRep":false,"sides":"alternating"}`
- Dataset: synthetic seeds 101-108 · created 2026-12-30T08:43:14.026Z

| rows | seq | precision % (95% CI) | recall % (95% CI) | FP | missed | partial ok % | full ok % | side err % | peak abs err med / p95 | peak bias (95% CI) | lag med / p95 ms | still metric SD | still landmark % BH | interruptions |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ALL | 96 | 100.0 (99.4–100.0) | 97.2 (95.7–98.2) | 0 | 18 | 99.4 | 96.0 | 2.5 | 2.7 / 7.5 | 2.0 (1.6–2.3) | 105 / 120 | 1.04 | 0.37 | 0 |
| marching leg-swaps slow 15fps | 8 | 100.0 (94.0–100.0) | 100.0 (94.0–100.0) | 0 | 0 | 100.0 | 97.6 | 0.0 | 2.7 / 7.5 | 2.5 (2.1–3.0) | 115 / 120 | 1.48 | 0.48 | 0 |
| marching leg-swaps slow 24fps | 8 | 100.0 (93.9–100.0) | 100.0 (93.9–100.0) | 0 | 0 | 100.0 | 97.1 | 27.1 | 3.4 / 8.4 | 3.0 (1.4–4.3) | 115 / 133 | 1.17 | 0.44 | 0 |
| marching leg-swaps slow 30fps | 8 | 100.0 (93.2–100.0) | 100.0 (93.2–100.0) | 0 | 0 | 100.0 | 100.0 | 0.0 | 3.4 / 7.9 | 3.6 (3.2–4.2) | 115 / 123 | 1.15 | 0.41 | 0 |
| marching leg-swaps slow 60fps | 8 | 100.0 (93.4–100.0) | 100.0 (93.4–100.0) | 0 | 0 | 100.0 | 100.0 | 0.0 | 2.6 / 6.8 | 2.9 (2.6–3.4) | 108 / 115 | 0.93 | 0.32 | 0 |
| marching leg-swaps normal 15fps | 8 | 100.0 (93.1–100.0) | 98.1 (90.1–99.7) | 0 | 1 | 100.0 | 94.7 | 0.0 | 2.8 / 6.0 | 0.8 (0.1–1.5) | 105 / 110 | 1.13 | 0.41 | 0 |
| marching leg-swaps normal 24fps | 8 | 100.0 (93.4–100.0) | 98.2 (90.4–99.7) | 0 | 1 | 90.0 | 97.7 | 0.0 | 2.0 / 7.8 | 2.6 (2.0–3.2) | 105 / 110 | 1.05 | 0.38 | 0 |
| marching leg-swaps normal 30fps | 8 | 100.0 (93.1–100.0) | 100.0 (93.1–100.0) | 0 | 0 | 100.0 | 100.0 | 0.0 | 2.5 / 6.8 | 2.2 (1.1–3.7) | 108 / 113 | 0.99 | 0.36 | 0 |
| marching leg-swaps normal 60fps | 8 | 100.0 (93.0–100.0) | 98.1 (89.9–99.7) | 0 | 1 | 100.0 | 100.0 | 0.0 | 2.0 / 6.3 | 2.1 (1.4–3.0) | 105 / 108 | 0.83 | 0.29 | 0 |
| marching leg-swaps fast 15fps | 8 | 100.0 (92.1–100.0) | 86.5 (74.7–93.3) | 0 | 7 | 100.0 | 76.3 | 0.0 | 3.5 / 9.5 | -1.6 (-2.6–-0.7) | 93 / 95 | 1.10 | 0.41 | 0 |
| marching leg-swaps fast 24fps | 8 | 100.0 (93.1–100.0) | 92.9 (83.0–97.2) | 0 | 4 | 100.0 | 97.4 | 0.0 | 2.7 / 5.3 | 1.5 (1.3–1.8) | 95 / 103 | 0.94 | 0.36 | 0 |
| marching leg-swaps fast 30fps | 8 | 100.0 (93.2–100.0) | 96.4 (87.7–99.0) | 0 | 2 | 100.0 | 94.7 | 0.0 | 2.8 / 7.2 | 1.6 (1.2–2.0) | 90 / 95 | 0.89 | 0.35 | 0 |
| marching leg-swaps fast 60fps | 8 | 100.0 (92.4–100.0) | 95.9 (86.3–98.9) | 0 | 2 | 100.0 | 96.8 | 0.0 | 2.4 / 7.7 | 2.0 (1.1–2.6) | 95 / 95 | 0.78 | 0.28 | 0 |
