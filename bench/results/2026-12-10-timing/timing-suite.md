# Timing robustness of the joint-jump guards (SYNTHETIC)

Per guard: smooth-movement frames flagged (false flags) | injected-error frames accepted | with injected errors: rep recall % / false reps / interruptions (B without bridging; C and D with tracker bridging).
Squat + arm raise, slow/normal/fast, seeds 101-104; injected errors as bench/multimodel/sim.ts.

| Case | B flags | B accepted | B recall/FP/int | C flags | C accepted | C recall/FP/int | D flags | D accepted | D recall/FP/int |
|---|---|---|---|---|---|---|---|---|---|
| 5 fps | 0.0% | 100.0% | 93.6 / 0 / 0 | 0.0% | 100.0% | 93.6 / 0 / 0 | 0.0% | 68.4% | 91.9 / 0 / 1 |
| 10 fps | 2.8% | 11.3% | 83.0 / 1 / 59 | 0.5% | 6.5% | 87.9 / 2 / 5 | 0.0% | 10.3% | 91.5 / 0 / 6 |
| 15 fps | 0.0% | 7.4% | 89.6 / 0 / 45 | 0.0% | 3.5% | 92.7 / 0 / 3 | 0.0% | 14.5% | 92.1 / 0 / 4 |
| 20 fps | 0.0% | 9.5% | 93.8 / 0 / 47 | 0.0% | 6.2% | 94.4 / 0 / 5 | 0.0% | 12.5% | 93.8 / 0 / 3 |
| 25 fps | 0.0% | 10.7% | 89.5 / 2 / 42 | 0.0% | 11.5% | 92.0 / 0 / 5 | 0.0% | 15.2% | 89.5 / 2 / 6 |
| 30 fps | 0.0% | 6.8% | 94.3 / 0 / 38 | 0.0% | 0.6% | 94.9 / 1 / 1 | 0.0% | 10.5% | 94.3 / 2 / 5 |
| 60 fps | 0.0% | 12.8% | 91.4 / 0 / 38 | 0.0% | 0.5% | 92.0 / 1 / 5 | 0.0% | 21.6% | 93.3 / 1 / 5 |
| 30 fps, random drops 30% | 4.9% | 11.5% | 86.7 / 0 / 66 | 0.6% | 6.9% | 92.4 / 1 / 5 | 0.0% | 6.0% | 94.9 / 0 / 1 |
| 30 fps, variable intervals (drop 0-2 of 3) | 5.0% | 22.1% | 84.8 / 0 / 65 | 1.4% | 18.1% | 88.0 / 2 / 3 | 0.0% | 13.0% | 93.7 / 0 / 1 |
| 30 fps, duplicate timestamps 10% | 0.0% | 46.5% | 95.6 / 0 / 22 | 0.0% | 47.1% | 95.6 / 0 / 0 | 0.0% | 10.5% | 94.3 / 2 / 5 |
| 30 fps, out-of-order 5% | 0.5% | 31.7% | 94.3 / 0 / 44 | 1.3% | 30.9% | 90.5 / 0 / 1 | 0.0% | 10.5% | 94.3 / 2 / 5 |
| 30 fps, short freezes (300 ms every 5 s) | 0.0% | 11.4% | 96.2 / 0 / 39 | 0.0% | 4.9% | 94.9 / 1 / 3 | 0.0% | 13.8% | 94.3 / 2 / 6 |
| 30 fps, long freezes (1.5 s every 10 s) | 0.0% | 7.1% | 69.0 / 0 / 35 | 0.0% | 1.9% | 69.0 / 1 / 1 | 0.0% | 11.0% | 69.0 / 2 / 5 |
| 30 fps, speed change slow->fast | 0.0% | 13.5% | 86.7 / 0 / 31 | 0.0% | 3.8% | 85.7 / 1 / 3 | 0.0% | 0.0% | 87.6 / 1 / 4 |
