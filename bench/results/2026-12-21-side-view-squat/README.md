# Side-view squats (Phase 3, 21 Dec 2026)

**Root cause (Squat (8), (9)):** landmark visibility. The squat is a front-view exercise that requires both legs; seen
side-on the far leg is hidden (required joints seen in 14-18% of frames), so the visibility gate dropped nearly every
frame before the orientation gate was reached. Not a pose-detection or rep-state failure.

**Change:** `ExerciseDefinition.sideView`; the squat's variant measures the near knee in the picture plane (no
monocular depth) and needs only the near leg. The tracker switches to it when the body turn exceeds 55 degrees for
700 ms (back below 45 degrees for 700 ms to return), never during a rep. Knee-valgus and side-lean are not judged
side-on. Front and oblique views are unchanged.

| Evidence | Before | After |
|---|---|---|
| Dev, 11 labelled clips (33 reps) | exact 6/11, error 15 | **exact 7/11, error 9** (Squat (8) 0 -> 6 of 6) |
| Unlabelled side-view Squat (9) | 0 | 5 |
| **Held-out**, 6 new labelled squat clips (24 reps), evaluated once | exact 4/6, error 5 | exact 4/6, error 5 (no change) |
| Replays (288) / synthetic (2,160) | - | identical / identical (recall 98.8%, 0 false reps) |
| Tests | - | engine 1,198 pass + 12 new (`side-view-squat.test.ts`; the old engine fails the 4 side-on count tests) |

Held-out notes: the side-view clip there (Squat (12)) was already counted (MediaPipe saw both legs); Squat (10)
counts nothing because the moving camera crops the feet in every frame (framing, correctly not counted); Squat (2)
counts 2 of 2 with a second person walking in. The side-view gain is therefore **development evidence only**.

**Label correction:** Squat (8) 5 -> 6, revised after engine output was seen (5 fps strip; recorded in labels.tsv).
**Remaining defect:** Squat (8) rep 4 is counted but measured wrongly (peak 98 deg, ends at 8.1 s while still at the
bottom): a near-knee landmark jump, to be handled by joint-jump rejection (Phase 2).
