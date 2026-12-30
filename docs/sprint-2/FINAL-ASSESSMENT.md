# Sprint 2 final assessment (Day 7, 30 Dec 2026)

Branch `feat/sprint-2-movement-intelligence`, draft PR #65 (**not merged**). Baseline: Sprint 1, tag
`sprint-1-baseline-2026-12-30` (471ffd50). Day 7 criteria frozen before any run: `bench/results/2026-12-30-sprint2-day7/CRITERIA.md`.
**Nothing is switched on for patients. No physical (live phone) or clinical test was run in Sprint 2, and none is
reported as passed.** Both failed rules are kept as failed (D5-1 loss recovery, D6-2 angle error p95), the closed
segmentation candidate is not reopened, and no angle-error limit was widened.

## How to read the evidence
| Tier | Meaning | Used in Sprint 2 |
|---|---|---|
| SIMULATED | A computer-generated person whose true movement is known | Yes: most results |
| RECORDED VIDEO | 65 development clips, counted by hand. The 8 locked clips were looked at during development, so they are no longer an independent test | Yes |
| PHYSICAL | A live phone with the owner present | **None this sprint** |
| CLINICAL | Checked against a goniometer or a physiotherapist | **None this sprint** |

## 1. Regression: everything still behaves as before
- **Sprint 1 frozen regression:** 12 of 12 checks identical (65 clips, the whole-rep check, the form sweep, the gap
  sweep, the occlusion sweep, the 120-condition matrix, 2,160 simulated sessions, identity composites, the original
  engine). File: `bench/results/2026-12-30-sprint2-day7/regression-sprint1.txt`.
- **Sprint 2 suites re-run on the final tree:** 25 of 25 identical to their Day 1-6 results (left/right swap sets,
  identity contamination and scorecard, injected losses, gap sweep in four settings, the 16-combination interruption
  matrix, the assessment study, the standing-reference measurement). File: `regression-sprint2.txt`.
- **Unit tests:** `pnpm check` passes (see the commit report).

## 2. Every feature alone and in combination
**65 development clips (RECORDED VIDEO), all 16 combinations of IA, WR, LR and RR, plus SU and CR alone:** counting is
unchanged in all 18 runs: 28 of 36 exact, total error 24, 0 false reps on the 14 no-exercise clips, 87 reps, 0 reps
lost, 0 reps added. The only differences come from LR: 2 lunge reps change side (dr-lunges-6 rep 1, dr-lunges-8 rep 4,
still not checked by hand) and 3 lunge reps have their start or end moved by up to 0.8 s. File: `clips/README.md`.

**Interruption matrix (SIMULATED, 220 cases per combination, all 16 combinations):** no invented rep and no rep counted
across someone leaving and returning in any combination; with WR, no rep counted across an obstruction or loss (18
without it); no false coaching warning (Day 5, reproduced today).

## 3. Consolidated scorecard
Improvement = how much better than the Sprint 1 baseline ("n/a" when the baseline is 0, the measure is new, or nothing
was meant to change).

| # | Measure | Tier | Sprint 1 baseline | Target | Achieved (feature) | Improvement | Status |
|---|---|---|---|---|---|---|---|
| 1 | 65 clips: exact / total error / false reps | RECORDED VIDEO | 28 of 36 / 24 / 0 | unchanged | 28 / 24 / 0 in all 18 runs | n/a (kept) | **pass** |
| 2 | Locked held-out set (8 clips) | RECORDED VIDEO | 3 / 19 / 0 | independent re-test | not possible: clips exposed | - | **pending** (fresh recordings) |
| 3 | Other-person frames reaching measurement (composites) | RECORDED VIDEO (composites) | 196 | at most 98 | 66 (IA) | 66 % | **pass** |
| 4 | Reps contaminated by another person (composites) | RECORDED VIDEO (composites) | 1 | 0 | 0 (WR; also with IA) | 100 % | **pass** |
| 5 | Contaminated measurements, real two-person recordings | PHYSICAL | none recorded | 0 | not run | - | **pending** |
| 6 | Injected losses: clean reps lost | RECORDED VIDEO (inserted losses) | 6 | at most 3 | 6 (two attempts, then a third design) | 0 % | **fail** (D5-1, kept) |
| 7 | Injected losses: interrupted reps discarded / invented | RECORDED VIDEO | 136 of 144 / 0 | at least 136 of 144 / 0 | 314 of 324 (96.9 %, wider Day 5 set) / 0 | n/a (kept) | **pass** |
| 8 | Gap sweep failing cells | SIMULATED | 36 | at most 18 | 0 (RR, and WR+RR) | 100 % | **pass** |
| 9 | Arm swap set: false reps / side errors / recall | SIMULATED | 30 / 5.1 % / 98.3 % | 0 / at most 1.9 % / at least 98.3 % | 0 / 0.0 % / 99.1 % (LR) | 100 % / 100 % / +0.8 pt | **pass** |
| 10 | Leg swap set (marching): false reps / side errors / recall | SIMULATED | 43 / 2.3 % / 93.4 % | 0 / at most 1.9 % / not lower | 0 / 0.0 % / 97.2 % (LR) | 100 % / 100 % / +3.8 pt | **pass** |
| 11 | False coaching warnings on swapped arms | SIMULATED | 11 | 0 | 0 (LR) | 100 % | **pass** |
| 12 | Reps counted across an obstruction or loss | SIMULATED | 18 | 0 | 0 (WR) | 100 % | **pass** |
| 13 | Standing reference taken while moving (H11) | SIMULATED | 29 of 146 (3 badly) | 0 | 0 (RR) | 100 % | **pass in simulation**; H11 stays **open** |
| 14 | Reps found, 2,160 simulated | SIMULATED | 98.8 % | at least 98.8 % | 98.8 % | n/a (kept) | **pass** |
| 15 | Peak angle error, 2,160 simulated (median / 95th) | SIMULATED | 1.7 / 7.5 deg | not worse | 1.7 / 7.5 deg | n/a (kept) | **pass** |
| 16 | Assessment: peak error per trial (median / 95th) | SIMULATED | new | 1.7 / 7.5 deg | 1.63 / **8.75** deg (arm raise with part hidden: about 17) | n/a | **fail** (D6-2, kept) |
| 17 | Assessment: left/right on every trial | SIMULATED | new | 0 errors | 0 of 3,844 | n/a | **pass** |
| 18 | Assessment: permanent records, comparison, uncertainty | UNIT | new | rules D6-1, D6-4 to D6-6 | all met | n/a | **pass** |
| 19 | Repeatability: false "change" when nothing changed | SIMULATED | new | at most 5 % | 0.0 to 0.1 % | n/a | **pass** (R-1) |
| 20 | Limited range measured without a "correct" or "safe" label | UNIT | new | squat to 40 deg measured | 40 deg squat: **not measured by the assessment** (from about 47 deg it is; correction 30 Dec below); no correctness or safety label anywhere | n/a | **fail** (L-1) |
| 21 | Phone: model time / camera-to-result | PHYSICAL | 27-29 ms / 40 ms (one phone, Sprint 1) | at most +5 ms / 50 ms | not re-measured | - | **pending** |
| 22 | Calf raise on real clips | RECORDED VIDEO | 0 of 6 | at least 5 new labelled clips | none recorded | - | **pending**; stays unusable |
| 23 | Goniometer comparison | CLINICAL | none | study done | not done | - | **pending** |

## 4. Repeatability and minimum detectable change (SIMULATED, measurement noise only)
Two sessions of the same simulated person (the same true range both times), 40 pairs per condition, every disturbance
set, 15 and 30 fps. File: `repeatability.md`.

| Exercise and person | Measurement error (SEM) | Smallest change the measurement can reliably detect (MDC95) | False "change" | Refused as not comparable |
|---|---|---|---|---|
| Squat, full range (90 deg) | 1.4 deg | 3.8 deg | 0 % | 159 of 480 (all with part of the body hidden) |
| Squat, limited (50 deg) | 1.7 deg | 4.6 deg | 0 % | 159 of 480 (same) |
| Arm raise, full (145 deg) | 2.1 deg | 5.7 deg (up to 9.4 with part hidden) | 0.1 % | 112 of 960 (same) |
| Arm raise, limited (100 deg) | 1.9 deg | 5.1 deg | 0.1 % | 112 of 960 (same) |

What this means:
- **The weekly comparison is cautious.** It only reports a change larger than about 10.6 deg (the two weeks' 7.5 deg
  bands combined), while the measurement itself can detect changes of about 4 to 9 deg. So it almost never reports a
  change that did not happen, but **a real change between about 5 and 10 deg would be reported as "no change beyond the
  measurement's uncertainty".**
- When part of the body is hidden, the engine refuses to compare rather than guess.
- A steady bias (for example the arm raise read a few degrees low every week) cancels out between weeks and does not show
  here. Repeatability is not accuracy: accuracy needs the goniometer study.
- **Real minimum detectable change is larger:** it also contains the person's own day-to-day variation, which only a
  test-retest study on real people can measure.

## 5. Limited range
- Every recorded rep is measured, including reps short of the target, and each trial is marked "reached target: no"
  rather than judged. No record, summary, trial or comparison holds any word or field meaning correct, safe, good or
  normal (unit test L-1).
- **Gap (rule L-1 failed):** the assessment engine measures only reps, and a movement smaller than half the exercise's
  target range never becomes a rep: a squat needs about 47 deg of knee bend and an arm raise about 89 deg. A patient who
  can only reach less gets no baseline. Pinned as a known limitation by a unit test; Sprint 3 item.
- **Correction (30 Dec, architecture review, SIMULATED probe):** the Day 7 text said nothing is recorded below these
  points. That was too strong. The tracker keeps a separate "small movement" list (peak and reason only, no start value
  or confidence) from about 37 deg (squat) and about 72 deg (arm raise); the assessment engine did not read it. Below
  those points nothing is kept anywhere. L-1 stays failed: the assessment did not measure the frozen cases.

## 6. GO / NO-GO per feature (recommendation; the owner decides)
Rule (frozen): GO for patients needs every simulated and video rule passed, no combination worse, **and** its physical
test passed. No feature meets that today, so **every feature is NO-GO for patients.**

| Feature | Switch / test link | Simulated + video rules | In combination | Physical | Recommendation |
|---|---|---|---|---|---|
| IA identity anchor (sideways) | identityAnchor, ?camia=1 | passed (196 to 66 frames, 0 contaminated, clips unchanged) | no change | pending (P4, P5) | **GO for test accounts only**, by test link; does not solve the same-position takeover (H1 open). NO-GO for patients |
| WR whole-rep check | wholeRepIdentity, on for test accounts | passed (0 contaminated, 0 counted across a loss) | no change | pending (P1, P5) | **GO for test accounts** (as now). NO-GO for patients |
| LR left/right restore with anchor check | limbSwapRestore, ?camlr=1 | passed (false reps and side errors to 0, arms and legs) | 2 lunge side changes unverified | pending (P2, P3) | **GO for test accounts only**; the 2 lunge changes must be checked by hand (rule: at least 9 of 10 correct). NO-GO for patients |
| RR re-adopted standing reference | reacquiredReference, ?camrr=1 | passed (gap failures 36 to 0; H11 0) | no change | pending (P7) | **GO for test accounts only**. H11 stays open until P7 passes. NO-GO for patients |
| SU side-on squat reporting | sideModeUnassessed, ?camsu=1 | passed (28 Dec) | no change | pending (P8) | **GO for test accounts only**. NO-GO for patients |
| CR calf standing reference | calfStandingReference, ?camcr=1 | passed except M5 (raises only, 27 Dec) | no change | pending (P9) | **NO-GO**: calf raise itself still counts 0 of 6 real clips; revisit after 5 new labelled clips |
| DL leg-label display | displayLegIdentity (drawing only), on for test accounts | display only (28 Dec) | not in counting | pending (P10) | **GO for test accounts** (as now). NO-GO for patients |
| AE weekly assessment engine | not wired | D6-2 and L-1 failed; clinical pending | n/a | n/a | **NO-GO** for any patient use; continue as research in Sprint 3 |
| Closed: loss recovery, post-interruption segmentation, hardened re-acquisition, hybrid detector, detector identity hold, formNeedsSight | - | failed their frozen rules | - | - | **NO-GO** (closed, not reopened) |

## 7. Outstanding physical tests (none has been run)
| # | Test | Who | For | Pass rule (frozen in the Sprint 2 plan or day criteria) |
|---|---|---|---|---|
| P1 | Palm over the lens 3 times in a set of 10 | owner | WR, RR | 0 reps from covered time; counting resumes within 3 s |
| P2 | 20 alternating arm raises at 15 and 30 fps, video annotated by hand (?camlr=1) | owner | LR | 0 extra reps; at least 95 % sides right |
| P3 | Check by hand the 2 lunge reps LR moves to the other side | owner (desk, from video) | LR | at least 9 of 10 changes correct |
| P4 | Added phone time and a walk-behind test with ?camia=1 | owner | IA | at most 5 ms per frame added; no counting from the other person |
| P5 | Two-person recordings, half kept as a locked set | owner + helper | IA, WR, H1 | 0 contaminated measurements |
| P6 | Fresh validation recordings to replace the 8 exposed locked clips | owner | all | counts no worse than the development set |
| P7 | Step out and back in during side bend and neck rotation (?camrr=1) | owner | RR, H11 | no rep lost or invented; reference re-adopted only when standing still |
| P8 | Side-on squat shows no form score (?camsu=1) | owner | SU | "–" shown for side-on reps |
| P9 | Calf raises (?camcr=1) plus at least 5 new labelled calf-raise clips | owner | CR | as in the 27 Dec criteria |
| P10 | Leg labels on the drawn skeleton, live | owner | DL | labels follow the right leg |
| P11 | Phone timing on the final build, and a second phone | owner | all | model time at most +5 ms; camera-to-result at most 50 ms |

## 8. Outstanding clinical validation (none has been done)
| # | Study | Who | What it decides |
|---|---|---|---|
| C1 | Goniometer study: knee flexion (squat), shoulder abduction and flexion, hip flexion; 3 trials each, front and side view, phone and goniometer at the same moment; mean absolute difference and 95 % limits of agreement per joint | physiotherapist | whether any angle can be shown as more than "indicative" (physiotherapist's decision) |
| C2 | Test-retest on real people (same person, two days, same set-up) | physiotherapist + volunteers | the real minimum detectable change for weekly comparisons |
| C3 | Review of the weekly comparison wording | physiotherapist | that nothing reads as a clinical judgement |
| C4 | Review of fault limits and exercise doses (carried over from Sprint 1) | physiotherapist | clinical thresholds (none set by engineering) |

## 9. What stays as it is
The original exercise baseline (Sprint 1 tag and reference outputs, fingerprinted in `bench/baselines/sprint-1/`), the
weekly assessment design (`docs/sprint-2/ASSESSMENT-ENGINE.md`), the angle-error limits, both failed rules, every switch
off for patients, H1 and H11 open. Sprint 3 is a proposal (`docs/sprint-3/SPRINT-3-PLAN.md`) and does not start without
the owner's approval.
