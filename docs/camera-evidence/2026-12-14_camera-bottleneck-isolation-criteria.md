# Phase 7: camera bottleneck isolation. Frozen diagnostic criteria (2026-12-14)

**Frozen before any code.** Branch `feat/camera-bottleneck-isolation` from `4ee1422`, the accepted integrated branch.
- **Scope:** diagnostics only. No app, engine or camera-behaviour change, and no new models or packages.
- **Not relaxed:** W1–W8 and P1–P8.
- **Rejected candidate kept:** the worker candidate `eb4ebaf` stays on `feat/camera-performance-v2`, and worker inference stays disabled.

## Method
- **Bench page.** A standalone page under `bench/camera/bottleneck/`, served over LAN HTTPS by a bench-only server. It is not part of the app build.
  - Same MediaPipe tasks-vision 1.2.3 runtime, `pose_landmarker_full.task` and options as `pose.ts`: GPU delegate, VIDEO mode, confidence 0.5.
  - One configuration per page load, run automatically.
  - Phone runs use matched durations, alternating configurations with cool-down between them, and battery temperature recorded before and after each run.
- **Recorded per run:**
  - the requested constraints, `getSettings()` and `getCapabilities()`;
  - per `requestVideoFrameCallback` call: callback time, `captureTime`, `presentedFrames`, `mediaTime`, width and height;
  - per analysed frame: model ms, poses found, render ms;
  - long tasks.
- **Captured versus observed frames.** Frames the camera delivered are counted from increments of `presentedFrames`; frames the page observed are counted from callbacks. The gap between the two is frames missed by the main thread.

## Diagnostic criteria

| ID | Requirement |
|---|---|
| D1 | **Camera only (no inference)**, at 30 and 20 fps requested and 720p, 540p and 480p. Report the negotiated fps and resolution, the median and p95 frame interval, presented versus observed frames, and temperature. Verdict: can the camera sustain about 30 fps (median interval ≤ 36 ms)? |
| D2 | **Model cost**, changing one variable at a time from the reference configuration (30 fps request, 720p, two persons): (a) one versus two persons; (b) 720p, 540p and 480p. Report model ms p50/p95, analysed frames per second and pose availability. |
| D3 | **Pipeline breakdown** from the 14 Dec main-thread app recordings: model, selection plus pre-smoothing (`preMs`), guards plus verification plus smoothing (`smoothMs`), and movement plus feedback plus drawing (`onFrameMs`). Report the share of the main-thread frame budget for each. |
| D4 | **Worker delays** from the 14 Dec worker recordings: grab delay (grab time minus capture time), and pending wait plus transfer (drawn − grab − model − main-thread stages), each p50/p95. No new worker code. |
| D5 | **Reproducibility.** At least one configuration repeated, with frame interval and model ms within 10 % between repeats, or else reported as not reproducible. |
| D6 | **Report.** The largest measured bottleneck and the single strongest evidence-supported optimization. Single-person mode is diagnostic only. |

---
## Results (added after freezing; the criteria above are unchanged)

**Conditions:** iQOO Neo 9, front camera, 14 Dec 2026. 45 s per run with 30 s pauses between runs; battery 38.3 → 37.3 °C. Raw data is on D: under `kynex-fixtures/phone-2026-12-14-bottleneck`, summarised with `summarize.mjs`.

**Deviation from the criteria:** the reference resolution is the app's actual request, 1280 × 960 (delivered as 960 × 1280 portrait), not 720p. 720p is tested as one of the resolution steps.

### D1: camera only, no model

| Run | Delivered | Exposure (100 µs units) | Presented fps | Interval p50 / p95 (ms) |
|---|---|---|---|---|
| 30 fps requested, 960 × 1280 | 960 × 1280 @ 30 | 499.9 (auto) | 20.0 | 50.9 / 55.0 |
| 20 fps requested, 960 × 1280 | @ 20 | 499.9 (auto) | 20.0 | 50.8 / 71.6 |
| 30 fps, 720p | 720 × 1280 | 376.2 (auto) | 20.7 | 50.6 / 54.8 |
| 30 fps, 480p | 480 × 640 | 499.9 (auto) | 20.1 | 50.8 / 55.0 |
| 30 fps, **manual exposure 250** | 960 × 1280 | 250 (manual) | **29.9** | **31.4** / 43.1 |
| Repeat of the first row | 960 × 1280 | 499.9 (auto) | 20.0 | 51.0 / 56.2 |

- **Verdict:** the camera can deliver about 30 fps, but only in manual exposure mode. In auto-exposure it gave 20 fps at every resolution and frame-rate request, including the model runs where auto-exposure chose 12.6 ms.
- **Cause:** the 20 fps ceiling comes from the camera's auto-exposure mode in this lighting, not from the app's processing, the resolution or the requested frame rate.
- **Not measured:** how manual exposure affects image brightness, noise and tracking.

### D2: model cost (MediaPipe Full, GPU, main thread, 30 fps requested, auto exposure)

| Run | Model p50 / p95 (ms) | Analysed fps | Pose availability | Long tasks per min |
|---|---|---|---|---|
| Two persons, 960 × 1280 (reference) | 55.5 / 61.2 | 16.7 | 100 % | 925 |
| **One person**, 960 × 1280 | **32.9 / 36.1** | **19.4** (equal to the camera rate) | 100 % | 3 |
| Two persons, 720p | 56.2 / 61.4 | 16.8 | 95 % | 895 |
| Two persons, 540p | 56.1 / 61.1 | 16.8 | 98 % | 918 |
| Two persons, 480p | 55.2 / 60.5 | 17.0 | 100 % | 909 |
| Two persons, 960 × 1280, repeat | 55.8 / 61.8 | 16.6 | 99 % | 924 |

- **Resolution:** no measurable effect on model cost or availability.
- **Two-person mode:** costs about 23 ms more per frame than one-person mode (+69 %). One-person mode is diagnostic only; the person-tracking safeguards need two-person detection.

### D3: pipeline breakdown on the main thread (14 Dec app recordings, ms per second)

| Stage | ms per second | Share of main-thread time |
|---|---|---|
| Model | 739–753 | about 90 % |
| Movement, feedback and drawing (`onFrame`) | 62–69 | about 8 % |
| Selection plus pre-smoothing | about 1 | negligible |
| Guards, verification and smoothing | 3–5 | negligible |

**Frames captured versus observed:** the camera presented 19.8–21.3 fps, while the main thread observed only 13.1–15.9 fps.

### D4: worker delays (14 Dec recordings)

| Delay | p50 | p95 |
|---|---|---|
| Grab delay (capture to frame grabbed) | 11–12 ms | 20–21 ms |
| Pending wait plus transfer | 16–29 ms | 64–74 ms |

The worker's model run (62–67 ms median) was slower than the main thread's (54–57 ms).

### D5: reproducibility

**Met.** Repeated runs differed by at most 1 % in model time and 2 % in frame interval.

### D6: verdict

- **Largest measured bottleneck:** model time, 90 % of main-thread time. Of this, two-person mode accounts for about 41 % (23 of 55.5 ms). Resolution makes no difference.
- **Separate ceiling:** the camera's 20 fps in auto-exposure.
- **Strongest evidence-supported optimization:** reduce the per-frame cost of two-person detection while keeping the two-person safeguards. One-person cost (33 ms) fits a 30 fps camera budget; two-person cost (55 ms) cannot.
- **Camera exposure:** a camera change alone does not raise throughput while each frame takes 55 ms. It becomes relevant only once the model's per-frame cost is under about 33 ms, and its image-quality effect must be measured first.
