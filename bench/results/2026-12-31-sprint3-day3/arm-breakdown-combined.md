# Arm raise error breakdown, set "combined", seeds 501-540 (SIMULATED)

labelled counted reps per variant: 3254

| Variant | reps matched | median deg | p95 deg | MSE deg^2 | excess over clean | share |
|---|---|---|---|---|---|---|
| clean | 3200 | 0.03 | 0.49 | 0.06 |  |  |
| depth | 3204 | 0.46 | 2.00 | 1.01 | 0.96 | 1.7 % |
| shoulder-centre drift | 3204 | 1.77 | 5.03 | 6.62 | 6.56 | 11.3 % |
| hidden joints | 3200 | 0.08 | 17.72 | 45.35 | 45.29 | 78.3 % |
| other | 3195 | 1.38 | 4.40 | 5.11 | 5.05 | 8.7 % |
| all | 3192 | 3.11 | 17.07 | 51.03 | 50.97 |  |

sum of component excesses 57.86; excess with all on 50.97; difference 13.5 % of the all-on excess (S3-4a: within 10 %)

by frame rate (median / p95 deg, n):
- all 15fps: 3.31 / 16.48 (1600)
- all 30fps: 2.90 / 17.25 (1592)
- clean 15fps: 0.07 / 0.68 (1606)
- clean 30fps: 0.02 / 0.15 (1594)
- depth 15fps: 0.52 / 2.13 (1610)
- depth 30fps: 0.41 / 1.75 (1594)
- hidden joints 15fps: 0.15 / 17.52 (1606)
- hidden joints 30fps: 0.04 / 17.86 (1594)
- other 15fps: 1.46 / 4.87 (1600)
- other 30fps: 1.29 / 4.00 (1595)
- shoulder-centre drift 15fps: 1.83 / 5.15 (1609)
- shoulder-centre drift 30fps: 1.69 / 4.81 (1595)
