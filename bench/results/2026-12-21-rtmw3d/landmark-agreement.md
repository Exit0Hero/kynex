# RTMW3D vs MediaPipe Pose: landmark agreement on identical frames

Neither model is ground truth; differences are disagreement, not error. Distances in % of torso length (MediaPipe's).

| clip | frames | RTMW3D person % | MediaPipe person % | joint distance median / p90 | knee angle diff L / R (deg) | elbow angle diff L / R (deg) | jitter RTMW3D / MediaPipe | RTMW3D ms |
|---|---|---|---|---|---|---|---|---|
| dr-bicep-curls-7 | 105 | 100.0 | 99.0 | 45.3 / 245.9 | 88.3 / 80.7 | 50.8 / 18.6 | 5.52 / 3.89 | 13 |
| dr-glute-bridges-2 | 107 | 100.0 | 100.0 | 65.4 / 212.4 | 20.0 / 6.9 | 7.7 / 65.2 | 2.58 / 13.66 | 13 |
| dr-glute-bridges-6 | 100 | 100.0 | 98.0 | 6.6 / 17.2 | 2.3 / 1.4 | 10.1 / 7.5 | 2.59 / 0.63 | 13 |
| dr-lunges-2 | 294 | 100.0 | 100.0 | 4.6 / 11.9 | 2.8 / 4.0 | 7.9 / 11.0 | 2.36 / 1.92 | 13 |
| dr-lunges-7 | 182 | 100.0 | 26.9 | 99.6 / 189.3 | 28.9 / 37.1 | 74.4 / 83.5 | 1.11 / 6.16 | 13 |
| dr-lunges-8 | 298 | 100.0 | 56.4 | 5.7 / 139.3 | 5.8 / 6.5 | 3.6 / 21.6 | 2.04 / 2.34 | 13 |
| dr-neck-rotation-3 | 297 | 100.0 | 97.0 | 19.0 / 114.2 | 150.3 / 140.0 | 7.7 / 47.4 | 2.2 / 3.0 | 13 |
| dr-shoulder-abduction-1 | 263 | 97.3 | 94.3 | 2.4 / 4.0 | 2.1 / 0.6 | 0.9 / 2.5 | 1.05 / 0.25 | 13 |
| dr-shoulder-flexion-5 | 257 | 97.3 | 94.2 | 3.1 / 5.5 | 0.7 / 1.7 | 3.3 / 2.2 | 1.27 / 0.36 | 13 |
| dr-squat-1 | 156 | 100.0 | 95.5 | 306.7 / 349.9 | 41.0 / 29.9 | 18.9 / 36.6 | 1.22 / 0.39 | 13 |
| dr-squat-10 | 232 | 100.0 | 86.2 | 14.9 / 113.9 | 12.4 / 32.3 | 14.7 / 23.5 | 4.22 / 5.51 | 13 |
| dr-squat-4 | 246 | 100.0 | 96.7 | 4.9 / 236.7 | 5.1 / 2.5 | 8.5 / 9.2 | 1.27 / 0.84 | 13 |
| dr-squat-7 | 127 | 100.0 | 100.0 | 5.5 / 20.4 | 3.3 / 4.0 | 19.9 / 2.4 | 8.82 / 7.78 | 13 |
| dr-squat-8 | 203 | 100.0 | 100.0 | 4.1 / 134.6 | 2.7 / 1.9 | 8.4 / 3.1 | 3.74 / 3.31 | 13 |

