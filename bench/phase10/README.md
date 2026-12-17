# Phase 10 squat tracking

The supplied edited demo shows hands moving forward during a squat and a stance prompt at 17–19 seconds. The demo is a visual reference only. The tests use generated poses. No video, inferred demo landmarks or training data are included.

The independent recogniser accepts balanced forward arms. Its stanceToShoulderRatio is the median of up to 15 recent visible ankle-width to shoulder-width ratios in the image. It needs three stable samples and a frontal view. It is withheld for visibility gaps. It describes projected width and does not recommend stance, infer quality or decide progression.

DisplaySmoother drops hidden, suspect and offscreen points and clears their drawing history. Measurement smoothing is unchanged.

The default squat still requires a front view. In a test patient account with the experimental engine, set `sessionStorage.setItem("kynex-squat-view","side")` before opening the exercise. Remove the key to restore the default on the next run. Both legs must remain visible. Front-only checks are marked unassessed and the overall exercise quality is suppressed. The existing numeric per-rep quality field remains in the saved schema and should not be interpreted as a validated form score. No automatic angle switching, exercise progression or clinical advice was added.

## Checks from repository root on Node 24

- Run `node --test bench/phase10/tracking.test.mjs` for diagnostic, view and display checks.
- Run `node bench/phase10/compare.mjs` with optional paths to movement-pattern.ts and filters.ts from c0a9866. Across five sample rates, four rotations and three arm styles, matching improved from 0 to 60 of 60. Both versions emitted zero labels on 60 arm controls. Residual drawing offsets on the first visible sample fell from 25 to zero in 25 boundary and visibility cases.
- Run `node bench/phase10/tracker.mjs` for the separate smoothed ExerciseTracker test. With matched views the front and side modes each counted exactly one rep in all 15 cycles. Mismatched views and arm-only controls counted zero. Side mode emitted no form faults and marked both checks unassessed.

These tests isolate downstream logic. Verify the app, camera inference, bystanders, near-side occlusion, real squat depth, overlay latency and false feedback on consented phone recordings before rollout.
