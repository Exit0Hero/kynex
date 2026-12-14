# Phone profile, both engines (7 Dec 2026)

**PHYSICAL**: owner's phone (I2304, Android 10, Chrome 158), build 850e601. In-app measurement read over USB debugging.
Each engine: one session (stand still ~5 s, then squats, Stop), same sitting. Raw per-frame data is kept locally, not
committed (it is body-movement data). Script: `phone_profile.mjs` (local scratch).

| | Original | Experimental (fix 2.1) |
|---|---|---|
| Inference back end | GPU | GPU |
| Camera (presentedFrames counter) | 29.9 fps, 960x1280 | 30.0 fps, 960x1280 |
| Inferences per second | 28.7 | 28.4 |
| Same camera frame inferred twice | 6.9% of inferences | 5.7% |
| Camera frames never inferred | 179 of 1689 (10.6%) | 107 of 1023 (10.5%) |
| Inference time, median / p95 | 28.8 / 35.4 ms | 28.9 / 35.8 ms |
| Smoothing; counting + drawing (p95) | 0.3; 2.1 ms | 0.4; 2.0 ms |
| **Main thread spent in inference** | **84%** | **84%** |
| Loop / canvas update rate | 28.7 /s (gap p95 47 ms, max 96) | 28.4 /s (p95 47, max 98) |
| Updates more than 50 ms apart | 4.2% | 3.9% |
| Long tasks (> 50 ms) | 64 in 56 s, max 85 ms | 33 in 34 s, max 95 ms |
| Capture to skeleton drawn, median / p95 (browser proxy) | 43 / 78 ms | 43 / 77 ms |
| Drawn skeleton behind model output (hip) | 65 ms | 18 ms |
| Still, frame-to-frame motion p95: raw / drawn | 0.8 / 0.4% body height | 1.3 / 1.0% |

Notes:
- The video-overlay offset metric read 0 ms. It cannot see frames the compositor shows while the main thread is blocked,
  so it is **not valid**. Video-overlay synchronisation is not measured.
- The first inference took 649 ms in the Original run. The Experimental run reused the already-loaded model (42 ms).
  The 4-7 s desktop start-up freeze did not appear on this phone.
- The still-period samples are short (241 and 91 frames) and the two sessions are different movements: indicative only.
- None of these figures is a physical end-to-end latency (movement to visible skeleton). That remains unmeasured.

## Where the lag and unevenness come from (phone)
1. **Dominant: synchronous pose inference on the main thread.** About 29 ms per frame at 30 fps occupies 84% of the main
   thread. That leaves about 5 ms per camera frame for everything else. Result: the skeleton updates at about 28 Hz with
   uneven gaps (p95 47 ms, up to about 98 ms), long tasks, and about 10% of camera frames never inferred. Inference is also
   the largest share of the 43 ms capture-to-drawn time.
2. Smoothing lag: in Original it is the largest added delay (65 ms); fix 2.1 reduces it to 18 ms.
3. "Shaking" with fix 2.1: the phone's raw model output is noisier than on the desktop (still p95 0.8-1.3% vs 0.1%). The
   faster display filter passes more of it (drawn 1.0% vs 0.4% in Original). Not addressed now (no smoothing changes).
4. Redundant inference is confirmed but minor on the phone: 6-7% of inferences, about 5-6% of main-thread time. On the
   desktop it was about 4x, because `video.currentTime` advances every screen refresh.
