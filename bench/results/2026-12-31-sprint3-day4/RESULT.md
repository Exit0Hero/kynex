# Sprint 3 Day 4 result: occlusion-aware measurement, exercise bands, report data

Criteria: `CRITERIA.md` (frozen in 32aab689 before code). Tier: SIMULATED and UNIT. Nothing is on for anyone:
everything here needs switch `measurementEpisodes` (off for patients and test accounts; test link `?camme=1` only).
No view limit or band is a clinical threshold; all carry `tier: SIMULATED` and `clinicallyValidated: false`.

## Owner's additions (31 Dec)
| Rule | What was done | Verdict |
|---|---|---|
| O-1 one pipeline | Body turn at the peak, per-frame lowest required-joint visibility and confidence are taken inside `ExerciseTracker` (its own turn and the frame's own visibility) and carried on each episode (`visibility`, `turnAtPeak`, `confidence`, `reliable`, `exclusions`). No second camera, model or angle calculation. View limits moved to `measurement/view-limits.ts`, shared by tracker and assessment | pass |
| O-2 report data | Saved exercise result carries an optional `measurement` block (API `MeasurementBlock` / `MeasuredEpisode`, DB column `session_exercises.measurement`, migration 0021). Only built with the switch on (`artifacts/web/src/lib/measurement-report.ts`); camera results only; old payloads give an unchanged report; a block claiming clinical validation is refused (400). Report screen unchanged (needs mockups and approval, D-055) | pass (unit + API round trip) |
| O-3 excluded from comparisons | Unreliable episodes (not fully seen, outside the view limit, not measured) never become assessment trials, so no weekly comparison uses them; counted by reason | pass (unit) |
| O-4 live screen unchanged | No live text, cue, voice or overlay added; existing coverage tests unchanged | pass |
| O-5 labels | View limits and bands labelled SIMULATED, not clinically validated (test) | pass |
| O-6 | S3-4a stays FAILED; occlusion error investigated below; 7.5 deg benchmark unchanged | done |

## S3-7 bands (`occlusion-study.md`): PASS
Set on development seeds 101-140, judged on 501-540 (all six sets, fully seen, front view):

| Exercise | Band | Validation p95 | Covered |
|---|---|---|---|
| Squat | 6.5 deg | 6.07 | 96.1 % |
| Arm raise | 6.5 deg | 5.92 | 96.6 % |
| Marching | 15.0 deg | 14.96 | 95.1 % |

Marching's band is wide because its error is high even on clean poses (p95 11.1 deg): a property of the hip-flexion
measure on the synthetic skeleton, recorded for follow-up, not hidden.

## S3-6 occlusion (`occlusion-study.md`): FAIL (kept)
- Every episode classed; **hidden episodes included: 0 of 903**.
- Included episodes beyond their band on the occlusion and combined sets: squat 8.1 %, arm raise 5.1 %, marching
  6.1 % (limit 5 %). The excess comes from the "combined" set (more noise plus spikes plus irregular timing: kept p95
  squat 8.5, arm 7.8, marching 17.2), not from hidden joints (occlusion set kept p95: squat 6.1, arm 5.2, marching
  14.7). One band per exercise, as frozen, is too narrow for the noisiest set. No second attempt today: a band per
  disturbance level cannot be known on a real camera, and widening the band after seeing the result is not allowed.

## Why the noisiest set fails (owner's follow-up, `noisy-investigation.md`; investigation only, S3-6 stays FAILED)
Combined set, seeds 501-540, each disturbance removed in turn with the same random numbers; frozen bands, the 5 % limit
unchanged, coverage held:

| Exercise | Kept beyond band, all on | Without depth noise and spikes | Coverage without depth |
|---|---|---|---|
| Squat | 12.6 % | **0.0 %** | 75.0 % (same as all on) |
| Arm raise | 8.7 % | **3.3 %** | 75.0 % |
| Marching | 8.8 % | **3.2 %** | 74.5 % |

Removing hidden joints, shoulder/hip wobble or limb wobble and timing leaves the rate above 5 %. Depth alone, with
nothing else, already gives squat 8.8 % and marching 5.0 %. **Cause: depth (distance-from-camera) noise and one-frame
depth spikes in the 3D joint positions.** No hidden joint position is invented anywhere. The candidate for a later
attempt, under its own frozen rule, is a guard that drops a one-frame depth jump from the episode's peak (the engine
already has a joint-jump guard for the image plane), judged by S3-6 with coverage not lower than today's.

## The occlusion-related arm error (owner's request)
- Arm raise, partly hidden at the peak: p95 17.3 deg (hidden class) against 5.9 deg fully seen. The visibility class
  finds them: on the occlusion set the kept arm raises have p95 **5.2 deg (was 17.7)**, keeping 480 of 640 (75 %).
- Cost: the squat's occlusion hides the feet, which its knee angle hardly uses (hidden squat p95 6.2, like fully seen),
  so 25 % of those squats are dropped without need. A per-joint rule (only the joints the metric uses) is the candidate
  for a later frozen attempt; not done today.
- Real occlusion: PENDING (recorded-video tier where hand marks exist; physical).

## Checks
- `pnpm check` exit 0: engine 1336 pass, web 900, api 487 (1 skipped as before), frozen engine 41.
- G1 Sprint 1 regression: 12 of 12 identical (65 clips 28/36, error 24). G2 Sprint 2 suites: 25 of 25 identical.
- Generated API code changes only add MeasurementBlock / MeasuredEpisode; DB migration 0021 adds one nullable column.
