# Sprint 3 Day 7: result and scorecard (method frozen first, 384d0e02)

**Summary.** Everything Sprint 3 built reproduces exactly and nothing older changed. Four rules stay failed: the
still-arm rule (S3-2b), the arm-raise error breakdown (S3-4a), the noisiest viewing conditions (S3-6) and marching's false
change (S3-8b). The parts that hold are good enough for engineering work on the **squat** in a clear view. Arm raise and
marching are not ready to be used for baselines or weekly comparison. **For patients every measurement item is NO-GO**
until C1, C2 and the owner's and physiotherapist's approval.

No engine, app or API code changed on Day 7. The suites reuse seeds 501-540, so they show the results are reproducible;
they are not fresh validation.

## Runs
| Run | Result | Tier |
|---|---|---|
| 12 Sprint 3 suite comparisons (`suites.md`) | all identical to the committed results | SIMULATED, RECORDED VIDEO |
| Sprint 1 regression, every new switch off (run on the Day 6 code) | every row identical | SIMULATED, RECORDED VIDEO |
| Sprint 2 suites, every new switch off (run on the Day 6 code) | 25 of 25 identical | same |
| `pnpm check` on 384d0e02 | exit 0, no failures | UNIT |
| Added time per frame (`frame-cost.md`) | 0.0026 ms, worst exercise (limit 0.5) | SIMULATED, laptop |

## Global rows
| Row | Result |
|---|---|
| G1, G2 | pass |
| G3 | local check passes; **GitHub CI PENDING** (it runs only on a pull request, and this branch has none) |
| G4 | pass, switch off and on: peak error 1.7 / 7.5 deg, reps found 98.8 %, false reps 0 |
| G5 | pass: every new switch is off by default (tested) |
| G6 | pass on the laptop; **phone time PENDING** (PHYSICAL) |

## Item scorecard
"GO" means engineering use only.

| Item | Rules | Verdict | Why |
|---|---|---|---|
| S3-1 measurement stream | pass | **GO** | counts unchanged with the switch on (28/36, error 24) |
| S3-2 movement episodes | a pass (98.7 %), **b FAIL**, c pass (1.02 / 5.25 deg) | **NO-GO** as an item | false movements while still: 6.50 per 10 min (limit 1). Almost all are the arm; the still squat is 0 on five sets and 1.41 on the combined set |
| S3-3 limited range measured | pass | **GO for squat, NO-GO for arm raise** | the arm raise rests on S3-2b. L-1 stays recorded as failed |
| S3-4 shoulder accuracy | **a FAIL** (overlap 13.5 %, limit 10 %), b not improved | **NO-GO** | hidden joints cause most of the error |
| S3-5 camera view limits | pass | **GO** | squat to 45 deg of body turn, arm raise 30, marching 45 |
| S3-6 occlusion | **FAIL**: squat 8.1 %, arm 5.1 %, marching 6.1 % beyond band (limit 5 %) | **NO-GO** in noisy, partly hidden views | hidden episodes were never included |
| S3-7 uncertainty bands | pass | **GO** | squat 6.5, arm raise 6.5, marching 15 deg |
| S3-8 repeatability | a, c, d pass; **b FAIL** (marching 5.9 %, limit 5 %) | **NO-GO** as an item | squat alone: 2.5 % false change. Arm raise: 2.0 %, but it rests on S3-2b |
| S3-9 personal baseline | pass | **GO for squat, NO-GO for arm raise and marching** | arm raise rests on S3-2b, marching on S3-8b |
| S3-10 series and timeline | pass | **GO** | 21.6 KB per minute (limit 30) |
| S3-11 recording rate | decided: angle every frame, skeleton 10 per second with its own timestamps | **GO** for the decision; battery **PENDING** | building it into the app is Sprint 4 |
| S3-12 clinical validation | none possible yet | **PENDING** | needs a physiotherapist, a goniometer and volunteers |

The "squat only" verdicts read S3-2b, S3-6 and S3-8b per exercise. They do not turn those rows into passes. They hold for
clear views only, because the squat also fails S3-6.

## Known limits
- Noisy arm raises can give 5 to 7 movements for 4 real ones, and one side read 42.1 deg for a true 50 while marked usable.
- All accuracy figures are from simulated people. No figure here has been compared with a goniometer.
- 13 web tests are older "to do" placeholders, unchanged by Sprint 3.

## Decisions for the owner
1. Whether to reopen the still-arm rule with new frozen criteria: learn each person's stillness during the baseline's
   standing-still step, before any movement. It is the likely way to unblock S3-8b and the arm raise and marching baselines.
2. Opening a draft pull request so GitHub CI runs (G3).
3. Booking the physiotherapist, goniometer and volunteers (C1, C2), and the phone time and battery test.
