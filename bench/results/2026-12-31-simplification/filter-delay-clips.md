# Readout lag on real recordings (45 clips whose main angle moves 20 deg or more; delay is what the filter adds, not camera or model time)

| Angle | Exercise | Clips | Delay, middle ms | Trails while moving, middle / 95th / worst deg | Frame-to-frame change while still, middle deg |
|---|---|---|---|---|---|
| measurement filter (live today) | all | 45 | 100 | 7.8 / 22.0 / 177.0 | 0.08 |
| measurement filter (live today) | elbow-flexion | 2 | 5 | 1.6 / 6.9 / 20.6 | 2.48 |
| measurement filter (live today) | glute-bridge | 5 | 110 | 5.9 / 12.9 / 25.4 | 0.11 |
| measurement filter (live today) | forward-lunge | 13 | 95 | 8.3 / 21.9 / 54.4 | 0.36 |
| measurement filter (live today) | neck-side-bend | 3 | 115 | 4.5 / 51.3 / 71.9 | 0.00 |
| measurement filter (live today) | neck-rotation | 3 | 100 | 4.6 / 167.4 / 177.0 | 0.00 |
| measurement filter (live today) | shoulder-abduction | 3 | 100 | 6.7 / 10.3 / 11.8 | 0.12 |
| measurement filter (live today) | shoulder-flexion | 5 | 105 | 8.5 / 22.2 / 36.8 | 0.10 |
| measurement filter (live today) | squat | 11 | 110 | 8.0 / 22.6 / 32.1 | 0.13 |
| light filter (candidate, beta 12) | all | 45 | 20 | 2.0 / 5.4 / 157.2 | 0.08 |
| no second filter | all | 45 | 0 | 0.0 / 0.0 / 0.0 | 0.16 |

Fastest-moving joint in the picture, middle delay: measurement filter 105 ms, drawing filter 5 ms.
