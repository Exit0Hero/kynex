# Pose models on identical development frames (dev-only, headless Chrome, sandbox CPU)

Reference for 'vs Google ref': squats = BlazePose Full expected output (tfjs-models); pose1 = MoveNet Lightning expected output (Google's test tolerance 60 px).
Body joints only (shoulders, elbows, wrists, hips, knees, ankles). Distances in torso lengths of the reference.

| set | model | backend | person found | body joints score<0.5 | vs Google ref med / p95 | >0.25 torso | vs MediaPipe Full med / p95 | jitter med | infer med / p95 ms | load ms | memory added MB |
|---|---|---|---|---|---|---|---|---|---|---|---|
| squats | BlazePose full (TF.js conversion) | tfjs-wasm | 100% | 0.5% | 0.028 / 0.076 (16 px p95, max 38) | 0.0% | 0.012 / 0.027 | 0.042 | 52.3 / 64.4 | 149 | 577 |
| squats | BlazePose heavy (TF.js conversion) | tfjs-wasm | 100% | 1.8% | 0.030 / 0.077 (17 px p95, max 43) | 0.0% | 0.022 / 0.064 | 0.037 | 269.1 / 326.8 | 320 | 653 |
| squats | mp-lite | CPU | 100% | 0.0% | 0.027 / 0.091 (19 px p95, max 42) | 0.0% | 0.022 / 0.074 | 0.036 | 26.6 / 30.3 | 289 | 575 |
| squats | mp-full | CPU | 100% | 0.0% | 0.023 / 0.066 (14 px p95, max 34) | 0.0% | 0.000 / 0.000 | 0.032 | 40.0 / 46.6 | 342 | 604 |
| squats | movenet-lightning | wasm | 100% | 30.1% | 0.067 / 0.155 (35 px p95, max 126) | 0.4% | 0.070 / 0.155 | 0.057 | 24.5 / 34.3 | 212 | 383 |
| squats | movenet-thunder | wasm | 100% | 9.5% | 0.051 / 0.130 (28 px p95, max 48) | 0.0% | 0.048 / 0.122 | 0.046 | 92.3 / 104.4 | 358 | 381 |
| squats | movenet-lightning | webgl | 100% | 30.1% | 0.067 / 0.155 (35 px p95, max 126) | 0.4% | 0.070 / 0.155 | 0.057 | 145.1 / 154.3 | 1495 | 548 |
| squats | movenet-lightning (person crop) | wasm | 100% | 1.7% | 0.044 / 0.129 (28 px p95, max 46) | 0.0% | 0.039 / 0.127 | 0.043 | 25.2 / 33.4 | 211 | 388 |
| squats | movenet-thunder (person crop) | wasm | 100% | 0.4% | 0.042 / 0.125 (26 px p95, max 45) | 0.0% | 0.036 / 0.108 | 0.038 | 95.4 / 113.5 | 388 | 385 |
| pose1 | BlazePose full (TF.js conversion) | tfjs-wasm | 100% | 0.1% | 0.049 / 0.261 (21 px p95, max 28) | 5.6% | 0.014 / 0.038 | 0.019 | 47.1 / 71.2 | 162 | 456 |
| pose1 | BlazePose heavy (TF.js conversion) | tfjs-wasm | 100% | 10.2% | 0.043 / 0.263 (21 px p95, max 26) | 6.0% | 0.029 / 0.085 | 0.016 | 149.8 / 165.7 | 283 | 613 |
| pose1 | mp-lite | CPU | 100% | 0.0% | 0.058 / 0.275 (22 px p95, max 34) | 7.8% | 0.029 / 0.168 | 0.008 | 22.9 / 27.2 | 237 | 495 |
| pose1 | mp-full | CPU | 100% | 0.0% | 0.051 / 0.264 (21 px p95, max 26) | 5.7% | 0.000 / 0.000 | 0.006 | 36.2 / 44.0 | 270 | 509 |
| pose1 | movenet-lightning | wasm | 100% | 64.2% | 0.129 / 0.702 (52 px p95, max 71) | 19.8% | 0.103 / 0.734 | 0.027 | 23.9 / 27.9 | 207 | 323 |
| pose1 | movenet-thunder | wasm | 100% | 43.4% | 0.076 / 0.235 (18 px p95, max 75) | 4.2% | 0.059 / 0.255 | 0.015 | 91.3 / 109.7 | 372 | 320 |
| pose1 | movenet-lightning | webgl | 100% | 64.2% | 0.129 / 0.702 (52 px p95, max 71) | 19.8% | 0.103 / 0.734 | 0.027 | 146.2 / 167.1 | 1635 | 550 |
| pose1 | movenet-lightning (person crop) | wasm | 100% | 15.4% | 0.053 / 0.172 (14 px p95, max 42) | 2.3% | 0.052 / 0.189 | 0.020 | 25.1 / 31.1 | 243 | 334 |
| pose1 | movenet-thunder (person crop) | wasm | 100% | 4.0% | 0.048 / 0.167 (13 px p95, max 35) | 0.3% | 0.049 / 0.136 | 0.015 | 92.9 / 132.5 | 484 | 347 |
