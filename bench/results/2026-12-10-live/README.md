# Live secondary verification (P3.4 / P3.5), 10 Dec 2026

## What runs (implemented, executed)
The app's real camera hook (`useCamera`, pose.ts) with the experimental engine, in headless Chrome 158 whose fake
camera plays a development video in a loop (`artifacts/web/dev/live-harness.html`, driver `bench/live/run.mjs`):
camera -> MediaPipe Full (primary, CPU delegate on this GPU-less sandbox via a dev-build-only override) -> subject /
integrity / jump guard -> **SecondaryVerifier** -> smoothing -> onFrame. With `secondaryVerification` +
`secondaryLightning` the orchestrator dispatched **real MoveNet inferences in the persistent worker during the live
loop** (11-30 per 30 s run), on the exact camera frame the primary analysed (VideoFrame captured at dispatch to the
primary), with a person crop, and arbitration applied the verdicts live. Evidence tier: INTEGRATION (sandbox CPU, not
a phone). Data: Google's tfjs-models test videos (development-only); pose_squats is a 5 fps source repeated to 30 fps
and both videos loop, so frame-to-frame jumps at loop points and 5 fps steps are artefacts of the test input.

## Results (`live-runs.md`; offline veto rates `veto.md`)
1. **Primary latency protection works.** With default budgets (primary cost p95 <= 45 ms) the sandbox's CPU primary
   (55-80 ms) is over budget, so the orchestrator never dispatched ("primary cost p95 69 ms"): on a device this slow,
   verification stays off by itself. The live inference rows used a dev-only raised budget (150 ms).
2. **No measurable primary cost from Lightning** at 20-30 inferences per 30 s: fps 16.7-18.1 vs 16.9-17.9 off; primary
   p95 62-70 vs 62-72 ms; capture-to-render p95 88-94 vs 88-94 ms (run-to-run noise is about +-5 ms). Lightning
   inference in the loop: 83-93 ms median, p95 135-167 ms (two cores shared with the primary; 25 ms when alone).
3. **Thunder** costs 187-259 ms per inference here; in one run the orchestrator suspended it (frame-gap p95 102 ms >
   100 ms budget). Lightning is the right secondary for this device class.
4. **Failure safety:** with the model files removed, the load failed once, the model was disabled for the session, the
   primary ran normally (17.3 fps), no error surfaced. Client counters over all runs: 0 timeouts, 0 overlapping
   requests, 0 foreign/late replies, 0 worker restarts.
5. **Veto quality on real model output** (offline Monte Carlo, same models and code, `veto.md`): with the person crop,
   clean MediaPipe joints were disputed 0-0.23% of the time; injected limb errors of 0.35 torso were detected 75-98%
   (Lightning) / 92-99% (Thunder); 0.25 torso ~42-52%; shoulder/hip errors mostly not judged (subject check), which is
   the safe failure. Full-frame (no crop) Lightning is unusable on small subjects (73% no-subject on pose_1).
6. **Confirmations released guard holds** (17-51 per run): the secondary agreed with the primary on joints the guard
   had flagged, so they were shown again sooner. Vetoes live: 0-2 per run (clean video).

## IMPORTANT negative finding: the adaptive jump guard over-flags on real video
`jointJumpAdaptive` (P3.1) flagged a joint on 64-69% of live frames vs 22-25% for the Phase 2 guard (`jumpV1`) on the
same looping input. Offline on the same real landmarks (pose_1, MediaPipe Full): at a steady 30 fps v2 flags 1.7%
(v1 0%), but at the live loop's irregular ~17 fps v2 flags 33% (v1 0%). Cause: its lower minimum threshold (0.18
torso) is too tight for real motion at 50-60 ms frame intervals, and a held joint that keeps moving can neither
"return" nor be "steady", so it stays hidden up to 1 s. The synthetic benchmark (15/30 fps, smooth motion) did not
show this. **Do not enable jointJumpAdaptive for real use.** P3.1 used its two attempts; proposed fix for the next
round: scale the minimum threshold with the frame interval, release a held joint whose motion continues its
pre-flag trajectory, and require secondary confirmation before hiding at < 20 fps. As a verification trigger the
Phase 2 guard (`verifyV1`) dispatches less often (11-15 per 30 s) with the same safety.

Limits: sandbox CPU only, no phone, no thirty-minute run, short looping videos, MediaPipe is not ground truth.
