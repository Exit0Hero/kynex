# Joint-jump guards on unmodified real landmark streams (frames with any flag)

Streams: pose1 mp-full (120 frames), pose1 mp-lite (120 frames), pose1 movenet-lightning (120 frames), pose1 movenet-thunder (120 frames), squats mp-full (65 frames), squats mp-lite (65 frames), squats movenet-lightning (65 frames), squats movenet-thunder (65 frames). 3 seeds per randomised schedule; the 5 fps squat streams only 'native'.

| Schedule | B Phase 2 guard | C Phase 3 adaptive (v2) |
|---|---|---|
| native | 4.05% (90/2220) | 19.05% (423/2220) |
| 20 fps (2 of 3) | 6.88% (66/960) | 46.25% (444/960) |
| ~17 fps irregular (live-like) | 15.36% (118/768) | 56.12% (431/768) |
| 15 fps | 1.67% (12/720) | 52.92% (381/720) |
| 10 fps | 26.25% (126/480) | 61.88% (297/480) |
| random drops 30% | 14.86% (151/1016) | 41.63% (423/1016) |
| duplicate timestamps 10% | 2.49% (40/1604) | 11.22% (180/1604) |
| out-of-order 5% | 11.53% (166/1440) | 29.03% (418/1440) |
| freeze 300 ms | 6.76% (90/1332) | 19.82% (264/1332) |
| freeze 1500 ms | 10.00% (90/900) | 17.00% (153/900) |
| **all schedules** | **8.30%** | **29.84%** |
