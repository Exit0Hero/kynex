# Sprint 3 Day 1: measurement stream and movement episodes: result (30 Dec 2026)

Criteria frozen before code: `CRITERIA.md` (commit 3a8892d8). Code: `lib/motion-experimental/src/measurement/episodes.ts`
and a read-only hook in `tracker.ts` (switch `measurementEpisodes`, **off by default, off for patients**). Unit tests:
`lib/motion-experimental/test/measurement.test.ts` (7). Study: `bench/sprint-3/episodes-study.ts`. Evidence: SIMULATED
and RECORDED VIDEO; **physical confirmation on real restricted movement: PENDING**.

## What it does
For every processed frame, the tracker's own angle (or "not measured" and why: placing, calibrating, not visible, wrong
view, identity doubt, no value) goes into a measurement stream. A separate episode finder, which never reads the rep
counter, finds each movement from the person's resting value and reports its start, peak, end, start value, peak value
and active range, whether it reached the counting target (a fact, not a judgement), and which counting record it overlaps
(counted, partial, unconfirmed, small). Movements far below the counting threshold are measured when reliable; smaller
or unreliable ones are counted, never given invented values.

## Scorecard (validation seeds 501-540 decide; development seeds 101-140 in `episodes-dev-*.md`)
| Rule | Required | Result | Verdict |
|---|---|---|---|
| D-1 / G5 | switch off: outputs identical; default off | unit test: identical with and without (minus the new field); default off | pass |
| S3-1 | with the switch on, counting unchanged | 65 clips 28/36, error 24, clip results byte-identical to the Sprint 1 baseline; 2,160 synthetic ALL row identical | pass |
| S3-2a | movements of 10 deg or more found, at least 95 % | **98.7 %** of 12,480 (squat 10 deg: 83.8 %; squat 15 deg: 99.4 %; 20 deg and above: 99.9-100 %) | pass |
| S3-2c | active-range error median at most 1.7, p95 at most 7.5 deg | **1.02 / 5.25 deg** (squat 10 deg alone: p95 8.70) | pass |
| S3-2b (doubt, loss) | 0 measured episodes over doubted or lost movement | **0 of 720** (with the doubt flag applied after the smoother, see H18) | pass |
| S3-2b (still) | at most 1 measured episode per 10 minutes | **6.50 per 10 min: FAIL**. Squat: 0 on every set except combined (1.41). Arm hanging still: noise 5.2, spikes 13.3, irregular 7.9, occlusion 5.2, combined 43.6; clean 0 | **fail** |
| S3-3 (L-2) | assessment measures 40 deg squat and 80 deg arm raise from episodes | not done yet (Day 2) | pending |

## Attempts (two allowed, both used on the still-arm rule)
1. **Attempt 1 (kept):** noise floor = median of 1-second window SDs (was the 20th percentile); episode peak from the
   tracker's own unsmoothed angle with its rep-peak refinement method. Fixed accuracy (median 2.15 to 1.04 deg on
   development seeds) and, with the flag applied after the smoother, doubt and loss (360 to 0). Still arm unchanged.
2. **Attempt 2 (rejected):** in addition, a movement had to exceed the largest swing seen while still in the last 60 s,
   after at least 2 s of stillness. Still arm 6.5 to 2.3 per 10 min (still failing) and detection fell to 75 %
   (first movements lost). Undone. Results kept: `episodes-dev-attempt2-rejected.md`.

## Why the still arm fails (measured, development seeds)
With jitter, a hanging arm's angle sits near 0 deg but occasionally swings to about 11-12 deg for half a second: the
typical wobble (SD 1.1-2.1 deg) stays under the 2 deg floor, so the reliable size stays at 6 deg while rare swings
exceed it. The squat does not show this. Consequence: with this rule set, small arm-raise episodes on a noisy camera
can include false movements; **the switch stays off** and a report must not show arm episodes as measured until this
rule passes. Next step (needs the owner's go-ahead to reopen with new frozen criteria): per-exercise stillness
calibration in the baseline session (the patient stands still for a few seconds first, which the planned baseline flow
already asks for) so the reliable size comes from the person's own stillness, measured before any movement.

## Findings
- **H18 (new safety item):** the measurement smoother drops the identity-doubt flag, in the app and in the bench, so the
  Sprint 2 whole-rep check (test accounts) never saw doubted frames, and the measurement stream would measure through a
  doubt. Patients are not affected (the flag is only set when the test switch is on). Fix proposed, not made: it
  changes frozen whole-rep-on regression rows and needs approval.
- The episode finder resets its resting value after any doubt or loss (found by the unit test, fixed before the study).

## Regressions
See the commit message for the final numbers of the Sprint 1 regression (12), Sprint 2 suites (25) and `pnpm check`.
