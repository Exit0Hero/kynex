# Sprint 3 Day 3: shoulder accuracy and camera perspective (criteria frozen before any Day 3 measurement or code)

Rows S3-4 and S3-5 of `docs/sprint-3/ACCEPTANCE-CRITERIA.md`, made exact here without changing them. Tier: SIMULATED
(synthetic generator `bench/src/synthetic.ts`, existing error models only: AR(1) landmark noise with depth twice as
noisy, depth spikes, irregular frame timing, occlusion with visibility drop and drift). No new error size is invented.
Patient pipeline as in the Sprint 2 assessment study: `PoseSmoother({ keepUnsmoothed })`, `peakRefinement`, rep peaks
matched to generator truth (`matchReps`). Seeds **501-540** (coverage seeds, never used for tuning).

## Generator additions (bench only; default identical)
- `components` mask on the perturbations: which parts of each disturbance are applied. Every random draw is still made
  in the same order, so masked runs use the same random numbers (common random numbers) and an unmasked run is
  byte-identical to today (checked by test; G4 and both regressions identical).
- `turn` (body turn, degrees) and `cameraHeight` ("low" 0.3 m, "waist" 1.0 m, "high" 1.9 m, camera 2.5 m away, body
  centre 1.0 m): the skeleton is rotated about the camera's horizontal axis by the camera pitch before the
  disturbances, so depth noise falls along the camera's own depth axis. Orthographic image (no lens perspective):
  stated as a limit.

## S3-4: arm raise error breakdown
Data: shoulder abduction, alternating and left-only, 3 speeds, 15 and 30 fps, the "combined" disturbance set, seeds
501-540. Components (exhaustive):
- **depth**: depth (z) noise on every joint and depth spikes;
- **shoulder-centre drift**: x/y noise on both shoulders and both hips (the joints that define the arm's reference
  axis in `armElevation`);
- **hidden joints**: occlusion windows (visibility drop and drift);
- **other**: x/y noise on every other joint, image-plane noise and irregular frame timing.
Measure: mean squared peak error of matched reps. Excess of a component = its MSE (only that component on) minus the
clean MSE (all off). Share = excess / sum of excesses.

| Rule | Pass when |
|---|---|
| S3-4a breakdown | sum of the four excesses within 10 % of the excess with all on (the combined set) |
| S3-4b fix decision | a Day 3 fix is attempted only if one component's share is over 50 %. If that component is **hidden joints**, no Day 3 engine fix is made: it is the subject of Day 4 (S3-6, S3-7), whose frozen rules already cover it, and attempting it twice under two rules is not allowed. A depth or shoulder-centre fix would be judged under S3-4's fix rule: arm raise p95 at 15 and 30 fps below the baseline measured here, squat p95 not worse, counts unchanged, behind a switch that is off |

Also reported (not judged): median / p95 per component and per frame rate; the same breakdown on the "occlusion" set.

## S3-5: camera perspective
Data: squat, shoulder abduction (alternating), marching; body turn 0, 15, 30, 45, 60, 75, 90 deg; camera heights low,
waist, high; "noise" and "combined" sets; normal speed; 15 and 30 fps; seeds 501-520.
Reference cell per exercise: its intended view (front 0 deg; side exercises 90 deg), waist height.

| Rule | Pass when |
|---|---|
| S3-5a limits | for every exercise, a view limit is reported: the body turns (contiguous with the intended view) at which, at all three heights and in both sets, (i) the p95 peak error is at most the reference cell's p95 + 2.0 deg and (ii) reps found are at least 90 % of the reference cell's. Turns where the tracker's own view gate refuses are reported as "refused by the view gate" |
| S3-5b protocol | the weekly assessment refuses a session whose body turn is outside its exercise's limit (unit test: inside accepted, outside marked not usable with a reason naming the view limit); exercises without a measured limit are unchanged |

Plus G1, G2 (identical with every switch off), G3 `pnpm check`, G5 nothing on for patients.
At most two attempts per rule; a failed rule is recorded and kept. Real camera heights and turns: PENDING (physical).
