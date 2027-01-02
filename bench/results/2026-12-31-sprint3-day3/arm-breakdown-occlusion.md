# Arm raise error breakdown, set "occlusion", seeds 501-540 (SIMULATED)

labelled counted reps per variant: 3254

| Variant | reps matched | median deg | p95 deg | MSE deg^2 | excess over clean | share |
|---|---|---|---|---|---|---|
| clean | 3200 | 0.03 | 0.49 | 0.06 |  |  |
| depth | 3200 | 0.31 | 1.45 | 0.45 | 0.39 | 0.8 % |
| shoulder-centre drift | 3213 | 1.37 | 4.00 | 4.23 | 4.17 | 8.0 % |
| hidden joints | 3200 | 0.09 | 17.62 | 45.35 | 45.29 | 87.1 % |
| other | 3209 | 1.00 | 2.88 | 2.21 | 2.15 | 4.1 % |
| all | 3210 | 2.35 | 16.87 | 48.20 | 48.15 |  |

sum of component excesses 52.00; excess with all on 48.15; difference 8.0 % of the all-on excess (S3-4a: within 10 %)

by frame rate (median / p95 deg, n):
- all 15fps: 2.48 / 16.08 (1613)
- all 30fps: 2.21 / 17.78 (1597)
- clean 15fps: 0.07 / 0.68 (1606)
- clean 30fps: 0.02 / 0.15 (1594)
- depth 15fps: 0.37 / 1.64 (1606)
- depth 30fps: 0.27 / 1.17 (1594)
- hidden joints 15fps: 0.15 / 17.37 (1606)
- hidden joints 30fps: 0.04 / 17.79 (1594)
- other 15fps: 1.04 / 3.01 (1610)
- other 30fps: 0.94 / 2.79 (1599)
- shoulder-centre drift 15fps: 1.43 / 4.11 (1614)
- shoulder-centre drift 30fps: 1.29 / 3.78 (1599)
