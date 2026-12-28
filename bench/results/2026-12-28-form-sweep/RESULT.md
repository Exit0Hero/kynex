# Form-check sweep: result (28 Dec 2026)

Rules `CRITERIA.md` (2216ea1, before the run). SYNTHETIC. `node bench/camera/form-sweep.ts`.

## Inventory (SOURCE)
25 active exercises, 21 distinct checks, all limits **draft (not physio-approved)**. Only trunk-side-lean has a view
gate. Checks used by most exercises: trunk-side-lean (6), knee-bent (6), elbow-bent, leaning-back, leaning-forward (2
each); 16 checks belong to one exercise each.

## Judged pairs (control: 6 reps at the intended view)
| Pair | F1 no invented fault | F2 no silent pass (2x, 3x) | Flagged from (intended view) |
|---|---|---|---|
| squat / trunk-side-lean (12 deg) | pass | **FAIL at 55 deg: 1 of 5 reps "ok"** (D-FORM-2) | 1.5x |
| shoulder-abduction / trunk-side-lean (10 deg) | pass | pass | 1.5x |
| back-extension / knee-bent (30 deg bend) | pass | pass | 1.5x |
| side-bend / knees-bent (25 deg bend) | pass | pass | 1.5x |

Not judged (the generator's movement does not count 4 reps at the intended view): single-leg-stance and calf-raise (no
reps at all), forward-bend (no reps without a knee bend), forward-lunge (no reps at 75-90 deg). Reported only:
forward-lunge / leaning-forward at 35 deg reads "ok" on 6 of 6 reps at 1.5x the limit and on 1 of 6 at 3x. Its lean is
measured in the picture and has no view gate, so a turned camera shrinks it (same kind of issue as D-FORM-1).

"Flagged from 1.5x" at the intended view means no check fires at 0.8x and every check fires at 1.5x: on an ideal skeleton
the code's limits act as written. Whether the limits are right is for the physio.

## Follow-ups
- **D-FORM-2** (side-on squat reports the front checks as neither faulted nor unassessed): fix proposed, waits for
  approval (`RESULT-form-needs-sight-attempt2.md`). Safety register H12.
- leaning-forward (and the other 19 checks without a view gate) on turned cameras: needs its own frozen criteria.
- 13 checks cannot be tested with the generator (arm forward raise, trunk twist, knee valgus, lying and kneeling
  poses): need real recordings with physio-marked faults.
