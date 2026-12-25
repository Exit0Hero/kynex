# What limits the skeleton's frame rate on the phone (25 Dec 2026)

Tier: **PHYSICAL** (re-analysis of the 24 Dec phone squat sessions 16:02, 16:04 and 16:22: main thread, two-person
detection, GPU). Tool: `bench/run-phone.ts` (0d47b4c). No new phone session was needed.

| Stage | 16:02 | 16:04 | 16:22 |
|---|---|---|---|
| Camera frames presented | 20.0 /s | 20.0 /s | 20.0 /s |
| Model results | 13.6 /s | 13.7 /s | – |
| Accepted patient poses (skeleton updates) | 12.6 /s | 12.1 /s | – |
| Model time, median / p95 | 53.9 / 63.4 ms | 54.2 / 62.5 ms | – |
| Gap between model results: 60–90 ms | 74 % | 72 % | 57 % |
| Capture to drawn, median / p95 | 88 / 121 ms | 86 / 123 ms | – |

(The 16:22 file gave only the gap distribution in this pass.)

## Limits, in order

1. **The model: about 54 ms a frame in two-person mode.** Its ceiling is about 18 results a second. The phone reaches
   about 13.6, because each result also waits for the next camera frame and for the frame handling. Single-person mode
   is 33 ms on the same phone, but two-person mode is what keeps the patient's identity. Every attempt to run single-person
   only when safe has failed and is closed:
   - adaptive inference, twice;
   - the scene sentinel, twice.
2. **The camera: 20 frames a second.** Indoor light gives about 50 ms exposure. A 30 fps request (`cameraFps30`, test
   accounts) cannot go faster than the exposure the light allows.
3. **Our own processing is not a limit:** 1.8 ms median per frame. The once-a-second 43 ms stall seen here (p95) is
   the quality check fixed by `asyncQuality` (1ed2f14, test accounts, phone confirmation pending).

## What this means

- A true 30 skeleton updates a second needs both of these, which today's phone and model cannot give together:
  - a 30 fps camera, which needs bright light;
  - under 33 ms per frame, which needs single-person mode.
- The realistic target with two-person safety is the model's own ceiling of about 18 a second. Reaching it means
  starting the next frame as soon as the model is free. That is the background-worker idea, which failed twice on
  this phone and is off for good. No further change is proposed here.
- Faster-looking drawing by predicting between results is not proposed. Display-only smoothing of that kind was
  rejected on 22 Dec, and predicted joints are not observed.
