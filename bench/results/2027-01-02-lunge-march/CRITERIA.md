# Lunge and marching recognition: limits written before the runs (2 Jan 2027)

Seen before writing: one lunge set (MM-Fit w20) and three rest stretches (w17, w20). At most two attempts each.

**Causes found.** Lunge: the knee angle is read well, but counting is switched off while the trunk reads less than 35 degrees from the camera.
Marching: each hip is judged alone, so sitting down (both hips bend, both feet down) gives one step per leg.

**Candidates, both off by default**
- `lungeAnyView`: a lunge is counted at any camera angle. All existing proof stays: knee angle, hips dropping towards the ankles, one foot clearly ahead. Depth limits unchanged. Form is still not judged below 35 degrees.
- `marchOneLeg`: at the top of a step the other thigh must be much straighter and the lifted ankle must be higher than the standing ankle. Otherwise the movement is recorded as uncertain, not counted.

**Recordings.** Development: MM-Fit w01, w11, w14, w17, w18, w20, the 23 development clips, DVIDS clips, earlier phone sessions.
Kept unseen: MM-Fit w00, w04, w09, w10, w12, w19 (chosen before looking). The locked 45 are not used.
By-eye counts are made from pictures before the engine result of that set is read. They are mine, not independent.

| | Limit |
|---|---|
| L1 | Each development lunge set within 1 of the count by eye; at least 90 % overall |
| L2 | No added count in rest, walking, sitting, squats, push-ups, rows |
| L3 | No lost or added count on the development clips and phone sessions, unless the pictures show the new count is right |
| L4 | Unseen sets: at least 90 % overall, no set worse than today, no added false count |
| M1 | No marching count while sitting down, sitting, standing up, squatting, push-ups, rows |
| M2 | Genuine marching or knee lifts: every step today's engine counts is still counted |
| M3 | Simulated marching, 15 and 30 pictures a second, low to high lifts, turned 0 to 45 degrees: nothing lost |
| M4 | Unseen stretches: M1 again |

## Changes made on development recordings, before any unseen recording was opened
1. First version failed L2: it counted squats as lunges, as today's engine also does once the person is turned. Version 2 asks for one foot ahead of the hips.
2. Two faults in version 2 were then corrected: the "lower ankle" proof was also used side-on, where it is not valid; and the step was judged only at the deepest picture, which a left / right swap can fake. It is now judged over the deep half.
This is one correction more than the usual two attempts. The rule is frozen from this commit.
