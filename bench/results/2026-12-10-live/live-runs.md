# Live camera-loop runs (headless Chrome 158, fake camera playing development video, 30 s each)

| Video | Condition | fps | Primary infer med/p95 ms | Capture-to-render med/p95 ms | Frames with jump flags | Secondary inferences | Secondary infer med/p95 ms | Confirms | Vetoes | Triggers | Suspended | Peak Chrome RSS MB |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| pose1 | base | 17.9 | 54 / 62 | 73 / 88 | 0.0% | 0 | – | 0 | 0 | – | – | 1601 |
| pose1 | jumpV1 | 17.3 | 56 / 66 | 75 / 91 | 25.3% | 0 | – | 0 | 0 | – | – | 1574 |
| pose1 | jumpAdaptive | 17.6 | 55 / 62 | 74 / 89 | 64.2% | 0 | – | 0 | 0 | – | – | 1601 |
| pose1 | verifyV1 | 16.7 | 57 / 70 | 76 / 94 | 36.7% | 15 | 93 / 167 | 17 | 0 | low-confidence 2, anatomy 14 | – | 1675 |
| pose1 | verify | 17.6 | 55 / 64 | 73 / 91 | 52.7% | 30 | 88 / 150 | 51 | 1 | low-confidence 2, anatomy 29 | – | 1678 |
| pose1 | verifyAudit | 17.2 | 56 / 69 | 74 / 93 | 57.5% | 20 | 91 / 108 | 36 | 0 | low-confidence 1, anatomy 19, audit 1 | – | 1671 |
| pose1 | verifyStress | 17.5 | 55 / 65 | 74 / 91 | 69.8% | 22 | 91 / 143 | 35 | 2 | anatomy 20, audit 3 | – | 1670 |
| pose1 | thunderStress | 17.0 | 57 / 67 | 75 / 92 | 67.5% | 0 | – | 0 | 0 | anatomy 1 | frame gap p95 102 ms | 1721 |
| squats | base | 16.9 | 57 / 72 | 76 / 94 | 0.0% | 0 | – | 0 | 0 | – | – | 1541 |
| squats | jumpV1 | 16.8 | 57 / 70 | 76 / 94 | 21.8% | 0 | – | 0 | 0 | – | – | 1546 |
| squats | jumpAdaptive | 16.8 | 57 / 70 | 76 / 97 | 68.7% | 0 | – | 0 | 0 | – | – | 1543 |
| squats | verifyV1 | 17.8 | 54 / 67 | 72 / 89 | 27.1% | 11 | 83 / 158 | 21 | 0 | anatomy 12 | – | 1639 |
| squats | verify | 17.5 | 55 / 64 | 74 / 89 | 69.3% | 20 | 92 / 161 | 37 | 0 | anatomy 21 | – | 1633 |
| squats | verifyAudit | 17.1 | 56 / 70 | 75 / 93 | 69.3% | 0 | – | 0 | 0 | anatomy 1 | frame gap p95 101 ms | 1611 |
| squats | verifyStress | 18.1 | 53 / 63 | 72 / 88 | 65.7% | 22 | 84 / 135 | 40 | 0 | anatomy 18, audit 5 | – | 1636 |
| squats | thunderStress | 16.9 | 56 / 73 | 75 / 96 | 69.3% | 21 | 187 / 259 | 4 | 0 | anatomy 19, audit 4 | – | 1712 |
| pose1 | verifyStress, model files REMOVED | 17.3 | 55 / 68 | 75 / 94 | – | 0 | – | 0 | 0 | load failed: 1 | – | 1536 |
