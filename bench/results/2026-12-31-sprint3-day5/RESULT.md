# Sprint 3 Day 5 result: repeatability, minimum detectable change, weekly verdicts

Criteria: `CRITERIA.md` (frozen in 0e62a553 before code). Tier: SIMULATED (synthetic people with an identical true
range in both sessions) and UNIT. Measurement noise only; a person's own day-to-day variation needs the real-person
test-retest study (C2, PENDING). Nothing is on for anyone: the verdicts are engine functions, not in the app.

## What was built
- `assessment/compare.ts`: `MDC95` table (SIMULATED, from development pairs) and `weeklyVerdicts(baseline, weeks)`,
  the five verdicts in the frozen order; each carries `label: "engineering estimate"`, `tier: "SIMULATED"`,
  `clinicallyValidated: false`, the numbers used and a plain reason. Inputs are measurement records only (adherence is
  not an input). `compareToBaseline` unchanged.
- `bench/sprint-3/repeatability.ts`: test-retest through the Day 2-4 path (reliable episodes only).
- `test/weekly-verdicts.test.ts`: five verdicts, labels, insufficient confidence, adherence.

## MDC95 (development pairs 201-220 vs 301-320, `repeatability-dev.md`), written into the engine
| Exercise | SEM | MDC95 (rounded up to 0.5) |
|---|---|---|
| Squat | 1.45 deg | **4.5 deg** |
| Arm raise | 8.26 deg | **23.0 deg** |
| Marching | 6.21 deg | **17.5 deg** |

## Rules (validation pairs 501-520 vs 521-540, `repeatability-val.md`)
| Rule | Result | Verdict |
|---|---|---|
| S3-8a SEM and MDC95, every exercise, full and limited | squat full 1.18 / limited 1.39 deg SEM; arm raise 11.63 / 1.96; marching 9.85 / 2.60 | pass |
| S3-8b false change at most 5 % per exercise | squat 2.5 %, arm raise 2.0 %, **marching 5.9 %** (full-range marching 11.9 %) | **FAIL (kept)** |
| S3-8c five verdicts, labels, no adherence input | unit tests 5 of 5 | pass |
| S3-8d no usable measurement = insufficient confidence | squat full 80 of 240 pairs (occlusion hides 2 of 4 squats, fewer than 3 left), arm full 36, marching full 25; never called a change | pass |

## Why the full-range arm raise and marching are poor (recorded, not tuned)
Their SEM is 5 to 6 times the limited-range value. Inspection of the episodes: while one arm (or leg) moves, the
resting one now and then shows a false 10-15 deg "movement" (the still-limb problem of S3-2b, recorded as failed on
Day 1). When few movements on that side are clearly seen, that false value pulls the side's median down, so two
identical sessions differ by tens of degrees. Consequences: the arm raise MDC95 (23 deg) and marching (17.5 deg) are
too wide to be useful for a full-range patient, and marching fails S3-8b. The fix is the still-limb rule (S3-2b),
which needs the owner's decision to reopen under new frozen criteria; no second attempt is made here.

## Checks
- `pnpm check` exit 0: engine 1341 pass (5 new), web 900, api 488, frozen engine 41; 0 failures.
- G1 Sprint 1 regression: 12 of 12 identical. G2 Sprint 2 suites: 25 of 25 identical (every switch off).
- Nothing new is on for anyone: the verdicts are engine functions not called by the app.
