# Synthetic benchmark: d4-legs-left-off

- Evidence: **SYNTHETIC** (generator labels; not real-world accuracy)
- Commit: `36e2e080+dirty` · engine: experimental · pipeline: engine=experimental filter=experimental-refined
- Device: win32-x64 · browser/runtime: node v22.24.0 · model: none (synthetic landmarks) · backend: none (synthetic) · resolution: n/a
- Switches: `{"measurementSmoothing":true,"repPeakRefinement":true,"limbSwapGuard":false,"limbSwapRestore":false,"wholeRep":false,"sides":"left"}`
- Dataset: synthetic seeds 101-108 · created 2026-12-30T08:43:24.312Z

| rows | seq | precision % (95% CI) | recall % (95% CI) | FP | missed | partial ok % | full ok % | side err % | peak abs err med / p95 | peak bias (95% CI) | lag med / p95 ms | still metric SD | still landmark % BH | interruptions |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ALL | 96 | 93.5 (91.3–95.2) | 92.9 (90.7–94.7) | 42 | 46 | 99.4 | 96.0 | 2.6 | 2.8 / 8.3 | 2.1 (1.7–2.4) | 100 / 120 | 1.84 | 0.93 | 0 |
| marching leg-swaps slow 15fps | 8 | 83.3 (73.1–90.2) | 100.0 (94.0–100.0) | 12 | 0 | 100.0 | 88.1 | 6.7 | 3.3 / 8.7 | 1.4 (0.3–2.5) | 105 / 141 | 2.25 | 1.31 | 0 |
| marching leg-swaps slow 24fps | 8 | 92.2 (83.0–96.6) | 100.0 (93.9–100.0) | 5 | 0 | 100.0 | 100.0 | 0.0 | 4.3 / 9.4 | 4.2 (3.6–4.7) | 105 / 118 | 2.20 | 1.25 | 0 |
| marching leg-swaps slow 30fps | 8 | 79.7 (68.3–87.7) | 96.2 (87.2–99.0) | 13 | 2 | 100.0 | 100.0 | 0.0 | 3.8 / 7.8 | 2.9 (2.4–3.9) | 108 / 131 | 2.13 | 1.01 | 0 |
| marching leg-swaps slow 60fps | 8 | 90.0 (79.9–95.3) | 100.0 (93.4–100.0) | 6 | 0 | 100.0 | 100.0 | 0.0 | 2.6 / 7.7 | 3.1 (2.2–3.8) | 108 / 118 | 1.73 | 0.67 | 0 |
| marching leg-swaps normal 15fps | 8 | 96.2 (87.0–98.9) | 94.3 (84.6–98.1) | 2 | 3 | 100.0 | 94.7 | 12.0 | 2.1 / 7.6 | 1.0 (0.2–2.1) | 103 / 108 | 1.90 | 1.08 | 0 |
| marching leg-swaps normal 24fps | 8 | 94.7 (85.6–98.2) | 98.2 (90.4–99.7) | 3 | 1 | 100.0 | 97.7 | 7.4 | 2.6 / 6.7 | 2.3 (1.8–2.8) | 103 / 115 | 1.80 | 0.94 | 0 |
| marching leg-swaps normal 30fps | 8 | 98.0 (89.7–99.7) | 96.2 (87.0–98.9) | 1 | 2 | 100.0 | 100.0 | 0.0 | 2.9 / 7.2 | 2.5 (1.7–3.6) | 110 / 118 | 1.81 | 0.90 | 0 |
| marching leg-swaps normal 60fps | 8 | 100.0 (92.9–100.0) | 96.2 (87.0–98.9) | 0 | 2 | 100.0 | 100.0 | 0.0 | 2.5 / 6.2 | 1.9 (1.4–2.8) | 105 / 113 | 1.47 | 0.56 | 0 |
| marching leg-swaps fast 15fps | 8 | 100.0 (91.6–100.0) | 80.8 (68.1–89.2) | 0 | 10 | 100.0 | 82.9 | 2.4 | 2.9 / 9.3 | 0.0 (-1.7–1.5) | 88 / 98 | 1.76 | 0.86 | 0 |
| marching leg-swaps fast 24fps | 8 | 100.0 (91.6–100.0) | 75.0 (62.3–84.5) | 0 | 14 | 100.0 | 97.1 | 2.4 | 2.7 / 5.6 | 0.9 (-0.1–1.8) | 90 / 98 | 1.94 | 1.14 | 0 |
| marching leg-swaps fast 30fps | 8 | 100.0 (92.7–100.0) | 89.1 (78.2–94.9) | 0 | 6 | 91.7 | 97.3 | 0.0 | 2.3 / 8.6 | 2.0 (1.5–2.4) | 90 / 108 | 1.46 | 0.79 | 0 |
| marching leg-swaps fast 60fps | 8 | 100.0 (91.8–100.0) | 87.8 (75.8–94.3) | 0 | 6 | 100.0 | 93.5 | 0.0 | 2.9 / 5.6 | 2.0 (1.4–2.4) | 90 / 95 | 1.59 | 0.69 | 0 |
