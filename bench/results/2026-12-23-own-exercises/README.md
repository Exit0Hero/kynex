# Owner's exercise recordings: lunge, calf raise, shoulder flexion and abduction, chin tuck (23 Dec 2026)

Evidence tier: RECORDED VIDEO. Nine clips the owner recorded with the phone's back camera (WhatsApp, 576x1024), one
person, development data. Reference counts are the owner's own, given in the file names before any engine output was
looked at (`labels.tsv`). Videos and landmarks stay outside git. Landmarks: MediaPipe Full, GPU, 15 fps (as the
22-23 Dec benchmarks). Tracker: the patient path (`eval-videos.ts`).

| clip | owner | before: full / partial | after: full / partial | cause (checked on the landmarks, and on frames for the shoulder clips) |
|---|---|---|---|---|
| lunges, correct | 4 each side | 7 / 0 | 7 / 0 | correct: the video ends at 21.1 s as the 4th right lunge starts |
| lunges, wrong | 0 | 6 / 1 | 6 / 1 | owner: wrong spacing between the legs and wrong form. Real lunges with poor form; see below |
| calf raises, correct | 6 | 0 / 1 | **5 / 0** | **defect, fixed**: first raise held at the top became the standing reference; every later raise read zero |
| calf raises, wrong | 0 | 2 / 3 | 2 / 3 | bent-knee raises with the heels leaving the floor; counted with "knees bent" flagged (3x), as designed |
| shoulder flexion, correct | 6 right + 3 left | 0 / 9 | 0 / 9 | every rep found; arms reach 110-120° (checked on a frame), target 150°: partial is right |
| shoulder abduction, correct | 4 (both arms) | 0 / 8 | 0 / 8 | every arm found; upper arms about 105°, elbows bent (checked on a frame): partial is right |
| shoulder abduction, wrong | 0 | 0 / 12 | 0 / 12 | no full rep: correct |
| chin tuck, correct | 4 | 0 / 1 | 0 / 1 | close-up cut at the chest: hips out of the picture, so subject lock-on withholds many frames and the start reference is unreliable; the app asks for head to hips |
| chin tuck, wrong | 0 | 0 / 1 | 0 / 1 | no full rep: correct |

## The calf-raise fix (attempt 1 of 2, criteria frozen first: `CRITERIA.md`)
New optional metric rule `restFloor`: heels cannot go below the floor, so while no rep is under way a reading steadily
more than 1.5 cm below the reference for 0.6 s (range within 1 cm) moves the reference down. Calf raise only.

| rule | result |
|---|---|
| 1. correct calf clip at least 5 of 6 | **pass**, 5 (the 1st raise is the one held during the start; peaks 5.5-6.4 cm) |
| 2. wrong calf clip no more full reps | **pass**, 2 -> 2 |
| 3. 13 Drive calf negatives 0 full | **pass**, unchanged |
| 4. every other clip identical | **pass**: 90 Drive clips, 11 + 8 owner neck runs, 8 other owner clips identical |
| 5. unit tests | **pass**, 2 new |
| 6. Drive calf raises (11), held out | reported: unchanged, 0 of 6 |
| 7. pnpm check | **pass**: engine 1241, web 544, API 221 |

## What this means
- One real counting defect found and fixed (calf raises).
- The shoulder exercises spot every rep. They are partial because the arms stopped about 30-45° short of the 150° target.
  Whether a lower range counts as full is the physio's range-level setting, not a camera fix.
- Chin tuck needs a recording that shows head to hips (as the app asks), or a separate head-and-shoulders evaluation.
- Lunge and calf "wrong" clips: lunges unknown, calf bent-knee raises counted with a form flag.

## Wrong lunges (owner: "the space between the legs and form")
Measured at the bottom of each counted lunge (landmarks; two bottom frames checked by eye with the points drawn):
- Correct clip: feet 0.73-0.84 leg lengths apart, front knee just past the toes, trunk upright (1-10°), back knee low.
- Wrong clip: one rep with the feet almost together (0.19 leg lengths, a deep knee bend, closer to a squat), one rep
  leaning forward 28° (flagged "leaning forward"), the others with a similar foot spacing to the correct clip but the
  back knee kept higher. An earlier reading of "knee far past the toes" on three reps was a left/right mix-up in the
  analysis script, not in the app, and is withdrawn.
- The app counts a lunge with poor form and flags what it can name (by design: form flags do not stop a count). It has no
  flag for foot spacing or a high back knee. Adding one needs the physio's definition of acceptable spacing and depth;
  no threshold was invented here. The feet-together rep is a possible counting fault (a squat-like movement counted as
  a lunge), seen once; it needs more wrong-movement recordings before any change.
