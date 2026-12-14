# Frame clock: capture, media, presentation and inference timestamps (9 Dec 2026)

Change: `artifacts/web/src/lib/frame-clock.ts`, wired in `pose.ts`, behind camera switch `captureTimestamps`
(off by default; test accounts on the experimental engine only). Original engine: unchanged code path.

## Clocks

| Clock | Where it comes from | Timebase | Availability |
|---|---|---|---|
| capture | rVFC `captureTime` | performance.now() | Not guaranteed: depends on browser and camera. Must be checked per device (diagnostics record it per frame) |
| receive | rVFC `receiveTime` | performance.now() | Not guaranteed (mainly WebRTC sources) |
| media | rVFC `mediaTime`, or `video.currentTime` on the screen-refresh path | media timeline, seconds | Generally present; mapped onto performance.now() with the smallest observed offset |
| presentation | rVFC `expectedDisplayTime` | performance.now() | Recorded in diagnostics only |
| inference start / end | performance.now() around the model run | performance.now() | Always; the clock used before this change |

Policy: the session locks to the best clock its first frame offers (capture > receive > media); a later frame missing it
is stamped inference start minus the running latency and marked `estimated`; implausible values (later than inference
start, or older than 1 s) are ignored; stamps are strictly increasing (>= previous + 0.5 ms). The screen-refresh path
pairs each frame with `video.currentTime`, never with metadata from another frame's callback.

## Every consumer of frame time (`PoseFrame.t`)

| Consumer | File | Uses | Effect of the capture clock |
|---|---|---|---|
| MediaPipe VIDEO-mode timestamp | `pose.ts` detect(), `pose.worker.ts` | strictly increasing ms | Same clock as the frame when the switch is on; still guarded by lastTs + 1 |
| Measurement and display smoothers | `filters.ts` | dt between frames | dt follows capture spacing, not main-thread scheduling |
| PoseIntegrity, SubjectContinuity, resetDisplay | `pose-integrity.ts`, `subject-continuity.ts`, `camera-continuity.ts` | gap and ordering checks (500 ms, 1000 ms) | Gaps measured between captures |
| ExerciseTracker | `lib/motion-experimental/src/tracker.ts` | rep start/end, minRepMs, holds, fault debounce, visibility grace, tracking-gap rules, speeds, phases | Timing no longer includes processing jitter |
| Form-fix replay buffer | `replay-buffer.ts`, `replay.ts` | 2 s window, resets on backwards time | Window in capture time; monotonic guaranteed |
| Movement track (saved) | `track.ts` | relative to first frame, 10 Hz sampling | Relative times unchanged in meaning |
| Saved rep/hold start and end | `ExerciseRun.tsx` (`track.rel`) | relative to first frame | As above |
| Set attribution `setOf` | `ExerciseRun.tsx` line 208 | compares rep start with set windows stamped by performance.now() | Rep start is now earlier by the capture-to-processing latency (tens of ms); the existing 200 ms tolerance covers it |

Not frame-time consumers (use performance.now() when the frame is handled, unchanged): voice and coach timing, tips,
"I can't see you" after 1.5 s, lost-time accounting, camera stall watchdog, light check. These are about when the person
hears or sees something, so the handling time is the right clock for them.

## Evidence

- SIMULATED, `frame-clock.test.ts` (9 tests): source selection, fallbacks, no mid-session clock switch, implausible
  values, strictly increasing stamps.
- SIMULATED, `frame-clock-consumers.test.ts`: steady 30 fps capture, processing 15-70 ms after capture, 20 seeds x 6
  squats through the experimental smoother and tracker. Rep start error versus a no-delay reference: inference clock mean
  51.3 ms, max 100.7 ms; capture clock 0.0 ms. Rep duration error: inference clock mean 19.6 ms, max 74.2 ms; capture
  clock 0.0 ms.
- Not tested: whether the owner's phone (Android 10, Chrome) supplies `captureTime`. Diagnostics record the locked
  source (`clock` event) and each frame's `clock` field, so one PHYSICAL session answers it.
