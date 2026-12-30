# Weekly Biomechanical Baseline and Progress Assessment Engine

Status, 30 Dec 2026: **engineering foundations built and tested in simulation only. Not in the app. Not shown to any
patient. Not clinically validated.** No goniometer or physiotherapist session has taken place, so no claim is made that
the angles are clinically accurate. Criteria: `bench/results/2026-12-30-sprint2-day6/CRITERIA.md` (frozen before code).
Results: `bench/results/2026-12-30-sprint2-day6/RESULT.md`.

## What it is for
Once a week, the patient does a short, fixed assessment for an exercise (for example three squats, or three arm raises
each side) in the same camera position as the first time. The engine records the starting angle, the highest angle
reached and the range between them, for each side, with an honest band of uncertainty. The first assessment is kept for
good as the **baseline**. Each later week is compared with that baseline and reported only as "a change bigger than the
measurement can be trusted to", "no change beyond the measurement's uncertainty" or "cannot be compared" (with the
reason). The physiotherapist decides what any change means. The engine gives no advice and uses no clinical limits.

## The parts (all in `lib/motion-experimental/src/assessment/`)
| Part | File | What it does |
|---|---|---|
| Repeatable weekly protocol | `protocol.ts` | A versioned description of the assessment per exercise: camera view, sides, trials per side, the still capture before the trials, and the setup wording. A fingerprint (hash) of the protocol is stored in every record; records made under different protocols are never compared. |
| Initial calibration | `calibration.ts` | A still capture of at least 1.5 s in the start position. Accepted only if every reading stays within the engine's steadiness limit (8 deg or 3 cm); otherwise rejected with the reason. Stores the starting value per side, the body turn and its view class, and a body-proportion figure used to check later weeks are comparable. Stricter than the live tracker's rule, which lets a slow movement held at the top through (risk H11). |
| Starting angle, peak angle, active range | `measure.ts` | From each recorded rep (partial ones too: a limited range is exactly what a baseline must record): start (the rep's own resting value, or the calibration start), peak, and active range = peak minus start. Each trial says whether it reached the exercise's target. |
| Left and right | `measure.ts`, `compare.ts` | Summaries per side; the left-right difference with its own uncertainty. |
| Confidence and uncertainty | `measure.ts` | Each side's summary carries the spread between trials, the view reliability (whether the camera angle can see this movement), the evidence tier, `clinicallyValidated: false`, and an uncertainty band: the larger of the trial spread and the engine's simulated error (7.5 deg). A measurement the view cannot support is marked not usable. |
| Permanent historical records | `record.ts` | Each record (baseline, then weekly) is locked against change in memory and carries a fingerprint of its own content and the previous record's fingerprint, forming a chain. Any edit to any record, or a change of order, is detected. Records hold numbers, versions and quality flags only: no pictures, no body points, no names. |
| Comparison with the baseline | `compare.ts` | Each week against the original baseline, per side: change in start, peak and range, and the verdict above. Not comparable when the protocol, view class or calibration differ or failed, or a summary is not usable. |

## What it does not do yet (roadmap)
1. **Clinical validation (CLINICAL tier, pending).** A goniometer study with a physiotherapist: the same people measured
   by camera and by goniometer, per exercise and view. Until then every record says `clinicallyValidated: false` and the
   uncertainty band rests on simulated error only.
2. **Per-exercise uncertainty.** Day 6 found the single 7.5 deg band too narrow for the arm raise (95th percentile about
   11 deg in simulation, about 17 deg when the arm is partly hidden). A per-exercise band needs its own frozen criteria
   and, later, the goniometer data.
3. **Storage and permanence on the server.** Today the records are locked in memory and checkable by fingerprint. Saving
   them needs a database table that only ever adds rows, consent wording, and access rules for the care team. Not built.
4. **The weekly flow in the app.** Screens for the assessment and for the physiotherapist's view need mobile and PC
   mockups and approval first (D-055). Not drawn.
5. **Real recordings.** Repeatability on real people (the same person on two days) needs new recordings, kept outside
   the repository.
6. **Standing reference (H11).** The assessment's own calibration already rejects any movement. The live tracker's
   reference capture does not; the built switch `reacquiredReference` (off) removed every case in simulation.

## Rules it follows
No clinical thresholds, no dose changes, no advice, no facial recognition or identity data, nothing stored but numbers,
nothing switched on for patients. Calf raise stays unusable for measurement until at least 5 new labelled real clips
exist.
