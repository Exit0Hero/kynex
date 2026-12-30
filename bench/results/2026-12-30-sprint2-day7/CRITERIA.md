# Sprint 2 Day 7: regression, integration and safety assessment, frozen criteria (30 Dec 2026, before any Day 7 run)

Owner's Day 7 direction (30 Dec). Tree under test: the Sprint 2 branch head after Day 6 (f30c0750) plus Day 7 bench
scripts only. Baseline: Sprint 1, tag `sprint-1-baseline-2026-12-30` (471ffd50), reference outputs outside the repository
(`baselines/sprint-1-471ffd50`). **Kept as they are:** both failed rules (D5-1 loss recovery, D6-2 p95), the closed
segmentation candidate (not reopened), the angle-error limits (1.7 deg median, 7.5 deg p95; not widened), the
assessment module's design, H11 open.

## Evidence tiers (every number in the report carries one)
SIMULATED (synthetic generator, known truth) / RECORDED VIDEO (65 development clips, hand counts; the 8 locked clips are
exposed, SPLITS.md) / PHYSICAL (live phone, owner present) / CLINICAL (against a goniometer or physiotherapist). **No
PHYSICAL or CLINICAL test has been run in Sprint 2; none may be reported as passed.**

## Features judged (all off for patients today)
| Short | Switch | Built | Test link |
|---|---|---|---|
| IA | identityAnchor (sideways) | Sprint 2 Days 2-3 | ?camia=1 |
| WR | wholeRepIdentity | Sprint 1 (29 Dec) | ?camwr=1 (on for test accounts) |
| LR | limbSwapRestore + Day 4 anchor check | Sprint 1 H13, Sprint 2 Day 4 | ?camlr=1 |
| RR | reacquiredReference | Sprint 1 (28 Dec) | ?camrr=1 |
| SU | sideModeUnassessed | Sprint 1 (28 Dec) | ?camsu=1 |
| CR | calfStandingReference | 27 Dec | ?camcr=1 |
| DL | displayLegIdentity (drawing only) | 28 Dec | on for test accounts |
| AE | weekly assessment module | Sprint 2 Day 6 | not wired |
Closed candidates are listed as NO-GO without re-running: loss recovery (D5, 2 attempts), post-interruption segmentation
(D5b), hardened re-acquisition, hybrid detector, detector identity hold, formNeedsSight.

## Runs
1. **Sprint 1 frozen regression** (`bench/baselines/sprint-1/regression.sh`): 12 of 12 identical.
2. **Sprint 2 suites, re-run on the final tree:** unit tests (`pnpm check`); contamination on composites (WR on/off);
   identity scorecard for IA; injected losses (WR); interruption matrix (16 combinations of IA, WR, LR, RR); gap sweep
   (off, WR, RR, WR+RR); left/right swap set (LR off/on, arms and legs); 2,160 synthetic (off, LR, WR); assessment study;
   H11 measurement. Each must reproduce its committed Day 1-6 result exactly (or the difference is reported and explained).
3. **Combinations on the 65 real clips (RECORDED VIDEO):** all 16 combinations of IA, WR, LR, RR, plus SU and CR alone:
   exact counts of 36, total count error, false reps on the no-exercise clips, reps that change side or are discarded.
4. **Repeatability and minimum detectable change (SIMULATED, new, `bench/sprint-2/repeatability.ts`):** for squat and
   shoulder abduction (alternating), every disturbance set, normal speed, 15 and 30 fps, 40 pairs of sessions (seeds
   201-240 and 301-340) of the protocol (3 trials per side). Per session and side: measurement error of the peak median
   (measured minus the generator's truth over the same reps). Test-retest of that error: SEM = SD(difference)/sqrt 2;
   MDC95 = 1.96 x sqrt 2 x SEM. Also the **false-change rate**: share of same-truth pairs that `compareToBaseline`'s
   rule (|difference| > combined band) would call "beyond uncertainty". **Rule R-1: false-change rate at most 5 %** per
   exercise (the band is meant as 95 %). If it fails it is recorded, and the band is **not** changed (Sprint 3).
   Limitation stated in the report: this is measurement noise only; real minimum detectable change also contains the
   person's day-to-day variation and needs a physical test-retest study.
5. **Limited range (UNIT, rule L-1):** a limited-range session (squat to 40 deg flexion, arm raise to 90 deg) is
   measured (trials with an active range, `reachedTarget` false); no record, summary, trial or comparison field states
   correctness or safety (no field named or valued correct / safe / good / normal / pass / score); the comparison's only
   verdicts stay "beyond-uncertainty", "within-uncertainty", "not-comparable".

## Scorecard
One table: measure, tier, Sprint 1 baseline, acceptance target (as frozen in the plan or day criteria), achieved,
improvement % and pass / fail / pending. Improvement % = (baseline - achieved) / baseline for "lower is better", the
reverse for "higher is better"; "n/a" when the baseline is 0 or the measure is new.

## GO / NO-GO rule (per feature)
- **GO for patients:** every SIMULATED and RECORDED VIDEO rule passed, no safety regression in any combination, **and**
  its PHYSICAL test passed (plus CLINICAL where it reports degrees). No feature can meet this today.
- **GO for test accounts only:** all SIMULATED and RECORDED VIDEO rules passed, no regression in any combination; the
  physical test still pending.
- **NO-GO:** any frozen rule failed, or a combination shows a safety regression (an invented rep, a rep counted across
  an obstruction or a person change, a new false warning).
The owner decides; nothing is switched on by this report. H11 stays open until RR passes independent physical validation.
