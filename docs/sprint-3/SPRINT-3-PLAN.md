# Sprint 3: independent measurement and personal baselines (revised proposal, 30 Dec 2026, awaiting approval)

**Not started. No Sprint 3 code is written until the owner approves this plan.** Revised to the finalised product
vision (Kynex Advanced Biomechanical and Recovery Intelligence). Architecture:
`docs/architecture/RECOVERY-INTELLIGENCE-ARCHITECTURE.md`; schemas and API: `docs/architecture/DATA-SCHEMAS-AND-API.md`;
safety, privacy, validation: `docs/architecture/SAFETY-PRIVACY-VALIDATION.md`; frozen criteria:
`ACCEPTANCE-CRITERIA.md`. It replaces the first Sprint 3 proposal of 30 Dec (same branch history keeps it).

## Rules for the whole sprint (unchanged)
- Criteria frozen before code (`ACCEPTANCE-CRITERIA.md`, rows S3-x); at most two attempts per item; failures recorded
  and kept, including Sprint 2's D5-1, D6-2 and L-1.
- `lib/motion/` untouched; engine work in `lib/motion-experimental/`, extending the existing tracker and `assessment/`
  module; **no second measurement engine**.
- The 7.5 deg error benchmark kept; no limit widened to make anything pass.
- New behaviour behind switches, off for patients; Sprint 1 regression (12) and Sprint 2 suites (25) identical with the
  switches off; `pnpm check` and CI green on every push.
- No database migrations, no screens and no live-coaching changes in Sprint 3 (Sprint 4 onwards, after mockups and
  approval). Sprint 3 is engine, bench and document work.
- Evidence labelled SIMULATED / RECORDED VIDEO / PHYSICAL / CLINICAL; physical and clinical items stay pending.

## Priorities (owner's order) and where they land
| Priority | Item | Day |
|---|---|---|
| 1 | Independent limited-range measurement (closes the gap behind L-1: squat under about 47 deg, arm raise under about 89 deg) | 1-2 |
| 2 | Shoulder-angle accuracy | 3 |
| 3 | Camera perspective and orientation | 3 |
| 4 | Occlusion-aware measurement | 4 |
| 5 | Exercise-specific uncertainty | 4 |
| 6 | Repeatability and minimum detectable change | 5 |
| 7 | Personalised baseline architecture | 6 |
| 8 | Timestamped measurement architecture for future reports | 6 |

## Day by day
**Day 1: measurement stream and movement episodes (system A).**
Tag the approved Sprint 2 head as the Sprint 3 baseline; run both regressions. Add to the tracker an always-on
measurement series (value per side, validity, confidence, identity and visibility flags) that does not depend on the
rep state machine, and a movement-episode segmenter driven by the measurement's noise floor and the exercise's minimum
movement time, not by a fraction of the counting target. Switch `measurementEpisodes`, off. Counting unchanged.

**Day 2: episodes into the assessment engine; limited range re-tested.**
`assessment/measure.ts` reads episodes (counted, partial, small and uncounted alike) with their "reached counting
target" fact. A new rule (L-2) re-tests the Day 7 cases; L-1 stays recorded as failed. Severely restricted simulated
patients (10-40 deg squat, 20-70 deg arm raise) must be measured with an honest band, and a still patient must produce
no episode.

**Day 3: shoulder accuracy and camera perspective (research, then at most one fix).**
Break the arm raise error into depth, hidden joints and shoulder-centre drift; extend the view sweep to report angle
error at 0-90 deg body turn and three camera heights. Output: measured causes and per-exercise view limits for the
weekly protocol. A fix is attempted only if a cause carries most of the error, under its own frozen rule.

**Day 4: occlusion-aware measurement and exercise-specific uncertainty.**
Classify each episode as fully seen / partly seen / hidden from the model's visibility; partly seen episodes get the
wider band of their class or are excluded. Per-exercise, per-view, per-visibility bands from the simulated tier (and
recorded-video tier where hand angle marks exist), each labelled with its tier and number of trials. D6-2 is re-scored
as it stands for the record; the 7.5 deg benchmark is not changed.

**Day 5: repeatability, minimum detectable change and weekly verdicts.**
Extend the Day 7 repeatability study to every active exercise with a standing or rep metric and to limited-range
people; derive per-exercise minimum detectable change (SIMULATED). Add the weekly verdict logic to `compare.ts`
(improvement, stable, possible plateau, possible deterioration, insufficient confidence), always labelled "engineering
estimate"; adherence excluded by design.

**Day 6: personal baseline and timestamped data (engine-side only).**
A baseline-session controller in `assessment/` (camera quality, neutral capture, pain before, comfortable movements,
measurement, record), with prescribed limits as an input that is never written by the engine and "no limit set" handled
explicitly. Session timeline events and the measurement-series encoder/decoder (format in the data document), with
round-trip tests and the missing-versus-zero rule. Types only; no database migration.

**Day 7: validation and decisions.**
Both regressions, the 25 Sprint 2 suites, all new suites; scorecard against `ACCEPTANCE-CRITERIA.md`; GO / NO-GO per
item; physical and clinical items listed as pending.

## Needs the owner or physiotherapist
Approval of this plan; physical tests P1-P11 (Sprint 2 final assessment); goniometer study C1; test-retest study C2;
fresh validation and two-person recordings; at least 5 labelled calf-raise clips; the physiotherapist's view on what a
prescribed working range and safety limit should be per exercise (needed by Sprint 4).

## Not in Sprint 3
Database migrations, API changes, screens, PDF, live-coaching wording changes (proposed for Sprint 4-5 after approval);
switching anything on for patients; reopening loss recovery or post-interruption segmentation; new pose models; force,
muscle activation, joint load or outcome estimates; facial recognition or stored identity data.
