# Phase 12 camera reliability

The experimental tracker ignores nonmonotonic timestamps, ends broken holds at the last observed in-zone sample and restarts after reacquisition. Visible samples outside the target and explicit missing frames do not earn hold time. Consecutive samples retain the 200 ms credit cap. Camera stalls cannot complete initial setup or supply a neutral baseline. The outer worker timeout now allows the model's 15-second first-frame compilation budget. The normal worker's own two-second timeout is unchanged.

The correction replay buffer only stages frames while counting for an exercise with form rules. It separates sessions of tracking after lost frames, pauses, rest, camera geometry changes and reacquisition. Open reviews retain their images until release. This change does not disable separately authorised session recording.

Floor recognition runs alongside the existing diagnostics and replay. Both legs and shoulders must be visible from the side. A stable neutral start, sustained movement, supported peak and return are required. Width, angle and timing cutoffs are engineering heuristics. No new coaching, automatic exercise changes or patient scoring are enabled. The diagnostic rules cover 15 of 25 catalogue patterns.

## Verification from repository root using Node 24

- Run `node --test --test-concurrency=2 artifacts/web/src/lib/*.test.ts bench/phase*/*.test.mjs`. The targeted workspace subset included 172 tests. A complete checkout can include additional tests.
- Run `node bench/phase3/stress.mjs`, `node bench/phase4/compare.mjs`, `node bench/phase5/verify-pdf.mjs` (Poppler required), and `node bench/phase10/tracker.mjs`.
- The first six timing regressions all failed before the fix. A two-second hold previously ended at 8 s after a six-second gap. It now ends at 2 s.
- Across synthetic glute bridges and straight-leg raises, 54/54 clean sequences matched, as did 53/54 perturbed sequences. One 201 ms interruption caused an abstention. All 36 noisy negative controls stayed silent. Seed 12819 adds 3.5% frame drops and Gaussian image and world noise. The separate prescribed tracker counted 12/12 clean floor sequences with placement and smoothing enabled.
- In a simulated minute at 30 fps with 30 seconds active, the review buffer staged 900 of 1800 poses. This is a work-count check, not a battery or latency measurement.

No real camera inference, clinical validation, full browser build or physical phone test was performed. Next check real near-side occlusion, pose swaps, bent support knees, chair movements, slow phones and background/foreground changes using permission-cleared recordings. Keep the experimental test-account gate until verified.
