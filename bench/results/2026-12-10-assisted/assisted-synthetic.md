# P5.1 synthetic injected errors with live verification replayed (SYNTHETIC)

| rows | seq | precision % (95% CI) | recall % (95% CI) | FP | missed | partial ok % | full ok % | side err % | peak abs err med / p95 | peak bias (95% CI) | lag med / p95 ms | still metric SD | still landmark % BH | interruptions |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| D time-aware guard + bridging | 96 | 99.7 (98.8–99.9) | 93.2 (91.0–94.9) | 2 | 44 | 100.0 | 90.9 | 0.0 | 2.9 / 10.6 | -1.9 (-2.6–-0.7) | 115 / 130 | 1.15 | 0.51 | 13 |
| D + live verification | 96 | 99.7 (98.8–99.9) | 94.0 (91.9–95.6) | 2 | 39 | 100.0 | 91.0 | 0.0 | 2.9 / 10.6 | -1.8 (-2.5–-0.7) | 115 / 130 | 1.15 | 0.51 | 5 |
| E secondary-assisted + verification | 96 | 99.8 (99.1–100.0) | 94.2 (92.1–95.7) | 1 | 38 | 100.0 | 91.0 | 0.0 | 2.9 / 10.6 | -1.8 (-2.5–-0.7) | 115 / 130 | 1.15 | 0.51 | 3 |
| D time-aware guard + bridging (no errors) | 96 | 100.0 (99.4–100.0) | 94.9 (93.0–96.4) | 0 | 33 | 100.0 | 91.7 | 0.0 | 2.8 / 10.6 | -1.8 (-2.5–-0.6) | 115 / 130 | 1.16 | 0.41 | 0 |
| D + live verification (no errors) | 96 | 100.0 (99.4–100.0) | 94.9 (93.0–96.4) | 0 | 33 | 100.0 | 91.7 | 0.0 | 2.8 / 10.6 | -1.8 (-2.5–-0.6) | 115 / 130 | 1.16 | 0.41 | 0 |
| E secondary-assisted + verification (no errors) | 96 | 100.0 (99.4–100.0) | 94.9 (93.0–96.4) | 0 | 33 | 100.0 | 91.7 | 0.0 | 2.8 / 10.6 | -1.8 (-2.5–-0.6) | 115 / 130 | 1.16 | 0.41 | 0 |

| Condition | Error frames accepted | Metric available |
|---|---|---|
| D time-aware guard + bridging | 11.2% (274/2443) | 95.8% |
| D + live verification | 10.8% (265/2443) | 96.0% |
| E secondary-assisted + verification | 3.7% (90/2443) | 96.0% |
| D time-aware guard + bridging (no errors) | – | 100.0% |
| D + live verification (no errors) | – | 100.0% |
| E secondary-assisted + verification (no errors) | – | 100.0% |
