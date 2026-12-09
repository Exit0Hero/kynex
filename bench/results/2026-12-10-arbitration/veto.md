# Real MoveNet veto: detection of injected MediaPipe errors (development video)

| Set | Secondary | judge() status per frame | Clean joints disputed | Limb joint error detected at 0.15 torso | 0.25 | 0.35 | 0.50 | Shoulder/hip error detected at 0.25 / 0.35 / 0.50 | Wrong-person candidates judged (must be 0) |
|---|---|---|---|---|---|---|---|---|---|
| pose1 | movenet-lightning (crop) | applied 120 | 0.23% (4/1760) | 3.3% | 42.3% | 75.1% | 76.9% | 12.9% / 35.8% / 15.8% | impostor 0.6: 0/120, impostor 1.0: 0/120, two anchors off: 0/120 |
| squats | movenet-lightning (crop) | applied 65 | 0.00% (0/1075) | 0.6% | 50.8% | 97.5% | 97.5% | 7.7% / 41.9% / 8.8% | impostor 0.6: 0/65, impostor 1.0: 0/65, two anchors off: 0/65 |
| pose1 | movenet-thunder (crop) | applied 120 | 0.00% (0/1966) | 4.1% | 48.6% | 92.0% | 94.1% | 14.2% / 32.7% / 15.0% | impostor 0.6: 0/120, impostor 1.0: 0/120, two anchors off: 0/120 |
| squats | movenet-thunder (crop) | applied 65 | 0.00% (0/1097) | 0.2% | 52.3% | 99.4% | 99.4% | 8.5% / 41.9% / 8.5% | impostor 0.6: 0/65, impostor 1.0: 0/65, two anchors off: 0/65 |
| pose1 | movenet-lightning (full frame) | no-subject 87, applied 33 | 1.05% (3/285) | 1.5% | 3.5% | 7.2% | 7.7% | 4.0% / 7.7% / 2.1% | impostor 0.6: 0/120, impostor 1.0: 0/120, two anchors off: 0/120 |
| squats | movenet-lightning (full frame) | applied 54, no-subject 11 | 0.00% (0/697) | 1.0% | 29.6% | 52.5% | 53.1% | 15.4% / 27.3% / 5.4% | impostor 0.6: 0/65, impostor 1.0: 0/65, two anchors off: 0/65 |
| pose1 | movenet-lightning (crop), ROBUST identity | applied 120 | 0.23% (4/1760) | 4.9% | 36.9% | 75.0% | 76.9% | 25.8% / 67.5% / 100.0% | impostor 0.6: 0/120, impostor 1.0: 0/120, two anchors off: 0/120 |
| squats | movenet-lightning (crop), ROBUST identity | applied 65 | 0.00% (0/1075) | 1.0% | 49.8% | 97.3% | 97.5% | 33.5% / 70.4% / 100.0% | impostor 0.6: 0/65, impostor 1.0: 0/65, two anchors off: 0/65 |
| pose1 | movenet-thunder (crop), ROBUST identity | applied 120 | 0.00% (0/1966) | 4.4% | 41.1% | 91.0% | 94.1% | 27.5% / 66.5% / 100.0% | impostor 0.6: 0/120, impostor 1.0: 0/120, two anchors off: 0/120 |
| squats | movenet-thunder (crop), ROBUST identity | applied 65 | 0.00% (0/1097) | 0.4% | 51.7% | 99.4% | 99.4% | 33.5% / 72.3% / 100.0% | impostor 0.6: 0/65, impostor 1.0: 0/65, two anchors off: 0/65 |
| pose1 | movenet-lightning (full frame), ROBUST identity | applied 54, no-subject 66 | 1.09% (5/457) | 2.2% | 6.4% | 11.6% | 12.1% | 9.2% / 21.7% / 19.6% | impostor 0.6: 0/120, impostor 1.0: 0/120, two anchors off: 0/120 |
| squats | movenet-lightning (full frame), ROBUST identity | applied 62, no-subject 3 | 0.00% (0/775) | 0.4% | 18.8% | 52.7% | 58.1% | 26.9% / 51.9% / 74.2% | impostor 0.6: 0/65, impostor 1.0: 0/65, two anchors off: 0/65 |

Clean disputes per joint (Lightning with crop):

| Set | MediaPipe joint | Tolerance (torso) | Compared | Disputed |
|---|---|---|---|---|
| pose1 | 0 | 0.25 | 91 | 0 |
| pose1 | 2 | 0.25 | 109 | 0 |
| pose1 | 5 | 0.25 | 116 | 0 |
| pose1 | 7 | 0.25 | 108 | 0 |
| pose1 | 8 | 0.25 | 118 | 0 |
| pose1 | 11 | 0.25 | 120 | 0 |
| pose1 | 12 | 0.25 | 120 | 0 |
| pose1 | 13 | 0.25 | 107 | 0 |
| pose1 | 14 | 0.25 | 115 | 0 |
| pose1 | 15 | 0.25 | 84 | 0 |
| pose1 | 16 | 0.25 | 81 | 0 |
| pose1 | 23 | 0.35 | 120 | 0 |
| pose1 | 24 | 0.35 | 120 | 0 |
| pose1 | 25 | 0.25 | 52 | 4 |
| pose1 | 26 | 0.25 | 64 | 0 |
| pose1 | 27 | 0.25 | 120 | 0 |
| pose1 | 28 | 0.25 | 115 | 0 |
| squats | 0 | 0.25 | 58 | 0 |
| squats | 2 | 0.25 | 64 | 0 |
| squats | 5 | 0.25 | 61 | 0 |
| squats | 7 | 0.25 | 61 | 0 |
| squats | 8 | 0.25 | 64 | 0 |
| squats | 11 | 0.25 | 65 | 0 |
| squats | 12 | 0.25 | 65 | 0 |
| squats | 13 | 0.25 | 64 | 0 |
| squats | 14 | 0.25 | 65 | 0 |
| squats | 15 | 0.25 | 57 | 0 |
| squats | 16 | 0.25 | 61 | 0 |
| squats | 23 | 0.35 | 65 | 0 |
| squats | 24 | 0.35 | 65 | 0 |
| squats | 25 | 0.25 | 65 | 0 |
| squats | 26 | 0.25 | 65 | 0 |
| squats | 27 | 0.25 | 65 | 0 |
| squats | 28 | 0.25 | 65 | 0 |
