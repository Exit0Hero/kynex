# Synthetic benchmark: d4-legs-alternating-off

- Evidence: **SYNTHETIC** (generator labels; not real-world accuracy)
- Commit: `36e2e080+dirty` · engine: experimental · pipeline: engine=experimental filter=experimental-refined
- Device: win32-x64 · browser/runtime: node v22.24.0 · model: none (synthetic landmarks) · backend: none (synthetic) · resolution: n/a
- Switches: `{"measurementSmoothing":true,"repPeakRefinement":true,"limbSwapGuard":false,"limbSwapRestore":false,"wholeRep":false,"sides":"alternating"}`
- Dataset: synthetic seeds 101-108 · created 2026-12-30T08:43:03.990Z

| rows | seq | precision % (95% CI) | recall % (95% CI) | FP | missed | partial ok % | full ok % | side err % | peak abs err med / p95 | peak bias (95% CI) | lag med / p95 ms | still metric SD | still landmark % BH | interruptions |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ALL | 96 | 93.4 (91.2–95.1) | 93.4 (91.2–95.1) | 43 | 43 | 99.4 | 95.7 | 2.3 | 3.0 / 8.5 | 2.2 (1.8–2.5) | 100 / 120 | 1.83 | 0.93 | 0 |
| marching leg-swaps slow 15fps | 8 | 83.3 (73.1–90.2) | 100.0 (94.0–100.0) | 12 | 0 | 100.0 | 92.9 | 3.3 | 2.8 / 10.1 | 2.3 (1.8–2.8) | 105 / 123 | 2.25 | 1.31 | 0 |
| marching leg-swaps slow 24fps | 8 | 92.2 (83.0–96.6) | 100.0 (93.9–100.0) | 5 | 0 | 96.0 | 100.0 | 0.0 | 4.6 / 9.4 | 4.6 (3.8–5.3) | 105 / 118 | 2.19 | 1.25 | 0 |
| marching leg-swaps slow 30fps | 8 | 79.7 (68.3–87.7) | 96.2 (87.2–99.0) | 13 | 2 | 100.0 | 97.2 | 0.0 | 4.1 / 8.5 | 3.3 (2.7–4.2) | 110 / 131 | 2.13 | 1.01 | 0 |
| marching leg-swaps slow 60fps | 8 | 91.5 (81.6–96.3) | 100.0 (93.4–100.0) | 5 | 0 | 100.0 | 100.0 | 0.0 | 2.6 / 7.3 | 2.9 (2.2–3.7) | 105 / 123 | 1.73 | 0.67 | 0 |
| marching leg-swaps normal 15fps | 8 | 96.2 (87.0–98.9) | 94.3 (84.6–98.1) | 2 | 3 | 100.0 | 94.7 | 12.0 | 2.7 / 6.3 | 1.1 (0.3–2.0) | 100 / 108 | 1.87 | 1.08 | 0 |
| marching leg-swaps normal 24fps | 8 | 91.2 (81.1–96.2) | 94.5 (85.1–98.1) | 5 | 3 | 100.0 | 95.5 | 5.8 | 2.9 / 9.7 | 2.1 (-0.3–3.3) | 103 / 113 | 1.79 | 0.94 | 0 |
| marching leg-swaps normal 30fps | 8 | 98.0 (89.7–99.7) | 96.2 (87.0–98.9) | 1 | 2 | 100.0 | 100.0 | 0.0 | 2.9 / 7.7 | 2.5 (1.4–3.9) | 110 / 118 | 1.81 | 0.90 | 0 |
| marching leg-swaps normal 60fps | 8 | 100.0 (92.7–100.0) | 94.2 (84.4–98.0) | 0 | 3 | 100.0 | 100.0 | 0.0 | 2.5 / 6.4 | 2.4 (1.6–3.2) | 98 / 110 | 1.47 | 0.56 | 0 |
| marching leg-swaps fast 15fps | 8 | 100.0 (91.8–100.0) | 82.7 (70.3–90.6) | 0 | 9 | 100.0 | 77.8 | 2.3 | 3.6 / 12.0 | -1.4 (-2.6–-0.4) | 90 / 98 | 1.75 | 0.86 | 0 |
| marching leg-swaps fast 24fps | 8 | 100.0 (92.1–100.0) | 80.4 (68.2–88.7) | 0 | 11 | 100.0 | 100.0 | 4.4 | 2.9 / 7.6 | 1.9 (0.9–2.7) | 83 / 98 | 1.95 | 1.14 | 0 |
| marching leg-swaps fast 30fps | 8 | 100.0 (92.7–100.0) | 89.1 (78.2–94.9) | 0 | 6 | 100.0 | 94.6 | 0.0 | 2.8 / 7.4 | 1.7 (1.3–2.3) | 90 / 93 | 1.46 | 0.79 | 0 |
| marching leg-swaps fast 60fps | 8 | 100.0 (92.1–100.0) | 91.8 (80.8–96.8) | 0 | 4 | 100.0 | 96.8 | 0.0 | 2.6 / 7.7 | 2.2 (1.4–2.8) | 93 / 95 | 1.59 | 0.69 | 0 |
