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
