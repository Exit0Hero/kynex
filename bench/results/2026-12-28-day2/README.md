# Movement intelligence engine, Day 2 (28 Dec 2026): refusals re-examined, view sensitivity of every measurement

Directive Day 2 = biomechanical measurement. Start state acf83fe. Nothing merged, nothing deployed to patients.

## 1. Day 1's top weakness was wrong (corrected)

The Day 1 report put "assessability" first: 21 of 24 count errors come from 5 clips the camera barely assessed.
Checking the development clips showed those 5 had already been classified on 25 Dec as recordings that break the app's
setup rules (camera cuts during reps, feet cropped, no still start). Refusing them is the correct safe behaviour, so
there is nothing to fix in the engine; making it count them would make it count edited video. The Day 1 report now
carries the correction. Real counting errors on valid recordings: squat-7 (-1), lunges-7 (+1), squat-3 (-1).

squat-3 counted 6 in the 25 Dec run and 5 today. Checked out the 25 Dec commit (8a7e577) and five later engine commits:
all count 5 on today's landmarks. Not a regression: the clip is borderline and reads 5 or 6 depending on whether the
GPU or the processor produced the landmarks (both sets are one-person extractions, matching the app).

## 2. Measurement accuracy: what can and cannot be measured today

- **Against human marks: blocked.** The 40-picture angle-marking set (`data/angle-ref-2026-12-26`, 202 frames) has
  no marks yet; `bench/camera/angle-reference/compare.ts` is ready to report bias, MAE and Bland-Altman limits once it
  has. This needs about an hour of someone's marking.
- **View sensitivity: measured (SYNTHETIC), `docs/CAMERA_VIEW_SENSITIVITY.md`** (generated; a bench test keeps it
  current). An ideal skeleton turned away from each exercise's intended view, 14 of 36 exercises covered by the
  generator:
  - 3D joint angles (squat, lunge, sit-to-stand, shoulder abduction, neck rotation...) do not shrink with turn on an
    ideal skeleton; on a real camera they depend on the model's depth estimate, its weakest axis;
  - picture-plane measurements do: at the edge of what the view gate accepts, **side bend reads 61 %, back extension
    59 %, corner stretch 61 %** of the real movement. A correct rep done at that angle can read as incomplete
    (under-counting, never a false rep).
- **Real reps' body turn: measured (RECORDED VIDEO), commit 83e9911.** Each rep now records the body turn at its peak.
  On the clips: shoulder flexion (side view) median 52 deg, 10th percentile 36 deg; squat (front view) median 33 deg;
  lunge 85; glute bridge 87; shoulder abduction 4. No recordings exist of the three exercises that shrink, so their
  real impact is unknown.

**Decision:** no gate change and no correction of readings. Scaling a reading up would invent movement; tightening the
gate for those three exercises would add refusals. Either needs real recordings of side bend / back extension first
(criteria to be frozen then). Recorded as a finding and in the safety register (H10).

## 3. Commits today

| Commit | What | Evidence |
|---|---|---|
| d6c63fa | Frozen criteria: body turn at each rep's peak | – |
| 83e9911 | `RepObservations.turnAtPeak` + per-exercise spread in the clip report | V1-V3 pass: counts identical (65 clips + synthetic), 3 unit tests, `pnpm check` green |
| (this commit) | View-sensitivity audit + generated doc + test; Day 1 correction; safety register H10 | bench typecheck and tests pass |

Tests: lib/motion 41/41, motion-experimental 1,265 pass + 1 skipped, web 657 + 12 skipped, api-server 230/230.

## 4. Next (Day 3, repetition intelligence)

Fast partial reps missed (synthetic: 17 of 71 fast partial squats); the two genuine valid-clip errors (squat-7 first
rep started before placement; lunges-7 rise from an opening lunge counted). Criteria first; dev split only.

Owner inputs that would unblock the most: angle marking (1 hour), a few recordings of side bend and back extension
from the front/side with a deliberate turn, two-person recordings, physio review of targets.
