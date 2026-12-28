# Camera safety register (started 28 Dec 2026)

Engineering hazard list for the camera engine. Principles borrowed from ISO 14971 (risk management) and IEC 62304
(software lifecycle); **no compliance is claimed**. Each control names its verification. Status: open / controlled /
verified (verified = a test or recorded check exists).

| # | Hazard | Possible effect | Control in the engine | Verification | Status |
|---|---|---|---|---|---|
| H1 | Another person's movement counted as the patient's | Wrong progress shown to physio | One-person mode; re-acquired person must re-place before counting (`reacquired`) | `reacquired-readiness.test.ts`; no real two-person recordings yet | controlled, not verified on real video |
| H2 | Rep counted from a hidden or guessed joint | False rep, false range | Hidden-joint gate (`hiddenLandmarks`); faults only from reliably seen joints | unit tests; recorded clips | verified (UNIT, RECORDED) |
| H3 | Estimated centimetres or angles read as clinical measurements | Wrong clinical decision | All thresholds `draft`; reports say "about"; calf rise is a proxy | capability matrix lists calibration for every exercise | open (needs physio review) |
| H4 | Counting while the camera cannot assess (wrong view, not visible, placing) | Missed or false reps without explanation | Tracker statuses pause counting; since 28 Dec the time in each is recorded (`SessionResult.coverage`) | `assessment-coverage.test.ts`; 65 clips add up exactly | verified (UNIT, RECORDED) |
| H5 | Saved progress lost on interruption | Patient repeats work, wrong dose | Progress saved after each rep (4daf563) | unit tests | verified (UNIT) |
| H6 | Form cue from an unreliable assessment | Unsafe or confusing correction | Cue only on a confirmed fault (debounced, seen joints) | unit tests | controlled |
| H7 | Exercise without validation shown to patients | Unknown behaviour | 11 exercises inactive until recordings exist | capability matrix "inactive" | controlled |
| H8 | Camera movement read as patient movement | False reps | Motion sensor now recorded in test diagnostics (56cf7a2) for study; no control yet | none | open |
| H9 | Private recordings leave the device or enter git | Privacy breach | Diagnostics for test accounts only, exported by the user; data folder outside git | `.gitignore`, review | controlled |
| H10 | A picture-plane measurement reads low when the patient stands turned away from the intended view (side bend, back extension, corner stretch about 60 % at the view-gate edge, synthetic) | Correct rep shown as incomplete; range under-reported | View gate (front up to 55 deg, side from 35 deg); body turn at each rep's peak now recorded (83e9911) | `docs/CAMERA_VIEW_SENSITIVITY.md` (SYNTHETIC); no real recordings of these exercises | open |
| H11 | The standing reference is captured while the person is mid-movement (steadiness test needs only 80 % of 1.5 s within 8 deg / 3 cm; a slow movement held at the top passes) | Every later reading offset: reps missed or misread for the rest of the set (8 exercises use a standing reference) | Start-position placement before the capture; neck rotation has a 25 deg limit | Traced in the gap sweep (side bend, 28 Dec); `RESULT-reacquired-reference-attempt1.md` | open |
| H12 | A front squat that the tracker moves to its side-on variant (body turn over 55 deg) reports knee-valgus and trunk-side-lean as neither faulted nor "not assessed"; the app still shows a numeric form score | Patient or physio told form was fine when two checks never ran | The side-on squat planned as such blanks the score (FA2); otherwise none | D-FORM-2, `bench/results/2026-12-28-form-sweep/RESULT-form-needs-sight-attempt2.md` (SOURCE + SYNTHETIC) | open: fix proposed, awaiting approval |
