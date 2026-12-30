# Sprint 3: measurement you can trust week to week (proposal, 30 Dec 2026, awaiting approval)

**Not started. No Sprint 3 code is written until the owner approves this plan.** It builds on the Sprint 2 final
assessment (`docs/sprint-2/FINAL-ASSESSMENT.md`) and the Weekly Biomechanical Baseline and Progress Assessment Engine
(`docs/sprint-2/ASSESSMENT-ENGINE.md`).

## Rules for the whole sprint (unchanged)
- Pass rules frozen before each item's code; at most two attempts per item; a failed item is closed and recorded.
- `lib/motion/` untouched; engine work in `lib/motion-experimental/`; every new feature behind a switch, off for patients.
- Never widen an angle-error limit to make something pass; never set a clinical threshold or change a dose.
- Every number labelled SIMULATED / RECORDED VIDEO / PHYSICAL / CLINICAL; nothing physical or clinical marked passed
  until it has been done.
- Baseline: the Sprint 2 branch head as approved, with the Sprint 1 frozen regression (12 checks) and the 25 Sprint 2
  suites (`bench/sprint-2/day7-suites.sh`) required identical while new switches are off.
- No pictures, body points or identity data stored; records hold numbers only. No facial recognition. Private
  recordings stay outside the repository.
- Do not merge, deploy or switch on anything for patients without the owner's approval.

## Part A: research plan

### A1. Exercise-specific measurement uncertainty
- **Question:** how wide must the uncertainty band be for each exercise, view and condition, instead of one 7.5 deg
  figure for everything?
- **Evidence today:** squat 95th percentile 6.6-7.2 deg; arm raise 10.6-11.9 deg, about 17 deg with part of the arm
  hidden (SIMULATED, Day 6).
- **Method:** per exercise, view class (front / diagonal / side), frame rate and visibility class, the 95th percentile of
  peak error on the simulated suite, then on recorded clips where angles have been marked by hand, then (after C1) on
  goniometer data. The band chosen is the largest of the available tiers, never the smallest.
- **Done when:** a table of bands per exercise and condition, each labelled with its tier and number of trials.

### A2. Shoulder-angle accuracy
- **Question:** why is the arm raise worse than the squat, and can it be made better without hiding errors?
- **Method:** split the error into depth (front view, the arm moving towards the camera), hidden hand or elbow, and
  shoulder-centre drift; compare the 3D estimate with the 2D picture angle in views where the 2D angle is valid; check
  shoulder flexion (side view) the same way.
- **Done when:** the main cause is identified with a measured share of the error; any fix is a separate item with its
  own frozen rules.

### A3. Camera perspective
- **Question:** how much does the camera angle (body turn, camera height, distance) change each measured angle?
- **Method:** extend the view-sensitivity sweep (`bench/camera/view-sensitivity.ts`) to report angle error, not only
  counting, at 0-90 deg of turn and three camera heights; check the protocol's view check rejects views that cannot
  support the measurement.
- **Done when:** per exercise, the range of camera angles inside which the band from A1 holds, written into the weekly
  protocol.

### A4. Occlusion (part of the body hidden)
- **Question:** when part of the body is hidden, is the measurement refused, or does a wrong number get through?
- **Evidence today:** the assessment refuses about a third of squat comparisons under occlusion (correct), yet the arm
  raise's worst errors happen under occlusion.
- **Method:** classify each trial as fully seen / partly seen / mostly hidden from the model's own visibility; measure the
  error in each class; check that "partly seen" trials either get a wider band or are excluded.
- **Done when:** no trial with a hidden measuring joint enters a summary without its wider band (SIMULATED and RECORDED
  VIDEO).

### A5. Biomechanical compensation
- **Question:** can the engine tell when a range is reached by compensating (leaning the trunk to lift the arm higher,
  rising onto the toes, twisting) and label the measurement as such, without judging it?
- **Method:** reuse the form checks that already exist (trunk side lean, knees in) as *labels on the measurement*
  ("range reached with trunk lean of N deg"), never as a correctness verdict; simulated compensation patterns first.
- **Done when:** each summary lists the compensation seen during its trials with its own uncertainty; no clinical limit
  is set (the physiotherapist sets any).

### A6. Repeatability and minimum detectable change
- **Evidence today (SIMULATED, measurement noise only):** smallest reliable change 3.8-4.6 deg (squat), 5.1-9.4 deg (arm
  raise); the weekly comparison only reports changes above about 10.6 deg, so changes of 5-10 deg are missed.
- **Method:** (1) test-retest on real people (study C2: same person, two days, same set-up) to measure the real
  minimum detectable change including day-to-day variation; (2) decide, from those numbers only, whether the comparison
  should use the minimum detectable change instead of two bands combined. The rule is frozen before C2's results are
  seen.
- **Done when:** a per-exercise minimum detectable change on real people (CLINICAL or PHYSICAL tier), and the comparison
  rule based on it.

### A7. Small movements below half the target range
- **Evidence today:** a squat under about 47 deg of knee bend or an arm raise under about 89 deg leaves no record (L-1
  failed), so a very limited patient gets no baseline.
- **Method:** in assessment mode only (never in counting), record the largest movement of each attempt from the still
  start, with its uncertainty and "reached target: no"; counting rules unchanged.
- **Done when:** a 40 deg squat and an 80 deg arm raise give a measurement; the 65 clips' counts and the frozen
  regression are unchanged.

## Part B: implementation plan (7 days, each with frozen pass rules before code)
| Day | Work | Pass rules (to freeze on the day, before code) | Tier |
|---|---|---|---|
| 1 | Baseline: tag the approved Sprint 2 head; re-run both regressions; owner's physical tests P1-P11 scheduled | regressions identical | - |
| 2 | A7 small-movement measurement (assessment mode only) | 40 deg squat and 80 deg arm raise measured; counting unchanged; regression identical | UNIT, SIMULATED |
| 3 | A1 per-exercise bands, simulated tier; A4 visibility classes on trials | each band covers 95 % of its simulated trials; no partly seen trial without its wider band; D6-2 recorded as it stands, limits not widened | SIMULATED |
| 4 | A2 shoulder error breakdown; A3 camera-angle sweep for angle error | causes measured with their share; protocol view limits per exercise | SIMULATED, RECORDED VIDEO |
| 5 | A5 compensation labels on measurements | labels match simulated compensation in at least 95 % of trials; no correctness wording; no new false warning | SIMULATED, UNIT |
| 6 | Assessment engine storage: an add-only table, record chain verified on read, consent wording draft, care-team access rules; nothing shown to patients | records cannot be edited or deleted through the API; chain verification fails on any change; `pnpm check` | UNIT, INTEGRATION |
| 7 | Validation and decisions: both regressions, all Sprint 2 suites, new suites; GO/NO-GO per item; physical and clinical results added only if done | as Day 7 of Sprint 2 | all |

**Needs the owner or physiotherapist (cannot be done by engineering):** the goniometer study (C1), the test-retest study
(C2), the wording review (C3), the physical tests P1-P11, fresh validation and two-person recordings, at least 5 labelled
calf-raise clips, and mockups approval for any weekly-assessment screen (D-055: mobile and PC mockups before any layout
code; not part of this sprint unless approved).

## Explicitly not in Sprint 3
Switching any feature on for patients; clinical thresholds or advice; reopening loss recovery or post-interruption
segmentation; new pose models or anything with unresolved licensing; facial recognition or stored identity data.
