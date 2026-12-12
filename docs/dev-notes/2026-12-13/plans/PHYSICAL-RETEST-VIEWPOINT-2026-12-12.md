# Targeted phone retest: viewpoint integrity (run AFTER the 805da15 retest is finished)

Candidate: feat/viewpoint-integrity (0810783, or its QA-passed integrated successor). Experimental engine, test account
only. Second phone records video of every set; an observer writes down the true count and the times of each turn.
Never use the app's own count as the truth.

| Step | Exercise (view) | What to do | Record | Pass if |
|---|---|---|---|---|
| V1 | Shoulder abduction (front) | 5 reps facing the phone. | true reps | app counts 5 |
| V2 | Shoulder abduction (front) | Rep 2: turn side-on at the top for about 2 s, lower, turn back. Other 4 reps normal. | true reps, turn times | 4 counted; rep 2 shown as unverified ("camera angle lost"), not counted, not partial |
| V3 | Shoulder abduction (front) | Rep 2: a quick glance turn (under 1 s) at mid-rise. | true reps | 5 counted (brief interruption tolerated) |
| V4 | Forward lunge (side) | 5 lunges side-on, then 3 lunges at about 45 deg, then 3 facing the phone. | true reps per block | side-on reps count; facing reps never count; note what 45 deg does |
| V5 | Forward lunge (side) | Step into place, turn to face the phone and back without lunging. | - | nothing counted, nothing unverified |
| V6 | Squat (front) | 5 squats; between reps 3 and 4 walk out of view for 3 s and back. | true reps | 5 counted, no duplicate |
| V7 | Calf raise (side) | 5 raises side-on; record whether any warning flickers. | true reps, warning flicker count | warning does not flicker while standing still |

Afterwards: compare the diagnostics' "view" events and unverified reasons with the observer's turn times. Known
limitation to look for (not a pass/fail row): an unseen period under 1 s can still hide the top or return of a fast rep.
