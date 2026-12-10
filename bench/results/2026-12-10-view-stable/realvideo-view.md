# View layer on real development video (stability, not accuracy: no view annotation exists)

| Clip | Stream | Committed view distribution | Raw class changes / min | Committed changes / min (500 ms hysteresis) | Mean confidence | Mirrored-source frames |
|---|---|---|---|---|---|---|
| pose1 (30 fps) | mp-full P4 | front 100% | 0 | 0 | 0.56 | 0 |
| pose1 (30 fps) | mp-lite P4 | front 100% | 0 | 0 | 0.53 | 0 |
| squats (5 fps) | mp-full P4 | front 8%, changing 17%, diagonal 75% | 23 | 14 | 0.22 | 0 |
| squats (5 fps) | mp-lite P4 | front 40%, changing 23%, diagonal 37% | 23 | 23 | 0.37 | 0 |
| pose1 (30 fps) | mp-full P5 stable | front 100% | 0 | 0 | 0.56 | 0 |
| pose1 (30 fps) | mp-lite P5 stable | front 100% | 0 | 0 | 0.53 | 0 |
| squats (5 fps) | mp-full P5 stable | front 100% | 23 | 0 | 0.01 | 0 |
| squats (5 fps) | mp-lite P5 stable | front 72%, changing 17%, diagonal 11% | 23 | 14 | 0.26 | 0 |
