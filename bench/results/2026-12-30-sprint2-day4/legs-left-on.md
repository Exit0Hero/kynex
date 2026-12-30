# Synthetic benchmark: d4-legs-left-on

- Evidence: **SYNTHETIC** (generator labels; not real-world accuracy)
- Commit: `36e2e080+dirty` · engine: experimental · pipeline: engine=experimental filter=experimental-refined
- Device: win32-x64 · browser/runtime: node v22.24.0 · model: none (synthetic landmarks) · backend: none (synthetic) · resolution: n/a
- Switches: `{"measurementSmoothing":true,"repPeakRefinement":true,"limbSwapGuard":false,"limbSwapRestore":true,"wholeRep":false,"sides":"left"}`
- Dataset: synthetic seeds 101-108 · created 2026-12-30T08:43:34.371Z

| rows | seq | precision % (95% CI) | recall % (95% CI) | FP | missed | partial ok % | full ok % | side err % | peak abs err med / p95 | peak bias (95% CI) | lag med / p95 ms | still metric SD | still landmark % BH | interruptions |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ALL | 96 | 100.0 (99.4–100.0) | 96.9 (95.3–98.0) | 0 | 20 | 98.9 | 95.4 | 2.5 | 2.7 / 7.5 | 2.1 (1.7–2.3) | 105 / 120 | 1.04 | 0.37 | 0 |
| marching leg-swaps slow 15fps | 8 | 100.0 (94.0–100.0) | 100.0 (94.0–100.0) | 0 | 0 | 94.4 | 92.9 | 0.0 | 3.0 / 7.8 | 2.5 (2.0–3.1) | 115 / 125 | 1.48 | 0.48 | 0 |
| marching leg-swaps slow 24fps | 8 | 100.0 (93.9–100.0) | 100.0 (93.9–100.0) | 0 | 0 | 100.0 | 97.1 | 27.1 | 3.7 / 9.3 | 3.2 (1.9–4.5) | 115 / 130 | 1.17 | 0.44 | 0 |
| marching leg-swaps slow 30fps | 8 | 100.0 (93.2–100.0) | 100.0 (93.2–100.0) | 0 | 0 | 100.0 | 97.2 | 0.0 | 3.5 / 8.2 | 3.4 (3.1–3.7) | 115 / 125 | 1.15 | 0.41 | 0 |
| marching leg-swaps slow 60fps | 8 | 100.0 (93.4–100.0) | 100.0 (93.4–100.0) | 0 | 0 | 100.0 | 100.0 | 0.0 | 2.6 / 6.1 | 3.1 (2.6–3.5) | 110 / 110 | 0.93 | 0.32 | 0 |
| marching leg-swaps normal 15fps | 8 | 100.0 (93.2–100.0) | 100.0 (93.2–100.0) | 0 | 0 | 100.0 | 97.4 | 0.0 | 2.7 / 6.0 | 1.3 (0.2–2.6) | 105 / 113 | 1.14 | 0.41 | 0 |
| marching leg-swaps normal 24fps | 8 | 100.0 (93.5–100.0) | 100.0 (93.5–100.0) | 0 | 0 | 90.9 | 97.7 | 0.0 | 2.2 / 6.7 | 2.5 (2.2–3.0) | 108 / 110 | 1.06 | 0.38 | 0 |
| marching leg-swaps normal 30fps | 8 | 100.0 (93.1–100.0) | 100.0 (93.1–100.0) | 0 | 0 | 100.0 | 97.4 | 0.0 | 2.7 / 5.6 | 2.3 (1.7–3.1) | 110 / 113 | 1.00 | 0.36 | 0 |
| marching leg-swaps normal 60fps | 8 | 100.0 (93.0–100.0) | 98.1 (89.9–99.7) | 0 | 1 | 100.0 | 100.0 | 0.0 | 1.9 / 5.6 | 1.6 (1.1–2.4) | 105 / 108 | 0.84 | 0.29 | 0 |
| marching leg-swaps fast 15fps | 8 | 100.0 (92.3–100.0) | 88.5 (77.0–94.6) | 0 | 6 | 100.0 | 78.9 | 0.0 | 2.6 / 9.0 | -0.3 (-1.6–0.9) | 90 / 95 | 1.11 | 0.41 | 0 |
| marching leg-swaps fast 24fps | 8 | 100.0 (92.7–100.0) | 87.5 (76.4–93.8) | 0 | 7 | 100.0 | 94.9 | 0.0 | 2.6 / 5.2 | 0.8 (-0.1–1.4) | 98 / 100 | 0.93 | 0.36 | 0 |
| marching leg-swaps fast 30fps | 8 | 100.0 (93.2–100.0) | 96.4 (87.7–99.0) | 0 | 2 | 100.0 | 97.4 | 0.0 | 2.4 / 7.9 | 1.9 (1.3–2.3) | 90 / 102 | 0.93 | 0.35 | 0 |
| marching leg-swaps fast 60fps | 8 | 100.0 (92.1–100.0) | 91.8 (80.8–96.8) | 0 | 4 | 100.0 | 93.5 | 0.0 | 2.8 / 5.2 | 1.7 (1.1–2.2) | 95 / 95 | 0.79 | 0.28 | 0 |
