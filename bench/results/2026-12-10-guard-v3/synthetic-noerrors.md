# Adaptive secondary verification (SYNTHETIC simulation)

- Evidence: **SYNTHETIC** (generator labels; not real-world accuracy)
- Commit: `b8c4c40+dirty` · engine: experimental · pipeline: B: integrity; D: + adaptive secondary veto; Da: + audit
- Device: linux-x64 · browser/runtime: node v22.23.5 · model: none (synthetic landmarks) · backend: none (synthetic) · resolution: n/a
- Switches: `{}`
- Dataset: synthetic, confident primary errors + simulated secondary (see sim.ts) · created 2026-12-09T20:23:57.881Z

Assumptions: see bench/multimodel/sim.ts header. The secondary model is simulated, not run.

| rows | seq | precision % (95% CI) | recall % (95% CI) | FP | missed | partial ok % | full ok % | side err % | peak abs err med / p95 | peak bias (95% CI) | lag med / p95 ms | still metric SD | still landmark % BH | interruptions |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| B | 96 | 100.0 (99.4–100.0) | 94.9 (93.0–96.4) | 0 | 33 | 100.0 | 91.7 | 0.0 | 2.8 / 10.6 | -1.8 (-2.5–-0.6) | 115 / 130 | 1.16 | 0.41 | 0 |
| G | 96 | 100.0 (99.4–100.0) | 94.9 (93.0–96.4) | 0 | 33 | 100.0 | 91.7 | 0.0 | 2.8 / 10.6 | -1.8 (-2.5–-0.6) | 115 / 130 | 1.16 | 0.41 | 0 |
| G2T | 96 | 100.0 (99.4–100.0) | 94.9 (93.0–96.4) | 0 | 33 | 100.0 | 91.7 | 0.0 | 2.8 / 10.6 | -1.8 (-2.5–-0.6) | 115 / 130 | 1.16 | 0.41 | 0 |
| G3T | 96 | 100.0 (99.4–100.0) | 94.9 (93.0–96.4) | 0 | 33 | 100.0 | 91.7 | 0.0 | 2.8 / 10.6 | -1.8 (-2.5–-0.6) | 115 / 130 | 1.16 | 0.41 | 0 |

| Condition | Error frames still visible to the tracker | Frames with the metric available | Secondary inferences per minute |
|---|---|---|---|
| B | 0.0% (0/0) | 100.0% | 0.0 |
| G | 0.0% (0/0) | 100.0% | 0.0 |
| G2T | 0.0% (0/0) | 100.0% | 0.0 |
| G3T | 0.0% (0/0) | 100.0% | 0.0 |
