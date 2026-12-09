# P5.1 real development video: frames with a guard flag (primary = real MediaPipe Full/Lite; secondary = real MoveNet Lightning output replayed through the real verifier, 100 ms latency)

| Schedule | B Phase 2 guard | D Phase 4 guard | D + live verification | E secondary-assisted |
|---|---|---|---|---|
| native | 8.11% | 4.05% | 4.05% | 8.38% |
| 20 fps (2 of 3) | 12.50% | 5.00% | 5.00% | 4.38% |
| ~17 fps irregular (live-like) | 16.41% | 1.82% | 1.82% | 5.47% |
| 15 fps | 0.00% | 0.00% | 0.00% | 0.00% |
| 10 fps | 16.25% | 2.50% | 2.50% | 2.50% |
| random drops 30% | 12.60% | 9.06% | 5.71% | 11.81% |
| duplicate timestamps 10% | 4.99% | 6.23% | 6.23% | 12.84% |
| out-of-order 5% | 15.97% | 6.67% | 6.67% | 10.28% |
| freeze 300 ms | 13.51% | 6.76% | 6.76% | 13.96% |
| freeze 1500 ms | 20.00% | 6.67% | 6.67% | 20.67% |
| **all** | **11.38%** | **5.26%** | **4.97%** | **9.86%** |
