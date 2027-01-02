# Readout lag on real recordings (11 clips whose main angle moves 20 deg or more; delay is what the filter adds, not camera or model time)

| Angle | Exercise | Clips | Delay, middle ms | Trails while moving, middle / 95th / worst deg | Frame-to-frame change while still, middle deg |
|---|---|---|---|---|---|
| measurement filter (live today) | all | 11 | 100 | 11.1 / 24.7 / 93.1 | 0.42 |
| measurement filter (live today) | forward-lunge | 3 | 105 | 9.6 / 23.4 / 93.1 | 0.53 |
| measurement filter (live today) | squat | 8 | 100 | 12.9 / 25.7 / 54.1 | 0.35 |
| light filter (candidate, beta 12) | all | 11 | 15 | 2.3 / 6.4 / 21.6 | 0.58 |
| no second filter | all | 11 | 0 | 0.0 / 0.0 / 0.0 | 1.38 |

Fastest-moving joint in the picture, middle delay: measurement filter 45 ms, drawing filter 5 ms.
