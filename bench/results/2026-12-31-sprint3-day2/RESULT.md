# Sprint 3 Day 2 result: episodes into the assessment engine

Criteria: `CRITERIA.md` (frozen in 5559c02c before code). Tier: UNIT on synthetic poses, 30 fps, clean. Not clinical.

## What changed
- `lib/motion-experimental/src/assessment/measure.ts`: new `trialsFromEpisodes(episodes)`. Every measured movement
  episode (counted, partial, small or uncounted) becomes an assessment trial with the episode's resting value as its
  start, its peak and active range, its "reached counting target" fact and its links to counting records. Episodes
  that are not measurable give no trial and are counted by reason. `trialsFrom` (counted reps) is unchanged.
- `test/assessment-episodes.test.ts`: rules S3-3, D2-1, D2-2 and the not-measurable / link check.
- Only reachable with switch `measurementEpisodes` on (off by default). Nothing in the app calls it.

## Rules (first attempt, no second attempt used)
| Rule | Result | Verdict |
|---|---|---|
| S3-3 (L-2) | 40 and 50 deg squat, 80 and 90 deg arm raise (each side): at least 3 trials each, all "reached counting target: no", active range within 7.5 deg of the movement; wording check on trials, record and comparison empty; verdicts only beyond / within uncertainty or not comparable | pass |
| D2-1 honest band | squat 10, 15, 20, 30, 40 and arm raise 20, 30, 50, 70: 3 / 6 trials each, every active range equal to the movement to 0.1 deg, inside the 7.5 deg band | pass |
| D2-2 still | 60 s still, squat and arm raise: 0 trials | pass |
| D2-3 unchanged | `trialsFrom` untouched; all Sprint 2 assessment tests and the L-1 limitation test unchanged and passing; G1 / G2 below | pass |

L-1 stays recorded as failed: counted reps alone still give no trial below half the target (that test is kept).

## Honest limits
- Clean synthetic poses only, so D2-1's exact ranges show the path is wired correctly, not real-world accuracy. Accuracy
  under noise, spikes and irregular timing is Day 1's S3-2c (median 1.02, p95 5.25 deg, seeds 501-540).
- The arm still-person failure under camera disturbance (S3-2b, 6.5 false movements per 10 min) carries into the
  assessment: on a disturbed still arm, false trials would appear. Measurement stays off for patients until that is
  solved under new frozen criteria.
- Episode trials carry no body-turn value yet (`turnAtPeak` null), so the view check uses the calibration's turn.
  Day 3 (perspective) and Day 4 (occlusion classes) refine this.
- Real restricted movement: PENDING (physical, needs volunteers or patients with consent).

## Checks
- `pnpm check` exit 0: engine 1331 pass, web 895, api 487, frozen engine 41.
- G1 Sprint 1 regression: 12 of 12 identical (65 clips 28/36, error 24).
- G2 Sprint 2 suites: 25 of 25 identical.
