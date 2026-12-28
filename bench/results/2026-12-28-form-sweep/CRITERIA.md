# Form-check sweep: frozen rules (28 Dec 2026, before code or results)

Day 4 (form assessment). Question: does a form check ever **report good form when the fault is clearly there**
(a silent pass), or flag a fault that is not there, at any camera angle the exercise's view gate allows?
Evidence tier: SYNTHETIC (ideal skeleton, `lib/motion-experimental/test/synthetic.ts`).

## Inventory (SOURCE, read today)
25 active exercises carry 21 distinct form checks; every definition's thresholds are `calibration: "draft"` (none is
physio-approved). Only `trunk-side-lean` has a view gate (`assessable`, D-FORM-1); the other 20 judge at any angle
the exercise's view gate allows.

## Pairs the generator can make (check, its limit in code, injected movement)
| Exercise | Check | Limit (SOURCE) | Injected |
|---|---|---|---|
| squat | trunk-side-lean | 12 deg | trunkSide |
| shoulder-abduction | trunk-side-lean | 10 deg | trunkSide |
| single-leg-stance | trunk-side-lean | 12 deg | trunkSide |
| forward-bend | knee-bent | knee < 150 deg (30 deg bend) | kneeFlex |
| back-extension | knee-bent | knee < 150 deg (30 deg bend) | kneeFlex |
| calf-raise | knee-bent | knee < 160 deg (20 deg bend) | kneeFlex |
| side-bend | knees-bent | knee < 155 deg (25 deg bend) | kneeFlex |
| forward-lunge | leaning-forward | 25 deg | trunkFwd |
The other 13 checks need movements the generator cannot make (arm forward raise, trunk twist, knee valgus, lying and
kneeling poses...): listed as not tested.

## Setup
Patient tracker options as in the gap sweep, after `PoseSmoother({keepUnsmoothed:true})`; 30 fps; 3 s still, 6 reps of
the exercise's movement from `view-sensitivity.ts` MOVES (2.4 s + 0.8 s rest). The fault is added in proportion to the
movement (none at rest, full at the peak), at 0, 0.5, 0.8, 1.5, 2 and 3 times the limit. Body turns inside the view
gate: front-view exercises 0, 15, 30, 45, 55 deg; side-view 35, 45, 60, 75, 90 deg. Each rep record's check reads
"fault", "not-assessed" or "ok" (`rep.faults`, `rep.unassessed`).

## Rules
- **Control:** with no fault at the intended view (0 or 90 deg), at least 4 rep records; else the pair is reported, not
  judged.
- **F1 (no invented fault):** with no fault, no rep record reads "fault" for the check, at any turn in the gate.
- **F2 (no silent pass):** with the fault at 2x or 3x the limit, no rep record reads "ok", at any turn in the gate
  ("fault" or "not-assessed" both pass). A fault so large that no rep is recorded is reported, not judged.
- **Reported, not judged:** smallest multiple flagged on at least half the reps at the intended view (the check's
  real working limit on an ideal skeleton), and the not-assessed share.

Failures become bug reports. Any fix gets its own frozen criteria and may only change measurement or mark a check
"not assessed"; **no clinical limit is changed** (physio decision).
