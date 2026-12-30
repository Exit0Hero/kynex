# Synthetic benchmark: day6-synthetic

- Evidence: **SYNTHETIC** (generator labels; not real-world accuracy)
- Commit: `701e0fc0+dirty` · engine: experimental · pipeline: engine=experimental filter=experimental-refined
- Device: win32-x64 · browser/runtime: node v22.24.0 · model: none (synthetic landmarks) · backend: none (synthetic) · resolution: n/a
- Switches: `{"measurementSmoothing":true,"repPeakRefinement":true,"limbSwapGuard":false,"limbSwapRestore":false,"wholeRep":false,"sides":"alternating"}`
- Dataset: synthetic seeds 101-110 · created 2026-12-30T10:23:12.297Z

| rows | seq | precision % (95% CI) | recall % (95% CI) | FP | missed | partial ok % | full ok % | side err % | peak abs err med / p95 | peak bias (95% CI) | lag med / p95 ms | still metric SD | still landmark % BH | interruptions |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ALL | 2160 | 100.0 (100.0–100.0) | 98.8 (98.6–99.0) | 0 | 173 | 100.0 | 98.8 | 0.0 | 1.7 / 7.5 | -0.6 (-0.7–-0.5) | 115 / 130 | 1.13 | 0.37 | 0 |
| squat clean slow 10fps | 10 | 100.0 (94.8–100.0) | 100.0 (94.8–100.0) | 0 | 0 | 100.0 | 100.0 | – | 0.0 / 0.1 | 0.0 (0.0–0.0) | 125 / 125 | 0.12 | 0.00 | 0 |
