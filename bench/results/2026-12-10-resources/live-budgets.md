# Live: primary only vs fixed vs relative secondary budgets (headless Chrome 158, sandbox CPU, 30 s each)

| Video | Condition | fps | Primary infer med/p95 ms | Capture-to-render med/p95 ms | Secondary inferences | Secondary med/p95 ms | Confirms | Vetoes | Last suspension reason | Device baseline (cost/gap ms) |
|---|---|---|---|---|---|---|---|---|---|---|
| pose1 | base | 16.9 | 58 / 69 | 76 / 94 | 0 | – | 0 | 0 | – | – |
| pose1 | verifyFixedP4 | 16.1 | 60 / 70 | 80 / 95 | 0 | – | 0 | 0 | primary cost p95 67 ms | – |
| pose1 | verifyRelativeP4 | 16.3 | 59 / 72 | 77 / 97 | 1 | 117 / 117 | 1 | 0 | primary cost p95 82 > 76 ms (baseline +25%) | 61 / 63 |
| pose1 | verifyRelativeAuditP4 | 16.8 | 57 / 68 | 76 / 94 | 10 | 94 / 147 | 16 | 0 | primary cost p95 85 > 78 ms (baseline +25%) | 62 / 66 |
| squats | base | 17.2 | 56 / 64 | 74 / 90 | 0 | – | 0 | 0 | – | – |
| squats | verifyFixedP4 | 17.0 | 57 / 67 | 75 / 92 | 0 | – | 0 | 0 | primary cost p95 58 ms | – |
| squats | verifyRelativeP4 | 18.3 | 52 / 69 | 71 / 89 | 19 | 86 / 142 | 33 | 0 | – | 67 / 68 |
| squats | verifyRelativeAuditP4 | 18.6 | 52 / 63 | 71 / 88 | 22 | 85 / 146 | 37 | 0 | primary cost p95 94 > 78 ms (baseline +25%) | 63 / 63 |

Worker kill test (fault crash-after:5, 60 s): 12 dispatches, 10 results, 2 timeouts, client restarts 2, overlapping requests refused 3, primary 15.4 fps.
