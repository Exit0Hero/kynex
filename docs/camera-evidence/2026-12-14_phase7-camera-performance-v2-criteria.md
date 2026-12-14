# Phase 7 v2: camera responsiveness and off-main-thread inference. Frozen criteria (2026-12-14)

**Frozen before any code change.** Branch `feat/camera-performance-v2` from `4ee1422`.
- **Model:** the same MediaPipe pose model (`pose_landmarker_full`), `numPoses` 2 and the same confidence options.
- **Unchanged:** the movement engines, person tracking, smoothing and counting.

## What already exists (reviewed)
- `pose.worker.ts` / `pose-worker.ts`: GPU worker, then CPU worker, then a main-thread fallback. At most one frame is in flight.
- **Weakness:** a camera frame that arrives while the worker is busy is dropped, and after a result the loop waits for the *next* camera frame. Idle gaps follow, and on 7 Dec 12–13 % of frames were never processed.
- **7 Dec phone result** (`2026-12-07_fix2.5_physical.md`): W1, W2 and W8 met. W3, W4 p95, W5 age and W6 not met. W7 not run on the phone. The camera ran at 20 fps that night.

## Unchanged criteria (CAMERA_ROADMAP.md W1–W8): must pass as written
W4 (capture to drawn median ≤ 48 ms, p95 ≤ 77 ms), W5 (one in flight, none analysed twice, skeleton age p95 ≤ 80 ms) and W6 (no main-thread block > 100 ms during model load or warm-up) are **not relaxed**. W1–W3, W7 and W8 apply as written.

## New criteria

| ID | Requirement |
|---|---|
| P1 | **Scheduling.** At most 1 inference in flight and 1 pending frame. A newer frame replaces the pending one, and the replaced frame is closed immediately. No queue. |
| P2 | **Timestamps.** Each result carries its own frame's capture timestamp. No artificial frames. Capture timestamps delivered strictly increasing, so no duplicates and no out-of-order delivery. |
| P3 | **Stale results discarded** after a stop, a restart or exercise change (new run id), a worker failure or worker replacement, or an aspect change. Nothing reaches the tracker from them. |
| P4 | **Fallback.** A worker failure falls back to the main-thread model (W7 ≤ 2 s). No repetition is invented, and readiness rules are not bypassed: the failed frame is delivered as "no pose". |
| P5 | **No leaks.** Every VideoFrame (sent, pending, replaced, stale, failed or stopped) is closed. The pending slot is emptied on stop. |
| P6 | **Measurement, same device, same session conditions.** Main-thread path versus worker-v2, with GPU and CPU worker measured separately. Reported values: pose results/s; capture-to-drawn p50/p95; main-thread busy ms/s (frame conversion and transfer, selection, smoothing, tracker, drawing, plus inference on the main-thread path); long tasks. Targets: main-thread busy time down ≥ 25 % versus the main-thread path, with no meaningful loss of tracking availability (≤ 2 percentage points) or capture-to-drawn latency. 25–30 poses/s is a goal, not a pass condition. |
| P7 | **Regression.** Web suite, typecheck, person-tracking (RQ/BG/QA), viewpoint (VP) and prescription (R) tests all pass. No file under `lib/` changes. |
| P8 | **Default off.** Worker inference stays behind the existing test switch until a physical phone run passes W1–W8 and P6. |

Desktop or offline measurements are engineering evidence only. **The P6 and W verdicts come from the phone.**

---
## Results so far (added after freezing; the criteria above are unchanged)

### Same-device baseline: main-thread path
- **Source:** the owner's phone, 12 Dec 2026, 11 exercise runs of 35–196 s, measured with `bench/camera/phase7-metrics.mjs`. The worker was off.
- **Pose results:** 13.3–14.5 per second.
- **Model run on the main thread:** median 55–57 ms.
- **Main-thread busy time:** 800–854 ms per second (80–85 %).
- **Capture to drawn:** median 86–90 ms; p95 119–133 ms.
- **Long tasks:** 720–840 per minute.
- **Start-up main-thread blocks:** 109–580 ms.

### Worker-v2 (`a53ad77`): not yet measured
- **Phone runs required:** same phone, test account, `localStorage["kynex-pose-worker"]="on"` and `"kynex-camera-diag"="1"`. Do the same exercises as the baseline, for example squat, elbow flexion and neck rotation, about 60 s each.
- **Forced-failure run (W7):** `kynex-pose-worker = "fail-after:300"`.
- **CPU-worker run:** a separate run with GPU unavailable is needed. If the phone always gets GPU, the CPU path stays untested on the phone.

### Physical results on build `bdb2c77`

**Conditions:** iQOO Neo 9, 14 Dec 2026, 08:24–08:43 UTC. The same spot, lighting and phone position throughout, with runs alternating between main thread and worker. Battery temperature was about 43 °C by the end. Diagnostics files are on D: under `kynex-fixtures/phone-2026-12-14-phase7`.

**Per-run measurements**

| Run | Path | Pose results/s | Camera fps | Never analysed | Pose availability | Capture to drawn p50 / p95 (ms) | Model run p50 (ms) | Main thread busy | Long tasks per min | Start-up block (ms) |
|---|---|---|---|---|---|---|---|---|---|---|
| Squat (3 sets, one camera run) | main | 16.0 | 15.9 | 0 % | 57 % | 74 / 118 | 54 | 80.5 % | 619 | 2091 |
| Squat | GPU worker (33 s) | 13.3 | 19.8 | 33 % | 96 % | 111 / 168 | 67 | 6.1 % | 4 | 113 |
| Elbow flexion | GPU worker | 13.3 | 19.4 | 31 % | 99 % | 112 / 167 | 67 | 5.8 % | 2 | 180 |
| Elbow flexion | main | 13.3 | 13.2 | 0 % | 94 % | 87 / 128 | 57 | 81.9 % | 765 | 594 |
| Neck rotation | GPU worker | 13.5 | 19.6 | 31 % | 100 % | 113 / 167 | 67 | 6.1 % | 5 | 181 |
| Neck rotation | main | 13.1 | 13.1 | 0 % | 92 % | 89 / 125 | 57 | 82.8 % | 778 | 545 |
| Neck rotation, forced failure after 300 frames | worker, then main | 12.9 | 14.6 | — | 100 % | 94 / 146 | 59 | 7.0 % | 586 | 137 |

On the main thread, "never analysed" reads 0 % because the camera only delivers frames when the main thread is free.

**Verdicts**

| Criterion | Result | Evidence |
|---|---|---|
| W1 (GPU worker) | **met** | `worker-gpu` in all worker runs. |
| W3 (≥ 27 processed per second) | **not met** | 13.3–13.5 per second; 31–33 % of camera frames never analysed. |
| W4 (capture to drawn) | **not met** | Worker p50 110–113 ms and p95 166–168 ms. Main thread on the same day: p50 74–89 ms and p95 118–128 ms. |
| W5 (skeleton age) | **not met** | Latency as in W4. |
| W6 (start-up block ≤ 100 ms) | **not met** | Worker 113–181 ms; main thread 545–2091 ms. |
| W7 (fallback within 2 s) | **met** | Forced failure at 54.2 s. The main-thread model was ready 0.43 s later and the first main-thread pose came at 1.15 s. A 0.58 s main-thread stall occurred while it loaded. |
| P1–P5 | **met** | One in flight. 1–10 stale results discarded per run. No duplicate timestamps (by construction plus tests). |
| P6 main-thread busy | **met** | 80–83 % down to 5.8–6.1 %, about −93 %. |
| P6 latency | **not met** | Worse by about 25–40 ms at p50 and about 40–50 ms at p95. |
| P6 availability | **met** | No loss. |
| CPU worker | **not tested** | Not attempted, because the GPU worker failed the latency criteria. |

**Cause, from the measurements:**
- The GPU worker's model run (67 ms median) is slower than the main thread's (54–57 ms).
- The camera runs at 20 fps (50 ms per frame), so the pending frame is always waiting for the current run to finish. Capture-to-drawn therefore includes queue wait plus the model run.

**Overall: not accepted. Worker inference stays off.**
