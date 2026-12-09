# Measurement-side continuity (SYNTHETIC)

- Evidence: **SYNTHETIC** (generator labels; not real-world accuracy)
- Commit: `fb57ff7+dirty` · engine: experimental · pipeline: experimental tracker, sit-to-stand
- Device: linux-x64 · browser/runtime: node v22.23.5 · model: none (synthetic landmarks) · backend: none (synthetic) · resolution: n/a
- Switches: `{}`
- Dataset: synthetic diagonal view, see sim.ts · created 2026-12-09T13:55:40.923Z

| rows | seq | precision % (95% CI) | recall % (95% CI) | FP | missed | partial ok % | full ok % | side err % | peak abs err med / p95 | peak bias (95% CI) | lag med / p95 ms | still metric SD | still landmark % BH | interruptions |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| side continuity OFF (near side per frame) | 48 | 100.0 (98.8–100.0) | 100.0 (98.8–100.0) | 0 | 0 | 88.5 | 100.0 | – | 1.9 / 9.1 | 0.8 (0.1–1.5) | – / – | 1.23 | 1.55 | 0 |
| side continuity ON | 48 | 100.0 (98.8–100.0) | 100.0 (98.8–100.0) | 0 | 0 | 99.0 | 100.0 | – | 1.7 / 5.6 | -0.9 (-1.4–-0.4) | – / – | 1.23 | 1.55 | 0 |

- Without continuity the near-side rule changed the measured leg 12170 times over 327 counted reps.
