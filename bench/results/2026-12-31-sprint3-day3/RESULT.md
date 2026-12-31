# Sprint 3 Day 3 result: shoulder accuracy and camera perspective

Criteria: `CRITERIA.md` (frozen in 2f5eda53 before any measurement). Tier: SIMULATED, seeds 501-540 / 501-520. Not
clinical; real camera turns and heights are PENDING (physical).

## S3-4: arm raise error breakdown (`arm-breakdown-combined.md`, `arm-breakdown-occlusion.md`)
"Combined" set, 2 sidedness x 3 speeds x 2 frame rates x 40 seeds, about 3,200 matched reps per variant:

| Part of the error | p95 alone | share of the extra error |
|---|---|---|
| hidden joints (arm partly hidden, its points drifting) | 17.7 deg | **78.3 %** |
| shoulder-centre drift (shoulder and hip points wobbling) | 5.0 deg | 11.3 % |
| other (elbow/wrist wobble, image noise, frame timing) | 4.4 deg | 8.7 % |
| depth (distance-from-camera noise and spikes) | 2.0 deg | 1.7 % |
| everything together | 17.1 deg (median 3.1) | |

- **S3-4a FAIL (kept).** The four parts add up to 13.5 % more than the total (limit 10 %): the sources overlap (a hidden
  arm that is also noisy is not twice as wrong). On the "occlusion" set (reported, not judged) the gap is 8.0 %. No
  second attempt: changing the method after seeing the result (for example to an attribution that always adds up)
  would be fitting the rule to the data.
- **S3-4b: no Day 3 fix, as frozen.** Hidden joints carry over 50 % of the error, so by the frozen rule the fix belongs
  to Day 4 (S3-6, S3-7: partly seen movements get a wider band or are left out). Depth, which the plan suspected, is
  only 1.7 %. Shoulder-centre drift is the largest part of the typical (median) error, not of the tail.
- Correction to an earlier figure: the "about 11 deg" arm raise p95 in the plan is an average over all six disturbance
  sets; with the arm partly hidden it is about 17 deg.

## S3-5: camera perspective (`view-sweep.md`, `view-sweep.json`)
3 exercises x 7 body turns x 3 camera heights x 2 sets x 2 frame rates x 20 seeds (5,040 sequences).

| Exercise | View limit (body turn) | What breaks beyond it |
|---|---|---|
| Squat | 0-45 deg | at 60 deg p95 up to 13.3 deg and 86-93 % of reps found |
| Arm raise | 0-30 deg | at 45 deg p95 7.7 deg vs 4.6 at the front (more than +2); at 60 deg 1-12 % of raises found; 75-90 refused by the view gate |
| Marching | 0-45 deg | at 60 deg 1-14 % of steps found; 75-90 refused |

- Camera height (0.3, 1.0, 1.9 m) changed p95 by at most about 2 deg inside these limits.
- **S3-5a pass**: a limit for every exercise. **S3-5b pass**: `VIEW_LIMITS` and `viewLimitReason` in
  `assessment/measure.ts`; a session outside the limit is marked not usable with a reason naming the limit, so a weekly
  comparison becomes "not comparable"; exercises without a measured limit are unchanged (unit test).
- Limits of the sweep: orthographic image (no lens perspective); the generator's arms move only sideways; the
  error model is the existing one, not real camera error. The squat side view (75-90 deg) also measures well but is
  not contiguous with the front view, so it is not in the limit.

## Generator additions (bench only)
`components` mask, `turn` and `cameraHeight` in `bench/src/synthetic.ts`. Unmasked output checked byte-identical to the
previous generator on 432 sequences (3 exercises x 8 disturbance sets x 2 frame rates x 3 seeds x 3 speeds), also with
every component on, waist height and turn 0.

## Checks
- `pnpm check` exit 0: engine 1332 pass, web 895, api 487, frozen engine 41.
- G1 Sprint 1 regression: 12 of 12 identical (65 clips 28/36, error 24). G2 Sprint 2 suites: 25 of 25 identical.
