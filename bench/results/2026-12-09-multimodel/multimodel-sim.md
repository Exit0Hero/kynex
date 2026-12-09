# Adaptive secondary verification (SYNTHETIC simulation)

- Evidence: **SYNTHETIC** (generator labels; not real-world accuracy)
- Commit: `054867d+dirty` · engine: experimental · pipeline: B: integrity; D: + adaptive secondary veto; Da: + audit
- Device: linux-x64 · browser/runtime: node v22.23.5 · model: none (synthetic landmarks) · backend: none (synthetic) · resolution: n/a
- Switches: `{}`
- Dataset: synthetic, confident primary errors + simulated secondary (see sim.ts) · created 2026-12-09T13:52:10.847Z

Assumptions: see bench/multimodel/sim.ts header. The secondary model is simulated, not run.

| rows | seq | precision % (95% CI) | recall % (95% CI) | FP | missed | partial ok % | full ok % | side err % | peak abs err med / p95 | peak bias (95% CI) | lag med / p95 ms | still metric SD | still landmark % BH | interruptions |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| B | 96 | 100.0 (99.4–100.0) | 95.1 (93.1–96.5) | 0 | 32 | 100.0 | 90.4 | 0.0 | 2.9 / 10.5 | -1.8 (-2.5–-0.8) | 115 / 130 | 1.34 | 0.48 | 1 |
| D | 96 | 100.0 (99.4–100.0) | 95.1 (93.1–96.5) | 0 | 32 | 100.0 | 90.4 | 0.0 | 2.9 / 10.5 | -1.8 (-2.5–-0.8) | 115 / 130 | 1.34 | 0.48 | 1 |
| Da | 96 | 100.0 (99.4–100.0) | 95.1 (93.1–96.5) | 0 | 32 | 100.0 | 90.4 | 0.0 | 2.9 / 10.5 | -1.8 (-2.5–-0.8) | 115 / 130 | 1.35 | 0.48 | 1 |
| G | 96 | 99.8 (99.1–100.0) | 92.3 (90.0–94.1) | 1 | 50 | 100.0 | 90.6 | 0.0 | 2.9 / 10.6 | -2.0 (-2.6–-0.8) | 115 / 130 | 1.16 | 0.51 | 155 |
| GD | 96 | 99.8 (99.1–100.0) | 92.3 (90.0–94.1) | 1 | 50 | 100.0 | 90.6 | 0.0 | 2.9 / 10.6 | -2.0 (-2.6–-0.8) | 115 / 130 | 1.15 | 0.51 | 155 |

| Condition | Error frames still visible to the tracker | Frames with the metric available | Secondary inferences per minute |
|---|---|---|---|
| B | 100.0% (2443/2443) | 100.0% | 0.0 |
| D | 100.0% (2443/2443) | 100.0% | 0.0 |
| Da | 99.8% (2438/2443) | 99.9% | 6.8 |
| G | 12.5% (306/2443) | 95.1% | 0.0 |
| GD | 12.5% (306/2443) | 95.1% | 7.2 |
