# Once-a-second 40 ms stall from the picture-quality check (frozen 25 Dec 2026)

## Finding (PHYSICAL diagnostics, owner phone, 24 Dec main-thread squat runs 16:02 and 16:04)

Camera to drawn skeleton: 88 / 121 ms (median / p95). Per frame, the parts are:
- capture → model start: 27 / 51 ms (camera presentation 21 ms, scheduling 9 ms);
- model: 54 / 63 ms;
- our processing (`onFrameMs`): **1.9 ms median, but 41–43 ms on 1 frame in 20**.

The slow frames come exactly once a second (intervals 1000–1075 ms), with or without diagnostics events. In
`ExerciseRun.tsx` the FIX-02 picture-quality advice runs once a second inside the frame callback:
`drawImage(video → 160 × 120 canvas)` then `getImageData`. That makes the browser copy the whole 960 × 1280 camera frame
from the GPU to the CPU, synchronously, between two model runs. It delays that frame's drawing and the next inference.
Every patient has this, not only diagnostics users. (The diagnostics-only "luma" read is on its own timer and is
diagnostics only.)

## Change

Behind a new switch `asyncQuality` ("AQ"): on by default for test accounts only, off for real patients.
- The quality copy is made by `createImageBitmap(video, { resizeWidth: 160, resizeHeight: 120 })`. That is
  asynchronous, so the GPU shrinks it off the frame path. Only the small copy is read back.
- The report is computed by the same `assessQuality` / `greyOf` code, still at most once a second, with at most one
  copy pending.
- Quality advice is unchanged in content. It may arrive one or two frames later (advice only).

## Frozen acceptance

- **QS-1 (UNIT):** the same pixels give the same quality report on both paths (shared code). At most once a second,
  never two copies pending, errors swallowed, nothing after stop.
- **QS-2 (INTEGRATION, laptop, real app, fake camera):** quality advice still appears, counts and rep results are
  identical with the switch on and off, and no page errors.
- **QS-3 (PHYSICAL, before any patient default):** on the phone, `onFrameMs` p95 at most 10 ms (from 41–43), and camera
  → drawn p95 lower than 121 ms by at least 10 ms, with the median not worse. Counting unchanged. This needs one short
  test-account session (10 squats, `?camdiag=1`), which can go with the next recording day.

## Result (25 Dec 2026)

- **QS-1 pass (UNIT):** 3 tests. The report equals the synchronous path's report for the same pixels. At most one copy
  a second, never two pending. Errors swallowed. Nothing reported after stop.
- **QS-2 pass (INTEGRATION):** real built app, test account, fake camera, headless Chrome with GPU, switch on (test
  default) against off.
  - Normal squat video: 7 reps both ways, with identical classifications. `onFrameMs` p95 0.8 ms on against 1.3 off.
    The laptop is fast, so the stall barely shows here.
  - Darkened video: the "A little dark" advice is shown both ways (5–8 s of 50). Reps: 4 and 4, then 4 and 4 on two
    repeats. A first pair gave 4 on against 2 off; the repeats show this was run-to-run noise on the old path with the
    darkened video.
  - No page errors.
  - Full check: 41 + 1250 + 598 + 222 tests pass.
- **QS-3 (PHYSICAL): not yet run.** On for test accounts only. Off for real patients until a short phone session
  confirms the stall is gone.
