# Sprint 3 Day 2: episodes into the assessment engine (criteria frozen before any Day 2 code)

Row S3-3 (L-2) of `docs/sprint-3/ACCEPTANCE-CRITERIA.md` and of `bench/results/2026-12-30-sprint3-day1/CRITERIA.md`,
made exact here without changing its meaning, plus the two Day 2 plan items (`docs/sprint-3/SPRINT-3-PLAN.md`) that the
row does not cover. Tier: UNIT on synthetic poses (`test/synthetic.ts`), 30 fps, clean. Nothing here is clinical.

## Design
- The assessment engine gets a second, separate way in: trials from movement episodes (switch `measurementEpisodes`
  on), counted, partial, small and uncounted alike, each carrying the episode's "reached counting target" fact.
- The existing way in (`trialsFrom` counted reps) is not changed: every Sprint 2 assessment test and the L-1
  limitation test stay as they are (L-1 stays recorded as failed).
- Episodes that are "not measurable" never become trials; the summary says how many there were and why.
- No correctness, safety, "good" or "normal" wording anywhere in trials, records or comparisons.

## Rules
| Rule | Data | Pass when |
|---|---|---|
| S3-3 (L-2) | squat 5 reps to 40 and to 50 deg knee bend; arm raise 6 alternating reps to 80 and to 90 deg (the Day 7 sessions of `test/assessment.test.ts`) | for every case and every side moved: at least 3 trials from episodes; every trial has "reached counting target: no" and an active range within 7.5 deg of the commanded movement; the L-1 wording check (trials, baseline record and comparison) finds nothing; comparison verdicts only beyond / within uncertainty or not comparable |
| D2-1 honest band | squat 10, 15, 20, 30, 40 deg; arm raise 20, 30, 50, 70 deg; 3 movements each | every trial of a movement of 10 deg or more has |active range - commanded| at most its side summary's uncertainty half-width; movements under 10 deg reported, not judged |
| D2-2 still | 60 s standing still, clean, squat and arm raise | 0 trials from episodes |
| D2-3 unchanged | existing tests, G1, G2 | `trialsFrom` and every Sprint 2 assessment test unchanged; Sprint 1 regression 12/12 and Sprint 2 suites 25/25 identical |

At most two attempts per rule; a failed rule is recorded and kept. The still-arm failure under disturbance (S3-2b) is
already recorded and is not re-judged here. Real restricted movement: PENDING (physical).
