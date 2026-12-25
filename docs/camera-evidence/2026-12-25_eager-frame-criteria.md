# Eager frame scheduling: frozen criteria (25 Dec 2026)

Owner approved building the smaller speed-up (25 Dec 2026).

**Problem (SOURCE, pose.ts main-thread camera path):** the next camera callback is only registered *after* the model
finishes. A camera picture that arrives during the 54 ms model run is therefore skipped, and the loop waits for the
following one, about 25 ms idle on average. Phone measurement (24 Dec, PHYSICAL): gaps mostly 60–90 ms, 13.6 results/s.

**Change (switch `eagerFrames`, label "EF", off for every account, test link `camef=1`):** on the main-thread path, the
next camera callback is registered *before* the model runs. A picture that arrived during the run is analysed straight
after, with that picture's own camera metadata. No frame is analysed twice, nothing is interpolated, and the worker
path is unchanged.

## Acceptance criteria (frozen before implementation)

Laptop, real app, CPU model path (a model time of about 50 ms or more, like the phone's), fake camera at 20 fps from
the squat test video. Baseline = EF off, same run otherwise. Three runs each, medians reported.
- **EF-1** Model results per second (distinct camera frames analysed): ≥ baseline × 1.15.
- **EF-2** The same camera frame analysed twice: 0 (UNIT plus the integration count by camera media time).
- **EF-3** Camera-to-result latency median: ≤ baseline + 10 %.
- **EF-4** Screen refresh rate during the run (animation frames per second): ≥ baseline − 10 %.
- **EF-5** Rep count of the squat run: equal to the baseline.
- **EF-6** Switch off: the code path is unchanged (all existing tests pass).
- **EF-7** (PHYSICAL, later) Not given to anyone beyond the test link until a phone recording shows EF-1 and EF-4 on
  the phone.

At most two attempts.

## Attempt 1 result (25 Dec 2026): FAILS EF-1. Closed, switch stays off.

### Method (INTEGRATION, simulated phone)
- **Setup:** the real built app on the laptop; the same 20 fps squat video as a fake camera; the model on the main
  thread using the processor (not the graphics card).
- **Simulation:** the browser processor was slowed 5× and 6× so the model takes about 51–57 ms, like the phone's
  54 ms. This slows *everything* on the page, including drawing, so it is only a rough stand-in for a phone.
- **Runs:** 60 s each, alternating off/on, three of each per level. Every run starts a fresh squat session.
- **Scripts:** `bench/camera/eager-frames/` (results in `results/`).
- **Invalid first run:** a first run (`results/2026-12-25-bench-INVALID-harness.txt`) is invalid. The test harness left
  the session on Glute bridge before every switch-on run, so the halves ran different exercises (0 reps, an apparent
  +3–7 %). It is kept for the record and not counted.

### Results (medians of 3 runs; all 12 runs in `results/2026-12-25-bench.txt`)

| Slow-down | Switch | Model results/s | Screen refresh/s | Camera frames not analysed | Latency median / p95 (ms) | Reps |
|---|---|---|---|---|---|---|
| 5× | off | 13.96 | 14.0 | 29.1 % | 81.6 / 106.8 | 8 |
| 5× | **on** | 13.82 (−1.0 %) | 13.9 (−0.7 %) | 29.8 % | 82.9 / 110.3 | 8 |
| 6× | off | 12.37 | 12.4 | 36.9 % | 88.3 / 113.9 | 8 |
| 6× | **on** | 11.83 (−4.4 %) | 11.8 (−4.8 %) | 39.7 % | 88.9 / 117.0 | 8 |

Latency is camera capture to skeleton drawn.

| Criterion | Result |
|---|---|
| EF-1 results/s ≥ +15 % | **fail** (−1 % and −4 %, within run-to-run spread) |
| EF-2 same frame twice | pass (0 in all 12 runs; no frame older than the one before) |
| EF-3 latency | pass (+0.7–1.6 % median) |
| EF-4 screen refresh | pass (−0.7 to −4.8 %) |
| EF-5 reps | pass (8 = 8 at both levels, all runs Squat, person never lost, same subject events) |
| EF-6 off unchanged | pass (pnpm check 41 + 1250 + 614 + 222; hand-labelled reps 29/36, error 23, unchanged) |

### Why it cannot help (the premise was wrong)
- **Laptop runs, switch off:** in about 73 % of results, the next frame analysed had been captured *during* the
  previous model run. Chrome already hands over the picture that arrived mid-run, so no picture was being skipped for
  the change to rescue. The remaining gap of about 14 ms is the browser's screen-refresh step.
- **Real phone, 24 Dec recordings (PHYSICAL, `diag-2026-12-24-fresh`):** the gap between one result and the next model
  run has a median of 9–11 ms in the earlier squat runs and **0 ms in the two latest and the calf/lunge runs**. The
  model is already running back to back.
- **Conclusion:** the phone's 13.6 results a second is set by the model's own time (57–62 ms per run including its
  overhead).

**No attempt 2:** even removing the whole remaining gap could not reach +15 % on the latest phone recordings, where it
is 0 ms. The code stays behind `eagerFrames` (off for every account, test link `camef=1`) only so these results can be
reproduced. No phone test is proposed.

**What would actually raise the rate:** a faster model run, meaning the Lite model or single-person mode. The Lite and
adaptive routes are already closed by their own criteria (FPS-3 / adaptive attempts 1–3).
