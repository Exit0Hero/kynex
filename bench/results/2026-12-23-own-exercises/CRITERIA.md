# Owner's exercise recordings: calf-raise standing reference — criteria (frozen 23 Dec 2026, before any change)

Baseline (today's engine, GPU Full landmarks, owner's counts as reference): exact 2/9, total |error| 36.
Cause found on own-ex-2 (calf raise, correct, owner 6, app 0 full + 1 partial): the first raise starts about 1.2 s in
and is held at the top; the standing reference is taken during that hold (baseline-ready 2.53 s). Every later raise then
reads near zero and every return to standing reads negative. The landmarks show all six raises (near ankle 29 px,
heel 36 px, hip 37 px each).

## Candidate A (attempt 1 of 2): the standing reference can only go down
Heels cannot go below the floor. New optional metric rule `restFloor`: while no rep is under way, if the measure stays
below the reference by more than `below` for `holdMs`, steady within `steady`, the reference moves down to that level.
Calf raise only: below 1.5 cm, holdMs 600, steady 1.0 cm.

## Pass rules
1. own-ex-2: at least 5 of 6 full.
2. own-ex-3 (calf raise, wrong): no more full reps than today (2).
3. The 13 Drive calf-raise negatives: 0 full reps, as today.
4. Every non-calf clip (Drive 95 minus calf, owner neck 14, owner exercises 7): counts identical.
5. Unit tests: a raise held during the start gets its later raises counted; a standing person who never goes lower
   is unchanged; a rep under way never moves the reference.
6. Drive calf raises (11), held out: reported only, nothing tuned on it.
7. pnpm check green.
