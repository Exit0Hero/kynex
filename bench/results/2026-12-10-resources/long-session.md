# 30-minute live camera-loop session (P4.9), 10 Dec 2026

Desktop sandbox (headless Chrome 158, 2 CPU cores, fake camera looping Google's pose_1 test clip), app's real camera
pipeline via dev/live-harness (ms=0) driven by bench/live/long.mjs. NOT a smartphone result.
Switches: {"jointJumpAdaptive": true, "secondaryVerification": true, "secondaryLightning": true, "secondaryAudit": true, "secondaryRelativeBudgets": true}

## Script (seconds from start)

- 182: restart
- 331: background (visibilitychange hidden) 5 s
- 336: foreground
- 362: restart
- 500: camera interrupted (track ended)
- 503: status after interruption: error / Camera tracking stopped: Camera disconnected. Use manual counting or finish the exercise.
- 503: camera restarted by user action
- 542: restart
- 723: restart
- 724: restart with fault crash-after:5
- 871: background (visibilitychange hidden) 5 s
- 876: foreground
- 903: restart with fault crash-after:5
- 1082: restart with fault crash-after:5
- 1083: restart with fault delay:600
- 1263: restart with fault delay:600
- 1410: background (visibilitychange hidden) 5 s
- 1415: foreground
- 1442: restart with fault delay:600
- 1443: restart with fault fail-load
- 1623: restart with fault fail-load
- 1624: restart

## Memory and frame rate (sampled every 30 s)

- Chrome resident memory: first sample 1680 MB, last 1784 MB, max 1938 MB; mean first 10 min 1729 MB vs last 10 min 1754 MB.
- JS heap: 19 -> 50 MB (max 61; includes the harness's own diagnostic buffers of the current run).
- Frame rate over 10 s windows: median 17.1 fps (0 only immediately after scripted restarts).

## Camera runs

| Run | Frames | fps | Primary p95 ms | Capture-to-render p95 ms | Dispatches | Results | Timeouts | Load failures | Confirms | Vetoes | Client restarts | Note |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 0 | 1792 | 16.1 | 83 | 105 | 7 | 7 | 0 | 0 | 4 | 0 | 0 | primary cost p95 119 > 95 ms (baseline +25%) |
| 1 | 749 | 15.5 | 88 | 107 | 13 | 13 | 0 | 0 | 9 | 0 | 0 | primary cost p95 114 > 110 ms (baseline +25%) |
| 2 | 3 | 3.0 | 162 | 176 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| 3 | 241 | 16.1 | 72 | 95 | 7 | 7 | 0 | 0 | 3 | 0 | 0 |  |
| 4 | 751 | 17.0 | 68 | 92 | 28 | 28 | 0 | 0 | 36 | 0 | 0 |  |
| 5 | 0 | – | – | – | – | – | – | – | – | – | – | immediate scripted restart |
| 6 | 2192 | 16.3 | 76 | 99 | 72 | 72 | 0 | 0 | 80 | 2 | 0 |  |
| 7 | 3045 | 17.1 | 66 | 92 | 54 | 54 | 0 | 0 | 68 | 0 | 0 | primary cost p95 93 > 83 ms (baseline +25%) |
| 8 | 0 | – | – | – | – | – | – | – | – | – | – | immediate scripted restart |
| 9 | 3012 | 17.0 | 68 | 92 | 2 | 0 | 2 | 0 | 0 | 0 | 0 |  |
| 10 | 3035 | 17.1 | 66 | 91 | 2 | 0 | 2 | 0 | 0 | 0 | 0 |  |
| 11 | 0 | – | – | – | – | – | – | – | – | – | – | immediate scripted restart |
| 12 | 3066 | 17.3 | 65 | 90 | 0 | 0 | 0 | 1 | 0 | 0 | 0 |  |
| 13 | 0 | – | – | – | – | – | – | – | – | – | – | immediate scripted restart |
| 14 | 3163 | 17.9 | 62 | 88 | 79 | 79 | 0 | 0 | 127 | 0 | 0 |  |

## Findings

- 15 camera starts/stops, 3 background/foreground transitions, 1 camera interruption (app reported 'Camera disconnected'; resumed on restart), 0 page errors, 0 uncaught errors.
- Injected 600 ms reply delays: 2 timeouts per run, late replies discarded, model then disabled for the session (strike rule); injected load failure: one failure recorded, primary unaffected.
- Injected worker crash in THIS run did not fire (the `setTimeout(throw)` fault does not reach the client from a module worker); replaced by a worker kill (`self.close()`), verified separately (bench/results/2026-12-10-resources).
- Memory: +25 MB (1.5%) between the first and last 10 minutes, within run-to-run variation; no sustained leak shown at this duration. A phone run is still required.
- Some relative-budget suspensions in runs 0-1 coincide with other benchmarks running on the same 2 cores (contention from the test bench itself).
- Phone harness: the same page (`/dev/live-harness.html?ms=0&sw=...`) runs on a phone's Chrome against the dev server (see HANDOVER-phase4.md); no phone was available here.
